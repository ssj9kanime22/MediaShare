// Central request layer for MediaShare.
//
// The hosting proxy in front of the app rate-limits aggressive clients, and the
// old code polled several endpoints every 2-3 seconds with no de-duplication, so
// bursts of identical GETs tripped it and raw nginx HTML reached the UI.
//
// This module is the single place that talks to /api. It provides:
//   * in-flight de-duplication (identical concurrent GETs share one request)
//   * a short-lived GET cache so remounts and multiple consumers cost one call
//   * exponential backoff with jitter and Retry-After support on 429/502/503/504
//   * a global "cool-down" gate so one 429 pauses the whole client instead of
//     every component independently hammering the proxy
//   * clean, human-readable errors (never raw HTML) with a status and retry hint

const CACHE_TTL_MS = 15_000;
const MAX_RETRY_AFTER_MS = 60_000;
const MAX_INLINE_WAIT_MS = 8_000;

const cache = new Map(); // "GET /path" -> { at, data }
const inflight = new Map(); // "GET /path" -> Promise

let blockedUntil = 0;

export class ApiError extends Error {
  constructor(message, { status = 0, data = null, retryAfter = 0 } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
    this.retryAfter = retryAfter;
  }
}

/** True while the client is deliberately holding off after a rate limit. */
export function isCoolingDown() {
  return Date.now() < blockedUntil;
}

/** Milliseconds until requests may resume (0 when clear). */
export function cooldownRemaining() {
  return Math.max(0, blockedUntil - Date.now());
}

/** Read a cached GET without triggering a request (used for instant paint). */
export function peekCache(path, method = 'GET') {
  const hit = cache.get(`${method} ${path}`);
  if (!hit) return null;
  if (Date.now() - hit.at > CACHE_TTL_MS) return null;
  return hit.data;
}

/** Drop cached responses. Called after any mutation so data is never stale. */
export function invalidate(prefix = '') {
  for (const key of [...cache.keys()]) {
    if (!prefix || key.includes(prefix)) cache.delete(key);
  }
}

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

const FRIENDLY_STATUS = {
  401: 'Please sign in again.',
  403: 'You do not have access to that.',
  404: 'That item could not be found.',
  429: 'MediaShare is receiving a lot of requests. Retrying in a moment…',
  500: 'Something went wrong on our side.',
  502: 'MediaShare is briefly unavailable. Retrying…',
  503: 'MediaShare is briefly unavailable. Retrying…',
  504: 'MediaShare took too long to respond. Retrying…',
};

function looksLikeHtml(text) {
  const head = text.trimStart().slice(0, 200).toLowerCase();
  return head.startsWith('<!doctype') || head.startsWith('<html') || head.includes('<center>') || head.includes('<title>');
}

function parseBody(res, text) {
  if (!text) return null;
  // The proxy can answer with an HTML error page; never surface that markup.
  if (looksLikeHtml(text)) {
    return { error: FRIENDLY_STATUS[res.status] || 'MediaShare returned an unexpected response.', html: true };
  }
  try {
    return JSON.parse(text);
  } catch {
    return { error: text.slice(0, 160) };
  }
}

function retryAfterMs(res, data) {
  const header = res?.headers?.get?.('retry-after');
  if (header) {
    const seconds = Number(header);
    if (Number.isFinite(seconds) && seconds > 0) {
      return Math.min(seconds * 1000, MAX_RETRY_AFTER_MS);
    }
    const when = Date.parse(header);
    if (!Number.isNaN(when)) {
      return Math.min(Math.max(when - Date.now(), 1000), MAX_RETRY_AFTER_MS);
    }
  }
  const fromBody = Number(data?.retryAfter ?? data?.retry_after);
  if (Number.isFinite(fromBody) && fromBody > 0) {
    return Math.min(fromBody * 1000, MAX_RETRY_AFTER_MS);
  }
  return 0;
}

function backoffDelay(attempt) {
  const base = Math.min(500 * 2 ** attempt, 6000);
  // Jitter stops several components retrying on the same millisecond.
  return base + Math.round(Math.random() * 250);
}

async function request(path, { method, body, signal, retries }) {
  const url = `/api${path}`;
  let attempt = 0;

  for (;;) {
    // Honour any active cool-down before spending a request.
    const wait = blockedUntil - Date.now();
    if (wait > 0) {
      if (wait > MAX_INLINE_WAIT_MS) {
        throw new ApiError(FRIENDLY_STATUS[429], { status: 429, retryAfter: wait });
      }
      await sleep(wait);
    }

    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal,
      });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      if (attempt < retries) {
        attempt += 1;
        await sleep(backoffDelay(attempt));
        continue;
      }
      throw new ApiError('Network unavailable. Check your connection and try again.', { status: 0 });
    }

    const text = await res.text();
    const data = parseBody(res, text);

    if (res.ok) return data;

    const retryable = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
    if (retryable) {
      const hinted = retryAfterMs(res, data);
      const delay = hinted || backoffDelay(attempt);
      // Pause the whole client, not just this call, so we stop contributing to the burst.
      blockedUntil = Math.max(blockedUntil, Date.now() + delay);
      if (attempt < retries && delay <= MAX_INLINE_WAIT_MS) {
        attempt += 1;
        continue;
      }
      throw new ApiError(FRIENDLY_STATUS[res.status] || 'MediaShare is busy. Please try again shortly.', {
        status: res.status,
        data,
        retryAfter: delay,
      });
    }

    throw new ApiError(data?.error || FRIENDLY_STATUS[res.status] || `Request failed (${res.status})`, {
      status: res.status,
      data,
      retryAfter: retryAfterMs(res, data),
    });
  }
}

/**
 * Perform an API call.
 * GET requests are cached briefly and de-duplicated; mutations clear the cache.
 */
export async function api(path, { method = 'GET', body, signal, cache: useCache = method === 'GET' } = {}) {
  const key = `${method} ${path}`;
  const isGet = method === 'GET';

  if (useCache) {
    const hit = cache.get(key);
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.data;
    if (inflight.has(key)) return inflight.get(key);
  }

  // A GET can safely retry twice; a mutation must never be replayed blindly.
  const promise = request(path, { method, body, signal, retries: isGet ? 2 : 0 })
    .then((data) => {
      if (useCache) cache.set(key, { at: Date.now(), data });
      return data;
    })
    .finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });

  if (useCache) inflight.set(key, promise);
  else invalidate(); // a write makes cached reads untrustworthy

  return promise;
}

export function uploadFile(file, { maxBytes = 24 * 1024 * 1024 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new ApiError('No file selected'));
      return;
    }
    if (file.size > maxBytes) {
      reject(new ApiError(`Files must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new ApiError('Could not read that file.'));
    reader.onload = () => {
      api('/upload', { method: 'POST', body: { name: file.name, dataUrl: reader.result } })
        .then(resolve)
        .catch(reject);
    };
    reader.readAsDataURL(file);
  });
}

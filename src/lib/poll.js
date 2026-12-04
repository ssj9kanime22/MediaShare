import { useEffect, useRef } from 'react';

/**
 * Poll an async task without ever stampeding the API.
 *
 * - Pauses completely while the tab is hidden (no background requests).
 * - Refreshes immediately when the tab becomes visible again.
 * - Backs off exponentially after failures, so a 429 or outage stops the loop
 *   from making things worse instead of retrying forever at full speed.
 */
export function usePoll(task, intervalMs, { enabled = true, runOnMount = true } = {}) {
  const taskRef = useRef(task);
  taskRef.current = task;

  useEffect(() => {
    if (!enabled || !intervalMs) return undefined;

    let stopped = false;
    let timer = null;
    let failures = 0;

    const schedule = (ms) => {
      if (stopped) return;
      timer = window.setTimeout(tick, ms);
    };

    const tick = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
        schedule(intervalMs);
        return;
      }
      try {
        await taskRef.current?.();
        failures = 0;
      } catch {
        failures = Math.min(failures + 1, 4);
      }
      const delay = failures ? Math.min(intervalMs * 2 ** failures, 60_000) : intervalMs;
      schedule(delay);
    };

    if (runOnMount) tick();
    else schedule(intervalMs);

    const onVisibility = () => {
      if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
      if (stopped) return;
      window.clearTimeout(timer);
      failures = 0;
      tick();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [intervalMs, enabled, runOnMount]);
}

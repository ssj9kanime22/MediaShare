/**
 * End-to-end API smoke test for MediaShare.
 *
 * Boots the real server against a throwaway data directory, then exercises the
 * core product flows through HTTP with a real session cookie:
 * auth, feed, posting, likes, comments, friends, coins, games, events,
 * live streams and admin authorization.
 *
 * Run with: npm test
 */
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PORT = Number(process.env.SMOKE_PORT || 4571);
const BASE = `http://127.0.0.1:${PORT}`;
const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mediashare-smoke-'));
const ROOT = process.cwd();

let cookie = '';
const results = [];

function record(name, extra = '') {
  results.push({ name, extra });
  console.log(`  ✓ ${name}${extra ? ` — ${extra}` : ''}`);
}

async function request(method, route, body) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (cookie) headers.Cookie = cookie;

  const response = await fetch(`${BASE}${route}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const setCookies = response.headers.getSetCookie?.() ?? [];
  for (const raw of setCookies) {
    const pair = raw.split(';')[0];
    if (pair.startsWith('ms_session=')) cookie = pair;
  }

  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, text };
}

async function waitForServer(timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${BASE}/api/health`);
      if (response.ok) return;
    } catch {
      /* not listening yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('Server did not become healthy in time');
}

const server = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR, NODE_ENV: 'test' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

let serverLog = '';
server.stdout.on('data', (chunk) => {
  serverLog += chunk.toString();
});
server.stderr.on('data', (chunk) => {
  serverLog += chunk.toString();
});

async function cleanup() {
  server.kill('SIGTERM');
  await new Promise((resolve) => setTimeout(resolve, 300));
  try {
    server.kill('SIGKILL');
  } catch {
    /* already gone */
  }
  fs.rmSync(DATA_DIR, { recursive: true, force: true });
}

async function run() {
  await waitForServer();

  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200, 'health endpoint should respond');
  assert.equal(health.json?.ok, true);
  record('health check');

  const anonymous = await request('GET', '/api/posts');
  assert.equal(anonymous.status, 401, 'feed must require a session');
  record('anonymous request rejected with 401');

  const login = await request('POST', '/api/auth/login', { email: 'demo@mediashare.app', password: 'demo1234' });
  assert.equal(login.status, 200, `demo login should succeed (got ${login.status}: ${login.text.slice(0, 120)})`);
  assert.ok(login.json?.user?.username, 'login returns the signed-in user');
  assert.ok(cookie.startsWith('ms_session='), 'session cookie is set');
  record('login as demo account', `@${login.json.user.username}`);

  const me = await request('GET', '/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.json?.user?.username, login.json.user.username);
  record('session restored from cookie');

  const feed = await request('GET', '/api/posts?limit=5');
  assert.equal(feed.status, 200);
  assert.ok(Array.isArray(feed.json?.posts), 'feed returns an array of posts');
  assert.ok(feed.json.posts.length > 0, 'seeded feed has posts');
  record('feed returns seeded posts', `${feed.json.posts.length} posts`);

  const created = await request('POST', '/api/posts', {
    content: 'Smoke test post from the automated API check.',
    mediaType: 'image',
    mediaUrl: '/api/art/post-smoke?w=900&h=600',
  });
  assert.ok([200, 201].includes(created.status), `post creation should succeed (got ${created.status}: ${created.text.slice(0, 160)})`);
  const postId = created.json?.post?.id ?? created.json?.id;
  assert.ok(postId, 'created post has an id');
  record('create post', `id ${postId}`);

  // Regression: the video player and permalinks depend on fetching one post by id.
  const fetched = await request('GET', `/api/posts/${postId}`);
  assert.equal(fetched.status, 200, `single post fetch should succeed (got ${fetched.status}: ${fetched.text.slice(0, 160)})`);
  assert.equal(Number(fetched.json?.post?.id), Number(postId), 'single post route returns the requested post');
  record('fetch single post', `id ${postId}`);

  const liked = await request('POST', `/api/posts/${postId}/like`);
  assert.equal(liked.status, 200);
  assert.equal(liked.json?.post?.liked, true, 'like toggles on');
  record('like post');

  const comment = await request('POST', `/api/posts/${postId}/comments`, { content: 'Looks great!' });
  assert.ok([200, 201].includes(comment.status), `comment should be accepted (got ${comment.status})`);
  const comments = await request('GET', `/api/posts/${postId}/comments`);
  assert.equal(comments.status, 200);
  assert.ok((comments.json?.comments || []).length >= 1, 'comment is stored and listed');
  record('comment on post');

  const dashboard = await request('GET', '/api/dashboard');
  assert.equal(dashboard.status, 200);
  assert.ok(dashboard.json?.stats, 'dashboard returns workspace stats');
  record('dashboard payload', `${dashboard.json.stats.friends} friends, ${dashboard.json.stats.coins} coins`);

  const search = await request('GET', '/api/users/search?q=noah');
  assert.equal(search.status, 200);
  assert.ok((search.json?.users || []).length > 0, 'search finds people');
  record('user search', `${search.json.users.length} results`);

  const avaId = login.json.user.id;
  const registered = await request('POST', '/api/auth/register', {
    username: 'smoketester',
    email: 'smoke.tester@mediashare.test',
    password: 'smoke12345',
    displayName: 'Smoke Tester',
  });
  assert.equal(registered.status, 201, `registration should succeed (got ${registered.status}: ${registered.text.slice(0, 140)})`);
  const newUserId = registered.json?.user?.id;
  assert.ok(newUserId, 'registered user has an id');
  assert.equal(registered.json?.user?.coins, 250, 'new account receives welcome coins');
  record('register new account', `@${registered.json.user.username}`);

  const memberForbidden = await request('GET', '/api/admin/stats');
  assert.equal(memberForbidden.status, 403, 'member account cannot read admin stats');
  record('admin route blocks non-admin');

  const friendRequest = await request('POST', '/api/friends/request', { userId: avaId });
  assert.equal(friendRequest.status, 201, `friend request should be created (got ${friendRequest.status}: ${friendRequest.text.slice(0, 140)})`);
  assert.equal(friendRequest.json?.state, 'requested');
  record('friend request sent');

  const relogin = await request('POST', '/api/auth/login', { email: 'demo@mediashare.app', password: 'demo1234' });
  assert.equal(relogin.status, 200);
  const friendList = await request('GET', '/api/friends');
  assert.equal(friendList.status, 200);
  const incoming = (friendList.json?.incoming || []).find((u) => u.id === newUserId);
  assert.ok(incoming?.requestId, 'incoming request is visible to the recipient');
  const accepted = await request('POST', '/api/friends/respond', { requestId: incoming.requestId, action: 'accept' });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.json?.state, 'friends');
  const afterAccept = await request('GET', '/api/friends');
  assert.ok((afterAccept.json?.friends || []).some((u) => u.id === newUserId), 'accepted friend appears in the list');
  record('friend request accepted', 'friendship stored');

  const wallet = await request('GET', '/api/wallet');
  assert.equal(wallet.status, 200);
  const startBalance = wallet.json?.balance ?? 0;
  assert.ok(startBalance > 0, 'seeded account has coins');
  record('wallet balance', `${startBalance} coins`);

  const transfer = await request('POST', '/api/wallet/transfer', { toUserId: newUserId, amount: 25, note: 'Smoke test transfer' });
  assert.equal(transfer.status, 200, `transfer should succeed (got ${transfer.status}: ${transfer.text.slice(0, 120)})`);
  assert.equal(transfer.json?.balance, startBalance - 25, 'balance decreases by the transfer amount');
  record('coin transfer', `${startBalance} → ${transfer.json.balance}`);

  const games = await request('GET', '/api/games');
  assert.equal(games.status, 200);
  assert.ok((games.json?.games || []).length >= 4, 'arcade lists the seeded games');
  const played = await request('POST', '/api/games/memory-match/play', { score: 240 });
  assert.equal(played.status, 200, `game score should be accepted (got ${played.status})`);
  assert.ok(played.json?.coinsWon >= 0, 'game returns a coin payout');
  record('game score submitted', `+${played.json.coinsWon} coins`);

  const event = await request('POST', '/api/events', {
    title: 'Smoke test watch party',
    description: 'Created by the automated check.',
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    location: 'Online',
    isOnline: true,
  });
  assert.ok([200, 201].includes(event.status), `event creation should succeed (got ${event.status})`);
  const eventId = event.json?.id ?? event.json?.event?.id;
  assert.ok(eventId, 'created event has an id');
  const rsvp = await request('POST', `/api/events/${eventId}/rsvp`, { status: 'interested' });
  assert.equal(rsvp.status, 200);
  assert.equal(rsvp.json?.status, 'interested');
  record('event created and RSVP saved');

  const live = await request('GET', '/api/live');
  assert.equal(live.status, 200);
  assert.ok(Array.isArray(live.json?.streams), 'live directory returns streams');
  record('live directory', `${live.json.streams.length} streams`);

  const history = await request('GET', '/api/history');
  assert.equal(history.status, 200);
  assert.ok(Array.isArray(history.json?.items), 'history returns items');
  record('watch history');

  const library = await request('GET', '/api/library');
  assert.equal(library.status, 200);
  assert.ok(Array.isArray(library.json?.saved), 'library returns saved posts');
  record('library');

  const adminStats = await request('GET', '/api/admin/stats');
  assert.equal(adminStats.status, 200, 'admin can read admin stats');
  assert.ok(adminStats.json?.counts?.users >= 1, 'admin stats include member counts');
  record('admin stats for admin account', `${adminStats.json.counts.users} users`);

  const logout = await request('POST', '/api/auth/logout');
  assert.equal(logout.status, 200);
  cookie = '';
  const afterLogout = await request('GET', '/api/posts');
  assert.equal(afterLogout.status, 401, 'session is invalid after logout');
  record('logout clears session');
}

let failure = null;
try {
  console.log('MediaShare API smoke test');
  await run();
  console.log(`\n${results.length} checks passed.`);
} catch (error) {
  failure = error;
  console.error(`\n✗ ${error.message}`);
  if (serverLog.trim()) console.error(`\nServer output:\n${serverLog.trim().slice(-2000)}`);
} finally {
  await cleanup();
}

if (failure) process.exit(1);

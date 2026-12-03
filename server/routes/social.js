import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  publicUser,
  notify,
  getOrCreateConversation,
  conversationView,
  messageView,
  clampInt,
  addCoins,
} from '../helpers.js';

const router = Router();

export const GIFT_CATALOG = [
  { id: 'heart', name: 'Heart', coins: 10, emoji: '❤️' },
  { id: 'sparkle', name: 'Sparkle', coins: 25, emoji: '✨' },
  { id: 'rocket', name: 'Rocket', coins: 100, emoji: '🚀' },
  { id: 'crown', name: 'Crown', coins: 250, emoji: '👑' },
];

router.get('/conversations', requireAuth, (req, res) => {
  const rows = all(
    `SELECT c.id FROM conversations c
     JOIN conversation_members m ON m.conversation_id = c.id AND m.user_id = ?
     ORDER BY c.updated_at DESC`,
    [req.userId],
  );
  res.json({ conversations: rows.map((r) => conversationView(r.id, req.userId)).filter(Boolean) });
});

router.post('/conversations', requireAuth, (req, res) => {
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  if (!get('SELECT id FROM users WHERE id = ?', [targetId])) return res.status(404).json({ error: 'User not found' });
  if (targetId === Number(req.userId)) return res.status(400).json({ error: 'Pick someone else to message.' });
  const id = getOrCreateConversation(req.userId, targetId);
  res.status(201).json({ conversation: conversationView(id, req.userId) });
});

router.get('/conversations/:id/messages', requireAuth, (req, res) => {
  const member = get('SELECT 1 AS x FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [
    req.params.id,
    req.userId,
  ]);
  if (!member) return res.status(404).json({ error: 'Conversation not found' });
  const rows = all(
    `SELECT m.*, u.username, u.display_name, u.avatar_url FROM messages m
     JOIN users u ON u.id = m.sender_id
     WHERE m.conversation_id = ? ORDER BY m.created_at ASC, m.id ASC LIMIT 200`,
    [req.params.id],
  );
  res.json({ conversation: conversationView(req.params.id, req.userId), messages: rows.map(messageView) });
});

router.post('/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = Number(req.params.id);
  const member = get('SELECT 1 AS x FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [convId, req.userId]);
  if (!member) return res.status(404).json({ error: 'Conversation not found' });
  const body = String(req.body?.body || '').trim().slice(0, 2000);
  const mediaUrl = req.body?.mediaUrl ? String(req.body.mediaUrl) : null;
  if (!body && !mediaUrl) return res.status(400).json({ error: 'Write a message first.' });

  const now = new Date().toISOString();
  const id = run('INSERT INTO messages (conversation_id, sender_id, body, media_url, created_at) VALUES (?, ?, ?, ?, ?)', [
    convId,
    req.userId,
    body,
    mediaUrl,
    now,
  ]);
  run('UPDATE conversations SET updated_at = ? WHERE id = ?', [now, convId]);
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', [now, convId, req.userId]);

  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  const others = all('SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ?', [convId, req.userId]);
  for (const other of others) {
    notify(other.user_id, req.userId, 'message', `${me.display_name}: ${body.slice(0, 70)}`, '/inbox');
  }
  const row = get(
    `SELECT m.*, u.username, u.display_name, u.avatar_url FROM messages m JOIN users u ON u.id = m.sender_id WHERE m.id = ?`,
    [id],
  );
  res.status(201).json({ message: messageView(row) });
});

router.post('/conversations/:id/read', requireAuth, (req, res) => {
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', [
    new Date().toISOString(),
    req.params.id,
    req.userId,
  ]);
  res.json({ ok: true });
});

router.get('/calls', requireAuth, (req, res) => {
  const rows = all(
    `SELECT c.*, 
       cu.username AS caller_username, cu.display_name AS caller_name, cu.avatar_url AS caller_avatar,
       du.username AS callee_username, du.display_name AS callee_name, du.avatar_url AS callee_avatar
     FROM calls c
     JOIN users cu ON cu.id = c.caller_id
     JOIN users du ON du.id = c.callee_id
     WHERE c.caller_id = ? OR c.callee_id = ?
     ORDER BY c.created_at DESC LIMIT 40`,
    [req.userId, req.userId],
  );
  res.json({
    calls: rows.map((c) => ({
      id: Number(c.id),
      kind: c.kind,
      status: c.status,
      duration: Number(c.duration),
      createdAt: c.created_at,
      outgoing: Number(c.caller_id) === Number(req.userId),
      partner:
        Number(c.caller_id) === Number(req.userId)
          ? { id: Number(c.callee_id), username: c.callee_username, displayName: c.callee_name, avatarUrl: c.callee_avatar }
          : { id: Number(c.caller_id), username: c.caller_username, displayName: c.caller_name, avatarUrl: c.caller_avatar },
    })),
  });
});

router.post('/calls', requireAuth, (req, res) => {
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const kind = req.body?.kind === 'audio' ? 'audio' : 'video';
  const status = ['completed', 'missed', 'declined'].includes(req.body?.status) ? req.body.status : 'completed';
  const duration = clampInt(req.body?.duration, 0, 36000, 0);
  const target = get('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const id = run(
    'INSERT INTO calls (caller_id, callee_id, kind, status, duration, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [req.userId, targetId, kind, status, duration, new Date().toISOString()],
  );
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  if (status === 'missed') {
    notify(targetId, req.userId, 'call', `Missed ${kind} call from ${me.display_name}.`, '/calls');
  } else {
    notify(targetId, req.userId, 'call', `${me.display_name} finished a ${kind} call (${Math.floor(duration / 60)}m ${duration % 60}s).`, '/calls');
  }
  res.status(201).json({ id: Number(id) });
});

router.get('/live', requireAuth, (req, res) => {
  const rows = all(
    `SELECT l.*, u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM live_gifts g WHERE g.stream_id = l.id) AS gift_count,
       (SELECT COALESCE(SUM(g.coins), 0) FROM live_gifts g WHERE g.stream_id = l.id) AS gift_coins
     FROM live_streams l JOIN users u ON u.id = l.host_id
     ORDER BY (l.status = 'live') DESC, l.viewer_count DESC, l.started_at DESC LIMIT 20`,
  );
  res.json({
    streams: rows.map((l) => ({
      id: Number(l.id),
      title: l.title,
      category: l.category,
      status: l.status,
      viewerCount: Number(l.viewer_count),
      thumbnailUrl: l.thumbnail_url,
      startedAt: l.started_at,
      giftCount: Number(l.gift_count),
      giftCoins: Number(l.gift_coins),
      isHost: Number(l.host_id) === Number(req.userId),
      host: { id: Number(l.host_id), username: l.username, displayName: l.display_name, avatarUrl: l.avatar_url },
    })),
    gifts: GIFT_CATALOG,
  });
});

router.post('/live', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const category = String(req.body?.category || 'General').slice(0, 40);
  if (!title) return res.status(400).json({ error: 'Give your stream a title.' });
  const existing = get("SELECT id FROM live_streams WHERE host_id = ? AND status = 'live'", [req.userId]);
  if (existing) return res.status(409).json({ error: 'You already have a live stream running.', streamId: Number(existing.id) });
  const id = run(
    `INSERT INTO live_streams (host_id, title, category, status, viewer_count, thumbnail_url, started_at, ended_at)
     VALUES (?, ?, ?, 'live', 1, ?, ?, NULL)`,
    [req.userId, title, category, `/api/art/live-${req.userId}-${Date.now()}?w=1200&h=700`, new Date().toISOString()],
  );
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  for (const friend of all(
    `SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS id
     FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
    [req.userId, req.userId, req.userId],
  )) {
    notify(friend.id, req.userId, 'live', `${me.display_name} is live: ${title}`, '/live');
  }
  res.status(201).json({ id: Number(id) });
});

router.post('/live/:id/join', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) {
    run('UPDATE live_streams SET viewer_count = viewer_count + 1 WHERE id = ?', [stream.id]);
  }
  res.json({ ok: true });
});

router.post('/live/:id/end', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) return res.status(403).json({ error: 'Only the host can end this stream.' });
  run("UPDATE live_streams SET status = 'ended', ended_at = ? WHERE id = ?", [new Date().toISOString(), stream.id]);
  res.json({ ok: true });
});

router.get('/live/:id', requireAuth, (req, res) => {
  const stream = get(
    `SELECT l.*, u.username, u.display_name, u.avatar_url FROM live_streams l JOIN users u ON u.id = l.host_id WHERE l.id = ?`,
    [req.params.id],
  );
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  const chat = all(
    `SELECT m.*, u.username, u.display_name, u.avatar_url FROM live_messages m JOIN users u ON u.id = m.user_id
     WHERE m.stream_id = ? ORDER BY m.created_at DESC LIMIT 60`,
    [stream.id],
  ).reverse();
  const gifts = all(
    `SELECT g.*, u.username, u.display_name, u.avatar_url FROM live_gifts g JOIN users u ON u.id = g.user_id
     WHERE g.stream_id = ? ORDER BY g.created_at DESC LIMIT 30`,
    [stream.id],
  );
  const guests = all(
    `SELECT g.*, u.username, u.display_name, u.avatar_url FROM live_guests g JOIN users u ON u.id = g.user_id
     WHERE g.stream_id = ? ORDER BY g.created_at ASC`,
    [stream.id],
  );
  res.json({
    stream: {
      id: Number(stream.id),
      title: stream.title,
      category: stream.category,
      status: stream.status,
      viewerCount: Number(stream.viewer_count),
      thumbnailUrl: stream.thumbnail_url,
      startedAt: stream.started_at,
      isHost: Number(stream.host_id) === Number(req.userId),
      host: { id: Number(stream.host_id), username: stream.username, displayName: stream.display_name, avatarUrl: stream.avatar_url },
    },
    chat: chat.map((m) => ({
      id: Number(m.id),
      body: m.body,
      createdAt: m.created_at,
      user: { id: Number(m.user_id), username: m.username, displayName: m.display_name, avatarUrl: m.avatar_url },
    })),
    gifts: gifts.map((g) => ({
      id: Number(g.id),
      gift: g.gift,
      coins: Number(g.coins),
      createdAt: g.created_at,
      user: { username: g.username, displayName: g.display_name, avatarUrl: g.avatar_url },
    })),
    guests: guests.map((g) => ({
      id: Number(g.id),
      status: g.status,
      user: { id: Number(g.user_id), username: g.username, displayName: g.display_name, avatarUrl: g.avatar_url },
    })),
    giftCatalog: GIFT_CATALOG,
  });
});

router.post('/live/:id/chat', requireAuth, (req, res) => {
  const body = String(req.body?.body || '').trim().slice(0, 400);
  if (!body) return res.status(400).json({ error: 'Message cannot be empty.' });
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (stream.status !== 'live') return res.status(409).json({ error: 'This stream has ended.' });
  const id = run('INSERT INTO live_messages (stream_id, user_id, body, created_at) VALUES (?, ?, ?, ?)', [
    stream.id,
    req.userId,
    body,
    new Date().toISOString(),
  ]);
  const row = get(
    `SELECT m.*, u.username, u.display_name, u.avatar_url FROM live_messages m JOIN users u ON u.id = m.user_id WHERE m.id = ?`,
    [id],
  );
  res.status(201).json({
    message: {
      id: Number(row.id),
      body: row.body,
      createdAt: row.created_at,
      user: { id: Number(row.user_id), username: row.username, displayName: row.display_name, avatarUrl: row.avatar_url },
    },
  });
});

router.post('/live/:id/heart', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  res.json({ ok: true, at: Date.now() });
});

router.post('/live/:id/gift', requireAuth, (req, res) => {
  const gift = GIFT_CATALOG.find((g) => g.id === String(req.body?.gift || ''));
  if (!gift) return res.status(400).json({ error: 'Unknown gift.' });
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  const me = get('SELECT * FROM users WHERE id = ?', [req.userId]);
  if (Number(me.coins) < gift.coins) return res.status(402).json({ error: 'Not enough coins for that gift.' });

  run('UPDATE users SET coins = coins - ? WHERE id = ?', [gift.coins, req.userId]);
  addCoins(stream.host_id, gift.coins);
  run('INSERT INTO live_gifts (stream_id, user_id, gift, coins, created_at) VALUES (?, ?, ?, ?, ?)', [
    stream.id,
    req.userId,
    gift.name,
    gift.coins,
    new Date().toISOString(),
  ]);
  run('INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    req.userId,
    stream.host_id,
    gift.coins,
    'gift',
    `Live stream gift: ${gift.name}`,
    new Date().toISOString(),
  ]);
  notify(stream.host_id, req.userId, 'gift', `${me.display_name} sent you a ${gift.name} (${gift.coins} coins).`, '/trade');
  res.json({ ok: true, balance: Number(get('SELECT coins FROM users WHERE id = ?', [req.userId]).coins) });
});

router.post('/live/:id/invite', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) return res.status(403).json({ error: 'Only the host can invite guests.' });
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const target = get('SELECT * FROM users WHERE id = ?', [targetId]);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const existing = get('SELECT * FROM live_guests WHERE stream_id = ? AND user_id = ?', [stream.id, targetId]);
  if (existing) {
    run("UPDATE live_guests SET status = 'invited' WHERE id = ?", [existing.id]);
  } else {
    run('INSERT INTO live_guests (stream_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [
      stream.id,
      targetId,
      'invited',
      new Date().toISOString(),
    ]);
  }
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  notify(targetId, req.userId, 'live_invite', `${me.display_name} invited you as a guest on "${stream.title}".`, `/live?stream=${stream.id}`);
  res.status(201).json({ ok: true });
});

router.post('/live/:id/guest-response', requireAuth, (req, res) => {
  const status = req.body?.status === 'accepted' ? 'accepted' : 'declined';
  const guest = get('SELECT * FROM live_guests WHERE stream_id = ? AND user_id = ?', [req.params.id, req.userId]);
  if (!guest) return res.status(404).json({ error: 'Invitation not found.' });
  run('UPDATE live_guests SET status = ? WHERE id = ?', [status, guest.id]);
  res.json({ ok: true, status });
});

router.get('/games', requireAuth, (req, res) => {
  const games = all('SELECT * FROM games ORDER BY id');
  const leaderboard = all(
    `SELECT g.slug, u.username, u.display_name, u.avatar_url, MAX(s.score) AS best, MAX(s.coins_won) AS coins
     FROM game_scores s JOIN games g ON g.id = s.game_id JOIN users u ON u.id = s.user_id
     GROUP BY g.slug, s.user_id ORDER BY best DESC`,
  );
  const myBest = all(
    'SELECT game_id, MAX(score) AS best, COUNT(*) AS plays FROM game_scores WHERE user_id = ? GROUP BY game_id',
    [req.userId],
  );
  const byGame = {};
  for (const row of myBest) byGame[row.game_id] = { best: Number(row.best), plays: Number(row.plays) };

  res.json({
    games: games.map((g) => ({
      id: Number(g.id),
      slug: g.slug,
      name: g.name,
      description: g.description,
      icon: g.icon,
      accent: g.accent,
      rewardCoins: Number(g.reward_coins),
      playersOnline: Number(g.players_online),
      myBest: byGame[g.id]?.best ?? 0,
      myPlays: byGame[g.id]?.plays ?? 0,
    })),
    leaderboard: leaderboard.map((l) => ({
      slug: l.slug,
      score: Number(l.best),
      coins: Number(l.coins),
      user: { username: l.username, displayName: l.display_name, avatarUrl: l.avatar_url },
    })),
  });
});

router.post('/games/:slug/play', requireAuth, (req, res) => {
  const game = get('SELECT * FROM games WHERE slug = ?', [req.params.slug]);
  if (!game) return res.status(404).json({ error: 'Game not found' });
  const score = clampInt(req.body?.score, 0, 100000, 0);
  const coinsWon = Math.min(game.reward_coins, Math.max(0, Math.round(score / 40)));
  run('INSERT INTO game_scores (game_id, user_id, score, coins_won, created_at) VALUES (?, ?, ?, ?, ?)', [
    game.id,
    req.userId,
    score,
    coinsWon,
    new Date().toISOString(),
  ]);
  if (coinsWon > 0) {
    addCoins(req.userId, coinsWon);
    run('INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (NULL, ?, ?, ?, ?, ?)', [
      req.userId,
      coinsWon,
      'reward',
      `${game.name} reward`,
      new Date().toISOString(),
    ]);
  }
  run('UPDATE games SET players_online = players_online + 1 WHERE id = ?', [game.id]);
  const best = get('SELECT MAX(score) AS best FROM game_scores WHERE game_id = ? AND user_id = ?', [game.id, req.userId]);
  res.json({
    score,
    coinsWon,
    best: Number(best?.best ?? score),
    balance: Number(get('SELECT coins FROM users WHERE id = ?', [req.userId]).coins),
  });
});

export default router;

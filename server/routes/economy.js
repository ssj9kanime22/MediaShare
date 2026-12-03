import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { publicUser, notify, clampInt, addCoins } from '../helpers.js';

const router = Router();

function requireAdmin(req, res, next) {
  const me = get('SELECT role FROM users WHERE id = ?', [req.userId]);
  if (!me || !['admin', 'moderator'].includes(me.role)) {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

router.get('/wallet', requireAuth, (req, res) => {
  const me = get('SELECT * FROM users WHERE id = ?', [req.userId]);
  const rows = all(
    `SELECT t.*, fu.username AS from_username, fu.display_name AS from_name,
       tu.username AS to_username, tu.display_name AS to_name
     FROM coin_transactions t
     LEFT JOIN users fu ON fu.id = t.from_user_id
     LEFT JOIN users tu ON tu.id = t.to_user_id
     WHERE t.from_user_id = ? OR t.to_user_id = ?
     ORDER BY t.created_at DESC LIMIT 50`,
    [req.userId, req.userId],
  );
  const incoming = get(
    'SELECT COALESCE(SUM(amount), 0) AS n FROM coin_transactions WHERE to_user_id = ? AND created_at > ?',
    [req.userId, new Date(Date.now() - 7 * 86400000).toISOString()],
  );
  const outgoing = get(
    'SELECT COALESCE(SUM(amount), 0) AS n FROM coin_transactions WHERE from_user_id = ? AND created_at > ?',
    [req.userId, new Date(Date.now() - 7 * 86400000).toISOString()],
  );
  const lastBonus = me.last_bonus_at ? new Date(me.last_bonus_at).getTime() : 0;
  res.json({
    balance: Number(me.coins),
    lastBonusAt: me.last_bonus_at,
    bonusAvailable: Date.now() - lastBonus > 24 * 3600 * 1000,
    weekIn: Number(incoming?.n ?? 0),
    weekOut: Number(outgoing?.n ?? 0),
    transactions: rows.map((t) => ({
      id: Number(t.id),
      amount: Number(t.amount),
      kind: t.kind,
      note: t.note,
      createdAt: t.created_at,
      incoming: Number(t.to_user_id) === Number(req.userId),
      from: t.from_user_id ? { id: Number(t.from_user_id), username: t.from_username, displayName: t.from_name } : null,
      to: t.to_user_id ? { id: Number(t.to_user_id), username: t.to_username, displayName: t.to_name } : null,
    })),
  });
});

router.post('/wallet/transfer', requireAuth, (req, res) => {
  const toUserId = clampInt(req.body?.toUserId, 1, Number.MAX_SAFE_INTEGER, 0);
  const amount = clampInt(req.body?.amount, 1, 100000, 0);
  const note = String(req.body?.note || '').slice(0, 120);
  if (toUserId === Number(req.userId)) return res.status(400).json({ error: 'You cannot send coins to yourself.' });
  const target = get('SELECT * FROM users WHERE id = ?', [toUserId]);
  if (!target) return res.status(404).json({ error: 'Recipient not found.' });
  if (amount < 1) return res.status(400).json({ error: 'Enter an amount of at least 1 coin.' });

  const me = get('SELECT * FROM users WHERE id = ?', [req.userId]);
  if (Number(me.coins) < amount) return res.status(402).json({ error: 'Not enough coins for this transfer.' });

  run('UPDATE users SET coins = coins - ? WHERE id = ?', [amount, req.userId]);
  addCoins(toUserId, amount);
  run('INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    req.userId,
    toUserId,
    amount,
    'transfer',
    note || 'Coin transfer',
    new Date().toISOString(),
  ]);
  notify(toUserId, req.userId, 'coins', `${me.display_name} sent you ${amount} coins.`, '/trade');
  res.json({ balance: Number(get('SELECT coins FROM users WHERE id = ?', [req.userId]).coins) });
});

router.post('/wallet/bonus', requireAuth, (req, res) => {
  const me = get('SELECT * FROM users WHERE id = ?', [req.userId]);
  const last = me.last_bonus_at ? new Date(me.last_bonus_at).getTime() : 0;
  if (Date.now() - last < 24 * 3600 * 1000) {
    return res.status(429).json({ error: 'Your daily bonus is not ready yet.' });
  }
  const amount = 100;
  addCoins(req.userId, amount);
  run('UPDATE users SET last_bonus_at = ? WHERE id = ?', [new Date().toISOString(), req.userId]);
  run('INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (NULL, ?, ?, ?, ?, ?)', [
    req.userId,
    amount,
    'bonus',
    'Daily check-in bonus',
    new Date().toISOString(),
  ]);
  res.json({ balance: Number(get('SELECT coins FROM users WHERE id = ?', [req.userId]).coins), amount });
});

router.get('/wallet/recipients', requireAuth, (req, res) => {
  const rows = all(
    `SELECT u.* FROM users u WHERE u.id != ? AND u.id IN (
       SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END
       FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)
     ) ORDER BY u.display_name`,
    [req.userId, req.userId, req.userId, req.userId],
  );
  res.json({ recipients: rows.map(publicUser) });
});

router.get('/events', requireAuth, (req, res) => {
  const rows = all(
    `SELECT e.*, u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM event_attendees a WHERE a.event_id = e.id) AS attendees,
       (SELECT COUNT(*) FROM event_attendees a WHERE a.event_id = e.id AND a.status = 'going') AS going,
       EXISTS(SELECT 1 FROM event_attendees a2 WHERE a2.event_id = e.id AND a2.user_id = ?) AS rsvped,
       (SELECT a.status FROM event_attendees a WHERE a.event_id = e.id AND a.user_id = ?) AS my_status
     FROM events e JOIN users u ON u.id = e.host_id
     ORDER BY e.starts_at ASC`,
    [req.userId, req.userId],
  );
  const now = Date.now();
  res.json({
    events: rows.map((e) => ({
      id: Number(e.id),
      title: e.title,
      description: e.description,
      startsAt: e.starts_at,
      endsAt: e.ends_at,
      location: e.location,
      coverUrl: e.cover_url,
      isOnline: Boolean(e.is_online),
      attendees: Number(e.attendees),
      going: Number(e.going),
      rsvped: Boolean(e.rsvped),
      myStatus: e.my_status,
      isPast: new Date(e.starts_at).getTime() < now,
      host: { id: Number(e.host_id), username: e.username, displayName: e.display_name, avatarUrl: e.avatar_url },
    })),
  });
});

router.post('/events', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 140);
  const description = String(req.body?.description || '').slice(0, 1200);
  const startsAt = String(req.body?.startsAt || '');
  const location = String(req.body?.location || '').slice(0, 160);
  const isOnline = req.body?.isOnline ? 1 : 0;
  if (!title) return res.status(400).json({ error: 'Give your event a title.' });
  if (!startsAt || Number.isNaN(new Date(startsAt).getTime())) return res.status(400).json({ error: 'Pick a valid start time.' });

  const id = run(
    `INSERT INTO events (host_id, title, description, starts_at, ends_at, location, cover_url, is_online, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      req.userId,
      title,
      description,
      new Date(startsAt).toISOString(),
      new Date(new Date(startsAt).getTime() + 2 * 3600 * 1000).toISOString(),
      location || (isOnline ? 'MediaShare Live' : ''),
      `/api/art/event-${encodeURIComponent(title.slice(0, 20))}?w=1200&h=600`,
      isOnline,
      new Date().toISOString(),
    ],
  );
  run('INSERT INTO event_attendees (event_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [
    id,
    req.userId,
    'going',
    new Date().toISOString(),
  ]);
  res.status(201).json({ id: Number(id) });
});

router.post('/events/:id/rsvp', requireAuth, (req, res) => {
  const status = ['going', 'interested', 'none'].includes(req.body?.status) ? req.body.status : 'going';
  const event = get('SELECT * FROM events WHERE id = ?', [req.params.id]);
  if (!event) return res.status(404).json({ error: 'Event not found' });
  if (status === 'none') {
    run('DELETE FROM event_attendees WHERE event_id = ? AND user_id = ?', [event.id, req.userId]);
    return res.json({ ok: true, status: null });
  }
  run(
    `INSERT INTO event_attendees (event_id, user_id, status, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(event_id, user_id) DO UPDATE SET status = excluded.status`,
    [event.id, req.userId, status, new Date().toISOString()],
  );
  if (Number(event.host_id) !== Number(req.userId)) {
    const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
    notify(event.host_id, req.userId, 'event_rsvp', `${me.display_name} is ${status} for ${event.title}.`, '/events');
  }
  res.json({ ok: true, status });
});

router.get('/admin/stats', requireAuth, requireAdmin, (req, res) => {
  const counts = {
    users: Number(get('SELECT COUNT(*) AS n FROM users')?.n ?? 0),
    posts: Number(get('SELECT COUNT(*) AS n FROM posts')?.n ?? 0),
    messages: Number(get('SELECT COUNT(*) AS n FROM messages')?.n ?? 0),
    liveStreams: Number(get('SELECT COUNT(*) AS n FROM live_streams')?.n ?? 0),
    events: Number(get('SELECT COUNT(*) AS n FROM events')?.n ?? 0),
    coinsCirculating: Number(get('SELECT COALESCE(SUM(coins), 0) AS n FROM users')?.n ?? 0),
    openReports: Number(get("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'")?.n ?? 0),
  };
  const recentUsers = all('SELECT * FROM users ORDER BY created_at DESC LIMIT 6').map(publicUser);
  const reports = all(
    `SELECT r.*, u.username, u.display_name, u.avatar_url FROM reports r JOIN users u ON u.id = r.reporter_id
     ORDER BY r.created_at DESC LIMIT 20`,
  ).map((r) => ({
    id: Number(r.id),
    targetType: r.target_type,
    targetId: Number(r.target_id),
    reason: r.reason,
    status: r.status,
    createdAt: r.created_at,
    reporter: { username: r.username, displayName: r.display_name, avatarUrl: r.avatar_url },
  }));
  res.json({ counts, recentUsers, reports });
});

router.get('/admin/users', requireAuth, requireAdmin, (req, res) => {
  const users = all('SELECT * FROM users ORDER BY created_at DESC').map((u) => ({
    ...publicUser(u),
    email: u.email,
    posts: Number(get('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?', [u.id])?.n ?? 0),
  }));
  res.json({ users });
});

router.patch('/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const target = get('SELECT * FROM users WHERE id = ?', [req.params.id]);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (req.body?.role && ['member', 'moderator', 'admin'].includes(req.body.role)) {
    run('UPDATE users SET role = ? WHERE id = ?', [req.body.role, target.id]);
  }
  if (req.body?.grantCoins) {
    const amount = clampInt(req.body.grantCoins, 1, 10000, 0);
    addCoins(target.id, amount);
    run('INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at) VALUES (NULL, ?, ?, ?, ?, ?)', [
      target.id,
      amount,
      'bonus',
      'Admin coin grant',
      new Date().toISOString(),
    ]);
    notify(target.id, req.userId, 'coins', `An admin granted you ${amount} coins.`, '/trade');
  }
  res.json({ user: publicUser(get('SELECT * FROM users WHERE id = ?', [target.id])) });
});

router.post('/admin/reports/:id/resolve', requireAuth, requireAdmin, (req, res) => {
  run("UPDATE reports SET status = 'resolved' WHERE id = ?", [req.params.id]);
  res.json({ ok: true });
});

router.post('/reports', requireAuth, (req, res) => {
  const targetType = ['post', 'user', 'comment', 'stream'].includes(req.body?.targetType) ? req.body.targetType : 'post';
  const targetId = clampInt(req.body?.targetId, 1, Number.MAX_SAFE_INTEGER, 0);
  const reason = String(req.body?.reason || '').trim().slice(0, 500);
  if (!reason) return res.status(400).json({ error: 'Describe the issue you are reporting.' });
  run('INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    req.userId,
    targetType,
    targetId,
    reason,
    'open',
    new Date().toISOString(),
  ]);
  res.status(201).json({ ok: true });
});

export default router;

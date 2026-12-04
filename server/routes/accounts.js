import { Router } from 'express';
import { all, get, run } from '../db.js';
import { hashPassword, verifyPassword, setSessionCookie, clearSessionCookie, requireAuth } from '../auth.js';
import {
  publicUser,
  notify,
  friendState,
  getUserById,
  getUserByUsername,
  clampInt,
  banPayload,
  isCeo,
  followCounts,
  touchPresence,
  PRIVACY_OPTIONS,
} from '../helpers.js';
import { grantLoginReward } from './rewards.js';

const router = Router();
const USERNAME_RE = /^[a-z0-9._]{3,24}$/;

function sessionPayload(userId) {
  const row = getUserById(userId);
  if (!row) return null;
  const unreadNotifications = get(
    'SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND is_read = 0',
    [userId],
  );
  const unreadMessages = get(
    `SELECT COUNT(*) AS n FROM messages m
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = ?
     WHERE m.sender_id != ? AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)`,
    [userId, userId],
  );
  const friendRequests = get(
    `SELECT COUNT(*) AS n FROM friendships WHERE addressee_id = ? AND status = 'pending'`,
    [userId],
  );
  const following = followCounts(userId);
  return {
    user: publicUser(row),
    privacy: {
      canCall: row.can_call || 'friends',
      canMessage: row.can_message || 'friends',
    },
    banned: banPayload(row),
    isCeo: isCeo(row),
    jumpscareAt: row.jumpscare_at || null,
    followerCount: following.followers,
    followingCount: following.following,
    unreadNotifications: Number(unreadNotifications?.n ?? 0),
    unreadMessages: Number(unreadMessages?.n ?? 0),
    friendRequests: Number(friendRequests?.n ?? 0),
  };
}

router.post('/auth/register', (req, res) => {
  const body = req.body || {};
  const username = String(body.username || '').trim().toLowerCase();
  const email = String(body.email || '').trim().toLowerCase();
  const password = String(body.password || '');
  const displayName = String(body.displayName || '').trim() || username;

  if (!USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'Username must be 3-24 characters: letters, numbers, dots or underscores.' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Enter a valid email address.' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters.' });
  }
  if (get('SELECT id FROM users WHERE lower(username) = ?', [username])) {
    return res.status(409).json({ error: 'That username is already taken.' });
  }
  if (get('SELECT id FROM users WHERE lower(email) = ?', [email])) {
    return res.status(409).json({ error: 'An account with that email already exists.' });
  }

  const now = new Date().toISOString();
  const id = Number(
    run(
      `INSERT INTO users (username, email, password_hash, display_name, bio, avatar_url, cover_url, coins, role, location, website, last_bonus_at, created_at)
       VALUES (?, ?, ?, ?, '', ?, ?, 250, 'member', '', '', NULL, ?)`,
      [
        username,
        email,
        hashPassword(password),
        displayName,
        `/api/avatar/${username}`,
        `/api/art/cover-${username}?w=1400&h=480`,
        now,
      ],
    ),
  );

  notify(id, null, 'system', 'Welcome to MediaShare! You received 250 welcome coins.', '/trade');
  const iris = getUserByUsername('iris');
  if (iris) {
    run(
      'INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?)',
      [id, iris.id, 'pending', now],
    );
  }
  setSessionCookie(res, id);
  res.status(201).json(sessionPayload(id));
});

router.post('/auth/login', (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });

  const row = get('SELECT * FROM users WHERE lower(email) = ? OR lower(username) = ?', [email, email]);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return res.status(401).json({ error: 'Those credentials do not match our records.' });
  }
  touchPresence(row.id);
  const reward = grantLoginReward(row.id);
  setSessionCookie(res, row.id);
  res.json({ ...sessionPayload(row.id), loginReward: reward?.awarded || 0 });
});

router.post('/auth/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/auth/me', (req, res) => {
  if (!req.userId) return res.status(401).json({ error: 'Not signed in' });
  const payload = sessionPayload(req.userId);
  if (!payload) return res.status(401).json({ error: 'Not signed in' });
  touchPresence(req.userId);
  res.json(payload);
});

// Privacy: who may call / message me. Stored per user, enforced on the server.
router.patch('/users/me/privacy', requireAuth, (req, res) => {
  const body = req.body || {};
  const updates = [];
  const params = [];
  if (body.canCall !== undefined) {
    if (!PRIVACY_OPTIONS.includes(body.canCall)) return res.status(400).json({ error: 'Invalid call privacy option.' });
    updates.push('can_call = ?');
    params.push(body.canCall);
  }
  if (body.canMessage !== undefined) {
    if (!PRIVACY_OPTIONS.includes(body.canMessage)) return res.status(400).json({ error: 'Invalid message privacy option.' });
    updates.push('can_message = ?');
    params.push(body.canMessage);
  }
  if (!updates.length) return res.status(400).json({ error: 'Nothing to update.' });
  params.push(req.userId);
  run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
  res.json(sessionPayload(req.userId));
});

router.patch('/users/me', requireAuth, (req, res) => {
  const body = req.body || {};
  const fields = [];
  const params = [];
  const map = {
    displayName: 'display_name',
    bio: 'bio',
    location: 'location',
    website: 'website',
    avatarUrl: 'avatar_url',
    coverUrl: 'cover_url',
  };
  for (const [key, column] of Object.entries(map)) {
    if (body[key] !== undefined) {
      fields.push(`${column} = ?`);
      params.push(String(body[key]).slice(0, 600));
    }
  }
  if (!fields.length) return res.status(400).json({ error: 'Nothing to update.' });
  params.push(req.userId);
  run(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`, params);
  res.json(sessionPayload(req.userId));
});

router.get('/users/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) return res.json({ users: [] });
  const users = all(
    `SELECT * FROM users WHERE lower(username) LIKE ? OR lower(display_name) LIKE ?
     ORDER BY display_name LIMIT 12`,
    [`%${q}%`, `%${q}%`],
  ).map((u) => ({ ...publicUser(u), friendState: friendState(req.userId, u.id) }));
  res.json({ users });
});

router.get('/users/:username', requireAuth, (req, res) => {
  const row = getUserByUsername(req.params.username);
  if (!row) return res.status(404).json({ error: 'Profile not found' });
  const stats = {
    posts: Number(get('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?', [row.id])?.n ?? 0),
    friends: Number(
      get(
        `SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
        [row.id, row.id],
      )?.n ?? 0,
    ),
    likes: Number(
      get('SELECT COUNT(*) AS n FROM likes l JOIN posts p ON p.id = l.post_id WHERE p.user_id = ?', [row.id])?.n ?? 0,
    ),
    views: Number(get('SELECT COALESCE(SUM(views), 0) AS n FROM posts WHERE user_id = ?', [row.id])?.n ?? 0),
    followers: followCounts(row.id).followers,
    following: followCounts(row.id).following,
  };
  res.json({
    user: publicUser(row),
    stats,
    friendState: friendState(req.userId, row.id),
    followState: followCounts(row.id).followers >= 0 ? followStateFor(req.userId, row.id) : null,
    isSelf: Number(req.userId) === Number(row.id),
    privacy: Number(req.userId) === Number(row.id)
      ? { canCall: row.can_call || 'friends', canMessage: row.can_message || 'friends' }
      : null,
  });
});

router.get('/friends', requireAuth, (req, res) => {
  const me = req.userId;
  const friends = all(
    `SELECT u.*, f.created_at AS friends_since FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
     WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)
     ORDER BY u.display_name`,
    [me, me, me],
  ).map((u) => ({ ...publicUser(u), friendsSince: u.friends_since }));

  const incoming = all(
    `SELECT f.id AS request_id, f.created_at, u.* FROM friendships f
     JOIN users u ON u.id = f.requester_id
     WHERE f.addressee_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
    [me],
  ).map((u) => ({ ...publicUser(u), requestId: Number(u.request_id), requestedAt: u.created_at }));

  const outgoing = all(
    `SELECT f.id AS request_id, f.created_at, u.* FROM friendships f
     JOIN users u ON u.id = f.addressee_id
     WHERE f.requester_id = ? AND f.status = 'pending' ORDER BY f.created_at DESC`,
    [me],
  ).map((u) => ({ ...publicUser(u), requestId: Number(u.request_id), requestedAt: u.created_at }));

  const suggestions = all(
    `SELECT * FROM users WHERE id != ?
       AND id NOT IN (
         SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END
         FROM friendships WHERE requester_id = ? OR addressee_id = ?
       )
     ORDER BY coins DESC LIMIT 8`,
    [me, me, me, me],
  ).map((u) => publicUser(u));

  res.json({ friends, incoming, outgoing, suggestions });
});

router.post('/friends/request', requireAuth, (req, res) => {
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (targetId === Number(req.userId)) return res.status(400).json({ error: 'You cannot add yourself.' });

  const existing = get(
    `SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`,
    [req.userId, targetId, targetId, req.userId],
  );
  const now = new Date().toISOString();
  if (existing) {
    if (existing.status === 'accepted') return res.status(409).json({ error: 'You are already friends.' });
    if (Number(existing.requester_id) === targetId) {
      run('UPDATE friendships SET status = ? WHERE id = ?', ['accepted', existing.id]);
      notify(targetId, req.userId, 'friend_accept', `${getUserById(req.userId).display_name} accepted your friend request.`, '/friends');
      return res.json({ ok: true, state: 'friends' });
    }
    return res.status(409).json({ error: 'Request already sent.' });
  }
  run(
    'INSERT INTO friendships (requester_id, addressee_id, status, created_at) VALUES (?, ?, ?, ?)',
    [req.userId, targetId, 'pending', now],
  );
  notify(targetId, req.userId, 'friend_request', `${getUserById(req.userId).display_name} sent you a friend request.`, '/friends');
  res.status(201).json({ ok: true, state: 'requested' });
});

router.post('/friends/respond', requireAuth, (req, res) => {
  const requestId = clampInt(req.body?.requestId, 1, Number.MAX_SAFE_INTEGER, 0);
  const action = String(req.body?.action || '');
  const row = get('SELECT * FROM friendships WHERE id = ?', [requestId]);
  if (!row || Number(row.addressee_id) !== Number(req.userId) || row.status !== 'pending') {
    return res.status(404).json({ error: 'Friend request not found' });
  }
  if (!['accept', 'decline'].includes(action)) return res.status(400).json({ error: 'Invalid action' });
  if (action === 'accept') {
    run('UPDATE friendships SET status = ? WHERE id = ?', ['accepted', requestId]);
    notify(row.requester_id, req.userId, 'friend_accept', `${getUserById(req.userId).display_name} accepted your friend request.`, '/friends');
  } else {
    run('DELETE FROM friendships WHERE id = ?', [requestId]);
  }
  res.json({ ok: true, state: action === 'accept' ? 'friends' : 'declined' });
});

router.delete('/friends/:userId', requireAuth, (req, res) => {
  const targetId = clampInt(req.params.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  run(
    `DELETE FROM friendships WHERE status = 'accepted'
       AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))`,
    [req.userId, targetId, targetId, req.userId],
  );
  res.json({ ok: true });
});

router.get('/notifications', requireAuth, (req, res) => {
  const rows = all(
    `SELECT n.*, u.username AS actor_username, u.display_name AS actor_name, u.avatar_url AS actor_avatar
     FROM notifications n LEFT JOIN users u ON u.id = n.actor_id
     WHERE n.user_id = ? ORDER BY n.created_at DESC LIMIT 40`,
    [req.userId],
  );
  res.json({
    notifications: rows.map((n) => ({
      id: Number(n.id),
      type: n.type,
      body: n.body,
      link: n.link,
      isRead: Boolean(n.is_read),
      createdAt: n.created_at,
      actor: n.actor_id
        ? { id: Number(n.actor_id), username: n.actor_username, displayName: n.actor_name, avatarUrl: n.actor_avatar }
        : null,
    })),
  });
});

router.post('/notifications/read-all', requireAuth, (req, res) => {
  run('UPDATE notifications SET is_read = 1 WHERE user_id = ?', [req.userId]);
  res.json({ ok: true });
});

router.post('/notifications/:id/read', requireAuth, (req, res) => {
  run('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
  res.json({ ok: true });
});

export default router;

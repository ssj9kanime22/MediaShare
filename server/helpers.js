import { all, get, run } from './db.js';

const ONLINE_WINDOW_MS = 2 * 60 * 1000;

export function publicUser(u) {
  if (!u) return null;
  const lastSeen = u.last_seen_at ? new Date(u.last_seen_at).getTime() : 0;
  return {
    id: Number(u.id),
    username: u.username,
    displayName: u.display_name,
    bio: u.bio || '',
    avatarUrl: u.avatar_url,
    coverUrl: u.cover_url,
    coins: Number(u.coins ?? 0),
    role: u.role,
    location: u.location || '',
    website: u.website || '',
    createdAt: u.created_at,
    isBot: Boolean(u.is_bot),
    canCall: u.can_call || 'friends',
    canMessage: u.can_message || 'friends',
    online: lastSeen > 0 && Date.now() - lastSeen < ONLINE_WINDOW_MS,
    lastSeenAt: u.last_seen_at || null,
  };
}

export function getUserById(id) {
  return get('SELECT * FROM users WHERE id = ?', [id]);
}

export function getUserByUsername(username) {
  return get('SELECT * FROM users WHERE lower(username) = lower(?)', [username]);
}

export function notify(userId, actorId, type, body, link = '/') {
  if (!userId) return;
  run(
    `INSERT INTO notifications (user_id, actor_id, type, body, link, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
    [userId, actorId ?? null, type, body, link, new Date().toISOString()],
  );
}

export function friendState(viewerId, targetId) {
  if (!viewerId) return 'none';
  if (Number(viewerId) === Number(targetId)) return 'self';
  const row = get(
    `SELECT * FROM friendships
     WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)
     LIMIT 1`,
    [viewerId, targetId, targetId, viewerId],
  );
  if (!row) return 'none';
  if (row.status === 'accepted') return 'friends';
  if (row.status === 'pending') return Number(row.requester_id) === Number(viewerId) ? 'requested' : 'incoming';
  return 'none';
}

export function friendIds(userId) {
  if (!userId) return [];
  return all(
    `SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END AS id
     FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
    [userId, userId, userId],
  ).map((r) => Number(r.id));
}

/* ---------------------------------------------------------------- follows -- */

export function followCounts(userId) {
  const followers = get('SELECT COUNT(*) AS n FROM follows WHERE following_id = ?', [userId]);
  const following = get('SELECT COUNT(*) AS n FROM follows WHERE follower_id = ?', [userId]);
  return { followers: Number(followers?.n ?? 0), following: Number(following?.n ?? 0) };
}

export function followState(viewerId, targetId) {
  if (!viewerId) return 'none';
  if (Number(viewerId) === Number(targetId)) return 'self';
  const row = get('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND following_id = ?', [
    viewerId,
    targetId,
  ]);
  return row ? 'following' : 'none';
}

export function followList(userId, direction, viewerId) {
  const sql =
    direction === 'followers'
      ? `SELECT u.*, f.created_at AS followed_at FROM follows f JOIN users u ON u.id = f.follower_id
         WHERE f.following_id = ? ORDER BY f.created_at DESC LIMIT 200`
      : `SELECT u.*, f.created_at AS followed_at FROM follows f JOIN users u ON u.id = f.following_id
         WHERE f.follower_id = ? ORDER BY f.created_at DESC LIMIT 200`;
  return all(sql, [userId]).map((row) => ({
    ...publicUser(row),
    followedAt: row.followed_at,
    isFollowing: Boolean(
      viewerId &&
        get('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND following_id = ?', [viewerId, row.id]),
    ),
    followsYou: Boolean(
      viewerId && get('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND following_id = ?', [row.id, viewerId]),
    ),
  }));
}

/* -------------------------------------------------------------- privacy -- */

export const PRIVACY_OPTIONS = ['friends', 'everyone', 'nobody'];

// Enforced on the server for every message/call attempt, not just in the UI.
export function canContact(fromId, toId, mode = 'message') {
  if (!fromId || !toId) return { allowed: false, reason: 'Not signed in' };
  if (Number(fromId) === Number(toId)) return { allowed: true, reason: '' };
  const target = getUserById(toId);
  if (!target) return { allowed: false, reason: 'That account no longer exists' };
  const setting = (mode === 'call' ? target.can_call : target.can_message) || 'friends';
  if (setting === 'nobody') {
    return {
      allowed: false,
      reason:
        mode === 'call'
          ? `@${target.username} does not accept calls`
          : `@${target.username} does not accept messages`,
    };
  }
  if (setting === 'everyone') return { allowed: true, reason: '' };
  if (friendState(fromId, toId) === 'friends') return { allowed: true, reason: '' };
  return {
    allowed: false,
    reason:
      mode === 'call'
        ? `@${target.username} only accepts calls from friends`
        : `@${target.username} only accepts messages from friends`,
  };
}

/* ----------------------------------------------------------------- posts -- */

export function postView(row) {
  if (!row) return null;
  return {
    id: Number(row.id),
    kind: row.kind,
    content: row.content || '',
    mediaUrl: row.media_url,
    mediaType: row.media_type,
    thumbnailUrl: row.thumbnail_url || row.media_url,
    duration: Number(row.duration ?? 0),
    views: Number(row.views ?? 0),
    createdAt: row.created_at,
    likeCount: Number(row.like_count ?? 0),
    commentCount: Number(row.comment_count ?? 0),
    liked: Boolean(row.liked),
    saved: Boolean(row.saved),
    author: {
      id: Number(row.user_id),
      username: row.username,
      displayName: row.display_name,
      avatarUrl: row.avatar_url,
      isBot: Boolean(row.is_bot),
      followerCount: Number(row.follower_count ?? 0),
    },
  };
}

const POST_SELECT = `
  SELECT p.*, u.username, u.display_name, u.avatar_url, u.is_bot,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
    (SELECT COUNT(*) FROM follows f WHERE f.following_id = p.user_id) AS follower_count,
    EXISTS(SELECT 1 FROM likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?) AS liked,
    EXISTS(SELECT 1 FROM library_items li WHERE li.post_id = p.id AND li.user_id = ?) AS saved
  FROM posts p JOIN users u ON u.id = p.user_id
`;

export function fetchPosts({ viewerId, kind = 'all', userId = null, authorId = null, limit = 20, search = '' }) {
  const where = [];
  const params = [viewerId ?? 0, viewerId ?? 0];
  if (kind && kind !== 'all') {
    where.push('p.kind = ?');
    params.push(kind);
  }
  if (authorId) {
    where.push('p.user_id = ?');
    params.push(authorId);
  }
  if (userId) {
    where.push('(p.user_id = ? OR p.user_id IN (SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END FROM friendships WHERE status = \'accepted\' AND (requester_id = ? OR addressee_id = ?)))');
    params.push(userId, userId, userId, userId);
  }
  if (search) {
    where.push('(lower(p.content) LIKE ? OR lower(u.username) LIKE ?)');
    params.push(`%${search.toLowerCase()}%`, `%${search.toLowerCase()}%`);
  }
  const sql = `${POST_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.created_at DESC LIMIT ?`;
  params.push(Math.min(Number(limit) || 20, 60));
  return all(sql, params).map(postView);
}

export function getPost(postId, viewerId) {
  const row = get(`${POST_SELECT} WHERE p.id = ?`, [viewerId ?? 0, viewerId ?? 0, postId]);
  return postView(row);
}

/* ------------------------------------------------------------ messaging -- */

export function getOrCreateConversation(userA, userB) {
  const existing = get(
    `SELECT c.id FROM conversations c
     JOIN conversation_members m1 ON m1.conversation_id = c.id AND m1.user_id = ?
     JOIN conversation_members m2 ON m2.conversation_id = c.id AND m2.user_id = ?
     WHERE c.is_group = 0
     ORDER BY c.id LIMIT 1`,
    [userA, userB],
  );
  if (existing) return Number(existing.id);
  const now = new Date().toISOString();
  const id = run('INSERT INTO conversations (is_group, title, created_at, updated_at) VALUES (0, NULL, ?, ?)', [now, now]);
  run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', [id, userA]);
  run('INSERT INTO conversation_members (conversation_id, user_id) VALUES (?, ?)', [id, userB]);
  return Number(id);
}

export function conversationView(convId, viewerId) {
  const conv = get('SELECT * FROM conversations WHERE id = ?', [convId]);
  if (!conv) return null;
  const members = all(
    `SELECT u.* FROM conversation_members m JOIN users u ON u.id = m.user_id WHERE m.conversation_id = ?`,
    [convId],
  ).map(publicUser);
  const others = members.filter((m) => m.id !== Number(viewerId));
  const last = get(
    'SELECT * FROM messages WHERE conversation_id = ? ORDER BY created_at DESC, id DESC LIMIT 1',
    [convId],
  );
  const unread = get(
    `SELECT COUNT(*) AS n FROM messages m JOIN conversation_members cm
       ON cm.conversation_id = m.conversation_id AND cm.user_id = ?
     WHERE m.conversation_id = ? AND m.sender_id != ?
       AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)`,
    [viewerId, convId, viewerId],
  );
  return {
    id: Number(conv.id),
    isGroup: Boolean(conv.is_group),
    title: conv.title || others.map((m) => m.displayName).join(', ') || 'Conversation',
    members,
    partner: others[0] || null,
    lastMessage: last
      ? {
          id: Number(last.id),
          body: last.deleted_at ? 'Message deleted' : last.body,
          senderId: Number(last.sender_id),
          createdAt: last.created_at,
          deleted: Boolean(last.deleted_at),
        }
      : null,
    unreadCount: Number(unread?.n ?? 0),
    updatedAt: conv.updated_at,
  };
}

export function messageReactions(messageId) {
  const rows = all(
    `SELECT r.emoji, r.user_id, u.username, u.display_name, r.created_at
     FROM message_reactions r JOIN users u ON u.id = r.user_id
     WHERE r.message_id = ? ORDER BY r.created_at ASC`,
    [messageId],
  );
  const grouped = new Map();
  for (const row of rows) {
    const entry = grouped.get(row.emoji) || { emoji: row.emoji, count: 0, users: [] };
    entry.count += 1;
    entry.users.push({
      id: Number(row.user_id),
      username: row.username,
      displayName: row.display_name,
    });
    grouped.set(row.emoji, entry);
  }
  return [...grouped.values()];
}

export function messageView(row, viewerId) {
  const reply = row.reply_to_id
    ? get(
        `SELECT m.id, m.body, m.sender_id, m.deleted_at, u.username FROM messages m
         JOIN users u ON u.id = m.sender_id WHERE m.id = ?`,
        [row.reply_to_id],
      )
    : null;
  const deleted = Boolean(row.deleted_at);
  const reactions = messageReactions(row.id);
  return {
    id: Number(row.id),
    conversationId: Number(row.conversation_id),
    senderId: Number(row.sender_id),
    // Ownership is decided by the real sender id so both participants see correct sides.
    mine: viewerId != null && Number(row.sender_id) === Number(viewerId),
    body: deleted ? '' : row.body || '',
    mediaUrl: deleted ? null : row.media_url,
    createdAt: row.created_at,
    editedAt: row.edited_at || null,
    edited: Boolean(row.edited_at),
    deleted,
    deletedBy: row.deleted_by ?? null,
    senderName: row.display_name,
    senderAvatar: row.avatar_url,
    senderUsername: row.username,
    replyTo: reply
      ? {
          id: Number(reply.id),
          body: reply.deleted_at ? 'Message deleted' : reply.body,
          senderUsername: reply.username,
        }
      : null,
    reactions,
    myReactions: viewerId
      ? reactions.filter((r) => r.users.some((u) => u.id === Number(viewerId))).map((r) => r.emoji)
      : [],
  };
}

/* ----------------------------------------------------------------- money -- */

export function addCoins(userId, amount) {
  run('UPDATE users SET coins = coins + ? WHERE id = ?', [amount, userId]);
  return Number(get('SELECT coins FROM users WHERE id = ?', [userId])?.coins ?? 0);
}

/**
 * Records a coin movement in coin_transactions and updates the balance atomically.
 * `ref` makes reward payouts idempotent through the reward_events unique key.
 */
export function creditCoins({ userId, amount, kind = 'transfer', note = '', fromUserId = null, ref = '' }) {
  if (!userId || !amount) return null;
  if (ref) {
    const existing = get('SELECT 1 AS ok FROM reward_events WHERE user_id = ? AND kind = ? AND ref = ?', [
      userId,
      kind,
      ref,
    ]);
    if (existing) {
      return { awarded: false, balance: Number(get('SELECT coins FROM users WHERE id = ?', [userId])?.coins ?? 0) };
    }
    run('INSERT INTO reward_events (user_id, kind, ref, amount, created_at) VALUES (?, ?, ?, ?, ?)', [
      userId,
      kind,
      ref,
      amount,
      new Date().toISOString(),
    ]);
  }
  run(
    `INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [fromUserId, userId, amount, kind, note, new Date().toISOString()],
  );
  const balance = addCoins(userId, amount);
  return { awarded: true, balance };
}

export function spendCoins(userId, amount, kind, note, toUserId = null) {
  const row = get('SELECT coins FROM users WHERE id = ?', [userId]);
  if (!row) return { ok: false, error: 'Account not found' };
  if (Number(row.coins) < amount) return { ok: false, error: 'Not enough coins' };
  run('UPDATE users SET coins = coins - ? WHERE id = ?', [amount, userId]);
  run(
    `INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [userId, toUserId, -Math.abs(amount), kind, note, new Date().toISOString()],
  );
  if (toUserId) addCoins(toUserId, amount);
  return { ok: true, balance: Number(get('SELECT coins FROM users WHERE id = ?', [userId])?.coins ?? 0) };
}

/* ----------------------------------------------------------------- gifts -- */

export const GIFT_FALLBACK = [
  { id: 'star', name: 'Gold Star', coins: 10, icon: 'star', accent: '#F59E0B', sort_order: 1 },
  { id: 'rose', name: 'Red Rose', coins: 25, icon: 'rose', accent: '#EF4444', sort_order: 2 },
  { id: 'thumbs', name: 'Thumbs Up', coins: 50, icon: 'thumbs', accent: '#3B82F6', sort_order: 3 },
  { id: 'heart', name: 'Red Heart', coins: 75, icon: 'heart', accent: '#DC2626', sort_order: 4 },
  { id: 'crown', name: 'Gold Crown', coins: 150, icon: 'crown', accent: '#D97706', sort_order: 5 },
  { id: 'car', name: 'Sports Car', coins: 500, icon: 'car', accent: '#111827', sort_order: 6 },
  { id: 'jet', name: 'Private Jet', coins: 1500, icon: 'jet', accent: '#0EA5E9', sort_order: 7 },
  { id: 'yacht', name: 'Luxury Yacht', coins: 2500, icon: 'yacht', accent: '#0369A1', sort_order: 8 },
  { id: 'castle', name: 'Castle', coins: 5000, icon: 'castle', accent: '#7C3AED', sort_order: 9 },
  { id: 'throne', name: 'Royal Throne', coins: 10000, icon: 'throne', accent: '#B45309', sort_order: 10 },
];

export function giftCatalog() {
  const rows = all('SELECT * FROM gift_catalog ORDER BY sort_order ASC');
  if (!rows.length) return GIFT_FALLBACK;
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    coins: Number(r.coins),
    icon: r.icon,
    accent: r.accent,
    sort_order: Number(r.sort_order),
  }));
}

/* ------------------------------------------------------------- utilities -- */

export function clampInt(value, min, max, fallback = min) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export function touchPresence(userId) {
  if (!userId) return;
  run('UPDATE users SET last_seen_at = ? WHERE id = ?', [new Date().toISOString(), userId]);
}

export function banPayload(user) {
  if (!user?.banned_until) return null;
  const until = new Date(user.banned_until).getTime();
  if (Number.isNaN(until) || until <= Date.now()) return null;
  const admin = user.banned_by ? getUserById(user.banned_by) : null;
  return {
    until: user.banned_until,
    remainingMs: until - Date.now(),
    reason: user.ban_reason || 'No reason provided',
    bannedBy: admin?.username || 'mediashareceo',
    username: user.username,
  };
}

export function isBanned(user) {
  return Boolean(banPayload(user));
}

export function isCeo(user) {
  return Boolean(user && String(user.username).toLowerCase() === 'mediashareceo');
}

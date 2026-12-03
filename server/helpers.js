import { all, get, run } from './db.js';

export function publicUser(u) {
  if (!u) return null;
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
    },
  };
}

const POST_SELECT = `
  SELECT p.*, u.username, u.display_name, u.avatar_url,
    (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
    (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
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
      ? { id: Number(last.id), body: last.body, senderId: Number(last.sender_id), createdAt: last.created_at }
      : null,
    unreadCount: Number(unread?.n ?? 0),
    updatedAt: conv.updated_at,
  };
}

export function messageView(row) {
  return {
    id: Number(row.id),
    conversationId: Number(row.conversation_id),
    senderId: Number(row.sender_id),
    body: row.body || '',
    mediaUrl: row.media_url,
    createdAt: row.created_at,
    senderName: row.display_name,
    senderAvatar: row.avatar_url,
    senderUsername: row.username,
  };
}

export function clampInt(value, min, max, fallback = min) {
  const n = Number.parseInt(value, 10);
  if (Number.isNaN(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}

export function addCoins(userId, amount) {
  run('UPDATE users SET coins = coins + ? WHERE id = ?', [amount, userId]);
  return Number(get('SELECT coins FROM users WHERE id = ?', [userId])?.coins ?? 0);
}

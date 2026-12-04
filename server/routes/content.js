import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  publicUser,
  notify,
  fetchPosts,
  getPost,
  postView,
  followState,
  creditCoins,
  clampInt,
  friendIds,
} from '../helpers.js';

const router = Router();

router.get('/posts', requireAuth, (req, res) => {
  const kind = String(req.query.kind || 'all');
  const scope = String(req.query.scope || 'all');
  const limit = clampInt(req.query.limit, 1, 40, 20);
  const search = String(req.query.q || '').trim();
  const author = req.query.username ? get('SELECT id FROM users WHERE lower(username) = lower(?)', [String(req.query.username)]) : null;
  const posts = fetchPosts({
    viewerId: req.userId,
    kind: ['all', 'post', 'video', 'reel'].includes(kind) ? kind : 'all',
    authorId: author?.id ?? null,
    userId: scope === 'friends' ? req.userId : null,
    limit,
    search,
  });
  res.json({ posts });
});

// Single post lookup — the video player and permalinks depend on this route.
router.get('/posts/:id', requireAuth, (req, res) => {
  const id = clampInt(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0);
  if (!id) return res.status(400).json({ error: 'Invalid post id' });
  const exists = get('SELECT id FROM posts WHERE id = ?', [id]);
  if (!exists) return res.status(404).json({ error: 'Post not found' });
  res.json({ post: getPost(id, req.userId) });
});

router.post('/posts/:id/report', requireAuth, (req, res) => {
  const id = clampInt(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0);
  if (!id) return res.status(400).json({ error: 'Invalid post id' });
  const post = get('SELECT id FROM posts WHERE id = ?', [id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const reason = String(req.body?.reason || '').trim().slice(0, 300) || 'Reported by a member';
  const existing = get(
    "SELECT 1 AS ok FROM reports WHERE reporter_id = ? AND target_type = 'post' AND target_id = ? AND status = 'open'",
    [req.userId, id],
  );
  if (existing) return res.json({ ok: true, alreadyReported: true });
  run(
    "INSERT INTO reports (reporter_id, target_type, target_id, reason, status, created_at) VALUES (?, 'post', ?, ?, 'open', ?)",
    [req.userId, id, reason, new Date().toISOString()],
  );
  res.json({ ok: true });
});

router.post('/posts', requireAuth, (req, res) => {
  const body = req.body || {};
  const content = String(body.content || '').trim().slice(0, 2000);
  const mediaUrl = body.mediaUrl ? String(body.mediaUrl) : null;
  const mediaType = mediaUrl ? String(body.mediaType || 'image') : null;
  const kind = ['post', 'video', 'reel'].includes(body.kind) ? body.kind : mediaType === 'video' ? 'video' : 'post';
  if (!content && !mediaUrl) return res.status(400).json({ error: 'Add a caption or media before sharing.' });

  const id = run(
    `INSERT INTO posts (user_id, kind, content, media_url, media_type, thumbnail_url, duration, views, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      req.userId,
      kind,
      content,
      mediaUrl,
      mediaType,
      body.thumbnailUrl ? String(body.thumbnailUrl) : mediaUrl,
      clampInt(body.duration, 0, 86400, 0),
      new Date().toISOString(),
    ],
  );
  run('INSERT INTO history_items (user_id, post_id, kind, created_at) VALUES (?, ?, ?, ?)', [
    req.userId,
    id,
    'post',
    new Date().toISOString(),
  ]);
  const author = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  for (const friendId of friendIds(req.userId).slice(0, 20)) {
    notify(friendId, req.userId, 'new_post', `${author.display_name} shared something new.`, '/');
  }
  res.status(201).json({ post: getPost(id, req.userId) });
});

router.delete('/posts/:id', requireAuth, (req, res) => {
  const post = get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const me = get('SELECT role FROM users WHERE id = ?', [req.userId]);
  if (Number(post.user_id) !== Number(req.userId) && me?.role !== 'admin') {
    return res.status(403).json({ error: 'You can only delete your own posts.' });
  }
  run('DELETE FROM posts WHERE id = ?', [post.id]);
  run('DELETE FROM likes WHERE post_id = ?', [post.id]);
  run('DELETE FROM comments WHERE post_id = ?', [post.id]);
  run('DELETE FROM library_items WHERE post_id = ?', [post.id]);
  res.json({ ok: true });
});

router.post('/posts/:id/like', requireAuth, (req, res) => {
  const post = get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const existing = get('SELECT 1 AS x FROM likes WHERE post_id = ? AND user_id = ?', [post.id, req.userId]);
  if (existing) {
    run('DELETE FROM likes WHERE post_id = ? AND user_id = ?', [post.id, req.userId]);
  } else {
    run('INSERT INTO likes (post_id, user_id, created_at) VALUES (?, ?, ?)', [post.id, req.userId, new Date().toISOString()]);
    if (Number(post.user_id) !== Number(req.userId)) {
      const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
      notify(post.user_id, req.userId, 'like', `${me.display_name} liked your post.`, '/');
      // 1 coin per unique liker per post — the reward ref makes it idempotent.
      creditCoins({
        userId: post.user_id,
        amount: 1,
        kind: 'like_reward',
        note: 'Like received on your content',
        fromUserId: req.userId,
        ref: `like:${post.id}:${req.userId}`,
      });
    }
  }
  res.json({ post: getPost(post.id, req.userId) });
});

router.post('/posts/:id/view', requireAuth, (req, res) => {
  const post = get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  run('UPDATE posts SET views = views + 1 WHERE id = ?', [post.id]);
  run('INSERT INTO history_items (user_id, post_id, kind, created_at) VALUES (?, ?, ?, ?)', [
    req.userId,
    post.id,
    'view',
    new Date().toISOString(),
  ]);
  res.json({ ok: true, views: Number(post.views) + 1 });
});

router.get('/posts/:id/comments', requireAuth, (req, res) => {
  const rows = all(
    `SELECT c.*, u.username, u.display_name, u.avatar_url FROM comments c
     JOIN users u ON u.id = c.user_id WHERE c.post_id = ? ORDER BY c.created_at ASC`,
    [req.params.id],
  );
  res.json({
    comments: rows.map((c) => ({
      id: Number(c.id),
      content: c.content,
      createdAt: c.created_at,
      author: { id: Number(c.user_id), username: c.username, displayName: c.display_name, avatarUrl: c.avatar_url },
    })),
  });
});

router.post('/posts/:id/comments', requireAuth, (req, res) => {
  const content = String(req.body?.content || '').trim().slice(0, 800);
  const post = get('SELECT * FROM posts WHERE id = ?', [req.params.id]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  if (!content) return res.status(400).json({ error: 'Comment cannot be empty.' });
  const id = run('INSERT INTO comments (post_id, user_id, content, created_at) VALUES (?, ?, ?, ?)', [
    post.id,
    req.userId,
    content,
    new Date().toISOString(),
  ]);
  if (Number(post.user_id) !== Number(req.userId)) {
    const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
    notify(post.user_id, req.userId, 'comment', `${me.display_name} commented: "${content.slice(0, 60)}"`, '/');
  }
  res.status(201).json({
    comment: {
      id: Number(id),
      content,
      createdAt: new Date().toISOString(),
      author: publicUser(get('SELECT * FROM users WHERE id = ?', [req.userId])),
    },
  });
});

router.get('/stories', requireAuth, (req, res) => {
  const rows = all(
    `SELECT s.*, u.username, u.display_name, u.avatar_url FROM stories s
     JOIN users u ON u.id = s.user_id
     WHERE s.expires_at > ? ORDER BY s.created_at DESC`,
    [new Date().toISOString()],
  );
  const mine = rows.filter((s) => Number(s.user_id) === Number(req.userId));
  res.json({
    stories: rows
      .filter((s) => Number(s.user_id) !== Number(req.userId))
      .map((s) => ({
        id: Number(s.id),
        mediaUrl: s.media_url,
        caption: s.caption,
        createdAt: s.created_at,
        author: { id: Number(s.user_id), username: s.username, displayName: s.display_name, avatarUrl: s.avatar_url },
      })),
    myStory: mine[0]
      ? { id: Number(mine[0].id), mediaUrl: mine[0].media_url, caption: mine[0].caption, createdAt: mine[0].created_at }
      : null,
  });
});

router.post('/stories', requireAuth, (req, res) => {
  const mediaUrl = req.body?.mediaUrl ? String(req.body.mediaUrl) : null;
  const caption = String(req.body?.caption || '').slice(0, 200);
  if (!mediaUrl && !caption) return res.status(400).json({ error: 'Add a photo or a caption for your story.' });
  const now = new Date();
  const id = run(
    'INSERT INTO stories (user_id, media_url, caption, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    [req.userId, mediaUrl, caption, now.toISOString(), new Date(now.getTime() + 24 * 3600 * 1000).toISOString()],
  );
  res.status(201).json({ id: Number(id), mediaUrl, caption });
});

router.get('/library', requireAuth, (req, res) => {
  const rows = all(
    `SELECT p.*, u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
       0 AS liked, 1 AS saved
     FROM library_items li JOIN posts p ON p.id = li.post_id JOIN users u ON u.id = p.user_id
     WHERE li.user_id = ? ORDER BY li.created_at DESC`,
    [req.userId],
  );
  const uploads = all(
    `SELECT p.*, u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
       EXISTS(SELECT 1 FROM likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?) AS liked,
       EXISTS(SELECT 1 FROM library_items li WHERE li.post_id = p.id AND li.user_id = ?) AS saved
     FROM posts p JOIN users u ON u.id = p.user_id WHERE p.user_id = ? ORDER BY p.created_at DESC`,
    [req.userId, req.userId, req.userId],
  );
  res.json({ saved: rows.map(postView), uploads: uploads.map(postView) });
});

router.post('/library/:postId', requireAuth, (req, res) => {
  const post = get('SELECT id FROM posts WHERE id = ?', [req.params.postId]);
  if (!post) return res.status(404).json({ error: 'Post not found' });
  const existing = get('SELECT 1 AS x FROM library_items WHERE user_id = ? AND post_id = ?', [req.userId, post.id]);
  if (existing) {
    run('DELETE FROM library_items WHERE user_id = ? AND post_id = ?', [req.userId, post.id]);
    return res.json({ saved: false });
  }
  run('INSERT INTO library_items (user_id, post_id, created_at) VALUES (?, ?, ?)', [
    req.userId,
    post.id,
    new Date().toISOString(),
  ]);
  res.json({ saved: true });
});

router.get('/history', requireAuth, (req, res) => {
  const rows = all(
    `SELECT h.id AS history_id, h.kind AS history_kind, h.created_at AS history_at, p.*,
       u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM likes l WHERE l.post_id = p.id) AS like_count,
       (SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id) AS comment_count,
       EXISTS(SELECT 1 FROM likes l2 WHERE l2.post_id = p.id AND l2.user_id = ?) AS liked,
       EXISTS(SELECT 1 FROM library_items li WHERE li.post_id = p.id AND li.user_id = ?) AS saved
     FROM history_items h JOIN posts p ON p.id = h.post_id JOIN users u ON u.id = p.user_id
     WHERE h.user_id = ? ORDER BY h.created_at DESC LIMIT 50`,
    [req.userId, req.userId, req.userId],
  );
  res.json({
    items: rows.map((r) => ({ ...postView(r), historyKind: r.history_kind, viewedAt: r.history_at })),
  });
});

router.delete('/history', requireAuth, (req, res) => {
  run('DELETE FROM history_items WHERE user_id = ?', [req.userId]);
  res.json({ ok: true });
});

router.get('/dashboard', requireAuth, (req, res) => {
  const me = req.userId;
  const friendCount = Number(
    get(
      `SELECT COUNT(*) AS n FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)`,
      [me, me],
    )?.n ?? 0,
  );
  const unread = get(
    `SELECT COUNT(*) AS n FROM messages m
       JOIN conversation_members cm ON cm.conversation_id = m.conversation_id AND cm.user_id = ?
     WHERE m.sender_id != ? AND (cm.last_read_at IS NULL OR m.created_at > cm.last_read_at)`,
    [me, me],
  );
  const suggestions = all(
    `SELECT * FROM users WHERE id != ?
       AND id NOT IN (SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END
                      FROM friendships WHERE requester_id = ? OR addressee_id = ?)
     ORDER BY coins DESC LIMIT 3`,
    [me, me, me, me],
  ).map(publicUser);
  const upcoming = all(
    `SELECT e.*, u.username, u.display_name, u.avatar_url,
       (SELECT COUNT(*) FROM event_attendees a WHERE a.event_id = e.id) AS attendees,
       EXISTS(SELECT 1 FROM event_attendees a2 WHERE a2.event_id = e.id AND a2.user_id = ?) AS rsvped
     FROM events e JOIN users u ON u.id = e.host_id
     WHERE e.starts_at > ? ORDER BY e.starts_at ASC LIMIT 3`,
    [me, new Date().toISOString()],
  );
  const liveNow = all(
    `SELECT l.*, u.username, u.display_name, u.avatar_url FROM live_streams l
     JOIN users u ON u.id = l.host_id WHERE l.status = 'live' ORDER BY l.viewer_count DESC LIMIT 2`,
  );
  const trending = fetchPosts({ viewerId: me, kind: 'all', limit: 3 }).sort((a, b) => b.views - a.views);

  res.json({
    stats: {
      friends: friendCount,
      unreadMessages: Number(unread?.n ?? 0),
      coins: Number(get('SELECT coins FROM users WHERE id = ?', [me])?.coins ?? 0),
      posts: Number(get('SELECT COUNT(*) AS n FROM posts WHERE user_id = ?', [me])?.n ?? 0),
      liveNow: liveNow.length,
    },
    suggestions,
    upcomingEvents: upcoming.map((e) => ({
      id: Number(e.id),
      title: e.title,
      startsAt: e.starts_at,
      location: e.location,
      isOnline: Boolean(e.is_online),
      attendees: Number(e.attendees),
      rsvped: Boolean(e.rsvped),
      host: { username: e.username, displayName: e.display_name, avatarUrl: e.avatar_url },
    })),
    liveNow: liveNow.map((l) => ({
      id: Number(l.id),
      title: l.title,
      category: l.category,
      viewerCount: Number(l.viewer_count),
      thumbnailUrl: l.thumbnail_url,
      host: { username: l.username, displayName: l.display_name, avatarUrl: l.avatar_url },
    })),
    trending,
  });
});

router.get('/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ users: [], posts: [] });
  const users = all(
    `SELECT * FROM users WHERE lower(username) LIKE ? OR lower(display_name) LIKE ? LIMIT 6`,
    [`%${q.toLowerCase()}%`, `%${q.toLowerCase()}%`],
  ).map(publicUser);
  const posts = fetchPosts({ viewerId: req.userId, search: q, limit: 6 });
  res.json({ users, posts });
});

export default router;

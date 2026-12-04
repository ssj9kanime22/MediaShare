import crypto from 'node:crypto';
import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { botTick, demoBurst } from '../liveBots.js';
import {
  publicUser,
  notify,
  getOrCreateConversation,
  conversationView,
  messageView,
  messageReactions,
  clampInt,
  addCoins,
  creditCoins,
  spendCoins,
  canContact,
  giftCatalog,
  followState,
  followCounts,
  followList,
  friendIds,
  getUserById,
} from '../helpers.js';

const router = Router();

const MESSAGE_SELECT = `
  SELECT m.*, u.username, u.display_name, u.avatar_url
  FROM messages m JOIN users u ON u.id = m.sender_id
`;

function loadMessage(id) {
  return get(`${MESSAGE_SELECT} WHERE m.id = ?`, [id]);
}

function isMember(convId, userId) {
  return Boolean(
    get('SELECT 1 AS x FROM conversation_members WHERE conversation_id = ? AND user_id = ?', [convId, userId]),
  );
}

function otherMembers(convId, userId) {
  return all('SELECT user_id FROM conversation_members WHERE conversation_id = ? AND user_id != ?', [convId, userId]);
}

/* --------------------------------------------------------- conversations -- */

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
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (targetId === Number(req.userId)) return res.status(400).json({ error: 'Pick someone else to message.' });
  const gate = canContact(req.userId, targetId, 'message');
  if (!gate.allowed) return res.status(403).json({ error: gate.reason, privacy: true });
  const id = getOrCreateConversation(req.userId, targetId);
  res.status(201).json({ conversation: conversationView(id, req.userId) });
});

router.get('/conversations/:id/messages', requireAuth, (req, res) => {
  if (!isMember(req.params.id, req.userId)) return res.status(404).json({ error: 'Conversation not found' });
  const rows = all(`${MESSAGE_SELECT} WHERE m.conversation_id = ? ORDER BY m.created_at ASC, m.id ASC LIMIT 300`, [
    req.params.id,
  ]);
  res.json({
    conversation: conversationView(req.params.id, req.userId),
    messages: rows.map((row) => messageView(row, req.userId)),
  });
});

router.post('/conversations/:id/messages', requireAuth, (req, res) => {
  const convId = Number(req.params.id);
  if (!isMember(convId, req.userId)) return res.status(404).json({ error: 'Conversation not found' });
  const body = String(req.body?.body || '').trim().slice(0, 2000);
  const mediaUrl = req.body?.mediaUrl ? String(req.body.mediaUrl) : null;
  if (!body && !mediaUrl) return res.status(400).json({ error: 'Write a message first.' });

  // Privacy is enforced for every message attempt, whatever the UI shows.
  for (const other of otherMembers(convId, req.userId)) {
    const gate = canContact(req.userId, other.user_id, 'message');
    if (!gate.allowed) return res.status(403).json({ error: gate.reason, privacy: true });
  }

  const replyToId = req.body?.replyToId ? clampInt(req.body.replyToId, 1, Number.MAX_SAFE_INTEGER, 0) : null;
  const now = new Date().toISOString();
  const id = run(
    `INSERT INTO messages (conversation_id, sender_id, body, media_url, reply_to_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [convId, req.userId, body, mediaUrl, replyToId || null, now],
  );
  run('UPDATE conversations SET updated_at = ? WHERE id = ?', [now, convId]);
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', [now, convId, req.userId]);

  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  for (const other of otherMembers(convId, req.userId)) {
    notify(other.user_id, req.userId, 'message', `${me.display_name}: ${(body || 'Attachment').slice(0, 70)}`, '/inbox');
  }
  res.status(201).json({ message: messageView(loadMessage(id), req.userId) });
});

router.post('/conversations/:id/read', requireAuth, (req, res) => {
  run('UPDATE conversation_members SET last_read_at = ? WHERE conversation_id = ? AND user_id = ?', [
    new Date().toISOString(),
    req.params.id,
    req.userId,
  ]);
  res.json({ ok: true });
});

/* -------------------------------------------------------------- messages -- */

router.patch('/messages/:id', requireAuth, (req, res) => {
  const message = loadMessage(req.params.id);
  if (!message) return res.status(404).json({ error: 'Message not found' });
  if (!isMember(message.conversation_id, req.userId)) return res.status(404).json({ error: 'Message not found' });
  if (Number(message.sender_id) !== Number(req.userId)) {
    return res.status(403).json({ error: 'You can only edit your own messages.' });
  }
  if (message.deleted_at) return res.status(409).json({ error: 'Deleted messages cannot be edited.' });
  const body = String(req.body?.body || '').trim().slice(0, 2000);
  if (!body) return res.status(400).json({ error: 'Message cannot be empty.' });
  run('UPDATE messages SET body = ?, edited_at = ? WHERE id = ?', [body, new Date().toISOString(), message.id]);
  res.json({ message: messageView(loadMessage(message.id), req.userId) });
});

router.delete('/messages/:id', requireAuth, (req, res) => {
  const message = loadMessage(req.params.id);
  if (!message) return res.status(404).json({ error: 'Message not found' });
  if (!isMember(message.conversation_id, req.userId)) return res.status(404).json({ error: 'Message not found' });
  if (Number(message.sender_id) !== Number(req.userId)) {
    return res.status(403).json({ error: 'You can only delete your own messages.' });
  }
  run('UPDATE messages SET deleted_at = ?, deleted_by = ?, body = \'\', media_url = NULL WHERE id = ?', [
    new Date().toISOString(),
    req.userId,
    message.id,
  ]);
  res.json({ message: messageView(loadMessage(message.id), req.userId) });
});

router.post('/messages/:id/react', requireAuth, (req, res) => {
  const message = loadMessage(req.params.id);
  if (!message) return res.status(404).json({ error: 'Message not found' });
  if (!isMember(message.conversation_id, req.userId)) return res.status(404).json({ error: 'Message not found' });
  const emoji = String(req.body?.emoji || '').trim().slice(0, 8);
  if (!emoji) return res.status(400).json({ error: 'Pick a reaction.' });

  const existing = get('SELECT 1 AS ok FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', [
    message.id,
    req.userId,
    emoji,
  ]);
  if (existing) {
    run('DELETE FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', [
      message.id,
      req.userId,
      emoji,
    ]);
  } else {
    const distinct = all('SELECT DISTINCT emoji FROM message_reactions WHERE message_id = ?', [message.id]);
    const alreadyMine = get('SELECT 1 AS ok FROM message_reactions WHERE message_id = ? AND user_id = ? AND emoji = ?', [
      message.id,
      req.userId,
      emoji,
    ]);
    if (!alreadyMine && distinct.length >= 10 && !distinct.some((d) => d.emoji === emoji)) {
      return res.status(409).json({ error: 'This message already has 10 different reactions.' });
    }
    run('INSERT INTO message_reactions (message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?)', [
      message.id,
      req.userId,
      emoji,
      new Date().toISOString(),
    ]);
  }
  res.json({ message: messageView(loadMessage(message.id), req.userId) });
});

router.post('/messages/:id/report', requireAuth, (req, res) => {
  const message = loadMessage(req.params.id);
  if (!message) return res.status(404).json({ error: 'Message not found' });
  if (!isMember(message.conversation_id, req.userId)) return res.status(404).json({ error: 'Message not found' });
  const reason = String(req.body?.reason || '').trim().slice(0, 300) || 'Reported from Inbox';
  const duplicate = get(
    "SELECT 1 AS ok FROM message_reports WHERE message_id = ? AND reporter_id = ? AND status = 'open'",
    [message.id, req.userId],
  );
  if (duplicate) return res.json({ ok: true, alreadyReported: true });
  run('INSERT INTO message_reports (message_id, reporter_id, reason, status, created_at) VALUES (?, ?, ?, ?, ?)', [
    message.id,
    req.userId,
    reason,
    'open',
    new Date().toISOString(),
  ]);
  res.status(201).json({ ok: true });
});

/* ---------------------------------------------------------------- follows -- */

router.post('/follow/:userId', requireAuth, (req, res) => {
  const targetId = clampInt(req.params.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (targetId === Number(req.userId)) return res.status(400).json({ error: 'You cannot follow yourself.' });
  const existing = get('SELECT 1 AS ok FROM follows WHERE follower_id = ? AND following_id = ?', [
    req.userId,
    targetId,
  ]);
  if (!existing) {
    run('INSERT INTO follows (follower_id, following_id, created_at) VALUES (?, ?, ?)', [
      req.userId,
      targetId,
      new Date().toISOString(),
    ]);
    const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
    notify(targetId, req.userId, 'follow', `${me.display_name} started following you.`, `/u/${target.username}`);
    // Creator reward: 5 coins, once per unique follower, never for bots.
    if (!target.is_bot) {
      creditCoins({
        userId: targetId,
        amount: 5,
        kind: 'follow_reward',
        note: 'New follower',
        fromUserId: req.userId,
        ref: `follower:${req.userId}`,
      });
    }
  }
  res.json({ following: true, ...followCounts(targetId), followerCount: followCounts(targetId).followers });
});

router.delete('/follow/:userId', requireAuth, (req, res) => {
  const targetId = clampInt(req.params.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  run('DELETE FROM follows WHERE follower_id = ? AND following_id = ?', [req.userId, targetId]);
  const counts = followCounts(targetId);
  res.json({ following: false, ...counts, followerCount: counts.followers });
});

router.get('/users/:userId/followers', requireAuth, (req, res) => {
  const user = getUserById(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: publicUser(user), ...followCounts(user.id), people: followList(user.id, 'followers', req.userId) });
});

router.get('/users/:userId/following', requireAuth, (req, res) => {
  const user = getUserById(req.params.userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: publicUser(user), ...followCounts(user.id), people: followList(user.id, 'following', req.userId) });
});

/* ----------------------------------------------------------------- calls -- */

function sessionView(sessionId, viewerId) {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [sessionId]);
  if (!session) return null;
  const participants = all(
    `SELECT p.*, u.username, u.display_name, u.avatar_url, u.last_seen_at
     FROM call_participants p JOIN users u ON u.id = p.user_id WHERE p.call_id = ?`,
    [sessionId],
  ).map((p) => ({
    id: Number(p.user_id),
    username: p.username,
    displayName: p.display_name,
    avatarUrl: p.avatar_url,
    status: p.status,
    micOn: Boolean(p.mic_on),
    camOn: Boolean(p.cam_on),
    invitedBy: p.invited_by ? Number(p.invited_by) : null,
    isMe: Number(p.user_id) === Number(viewerId),
  }));
  return {
    id: Number(session.id),
    room: session.room,
    kind: session.kind,
    status: session.status,
    startedBy: Number(session.started_by),
    createdAt: session.created_at,
    acceptedAt: session.accepted_at,
    participants,
    me: participants.find((p) => p.isMe) || null,
    others: participants.filter((p) => !p.isMe),
  };
}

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

router.get('/calls/active', requireAuth, (req, res) => {
  const rows = all(
    `SELECT c.id FROM call_sessions c JOIN call_participants p ON p.call_id = c.id
     WHERE p.user_id = ? AND c.status IN ('ringing', 'active') AND p.status IN ('invited', 'joined')
     ORDER BY c.created_at DESC`,
    [req.userId],
  );
  const sessions = rows.map((r) => sessionView(r.id, req.userId)).filter(Boolean);
  res.json({
    incoming: sessions.filter((s) => s.status === 'ringing' && s.me?.status === 'invited' && s.startedBy !== Number(req.userId)),
    active: sessions.filter((s) => s.status === 'active'),
    outgoing: sessions.filter((s) => s.status === 'ringing' && s.startedBy === Number(req.userId)),
  });
});

router.post('/calls', requireAuth, (req, res) => {
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const kind = req.body?.kind === 'audio' ? 'audio' : 'video';
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (targetId === Number(req.userId)) return res.status(400).json({ error: 'You cannot call yourself.' });
  const gate = canContact(req.userId, targetId, 'call');
  if (!gate.allowed) return res.status(403).json({ error: gate.reason, privacy: true });

  const existing = get(
    `SELECT c.id FROM call_sessions c JOIN call_participants p ON p.call_id = c.id
     WHERE p.user_id = ? AND c.status IN ('ringing','active')`,
    [req.userId],
  );
  if (existing) return res.status(409).json({ error: 'You are already in a call.', callId: Number(existing.id) });

  const room = crypto.randomUUID();
  const now = new Date().toISOString();
  const id = run(
    `INSERT INTO call_sessions (room, kind, status, started_by, created_at) VALUES (?, ?, 'ringing', ?, ?)`,
    [room, kind, req.userId, now],
  );
  run(
    `INSERT INTO call_participants (call_id, user_id, status, invited_by, created_at) VALUES (?, ?, 'joined', ?, ?)`,
    [id, req.userId, req.userId, now],
  );
  run(
    `INSERT INTO call_participants (call_id, user_id, status, invited_by, created_at) VALUES (?, ?, 'invited', ?, ?)`,
    [id, targetId, req.userId, now],
  );
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  notify(targetId, req.userId, 'call', `${me.display_name} is calling you.`, '/calls');
  res.status(201).json({ call: sessionView(id, req.userId) });
});

router.post('/calls/:id/accept', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  const part = get('SELECT * FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part) return res.status(403).json({ error: 'You are not part of this call.' });
  run("UPDATE call_participants SET status = 'joined' WHERE call_id = ? AND user_id = ?", [session.id, req.userId]);
  run("UPDATE call_sessions SET status = 'active', accepted_at = COALESCE(accepted_at, ?) WHERE id = ?", [
    new Date().toISOString(),
    session.id,
  ]);
  res.json({ call: sessionView(session.id, req.userId) });
});

router.post('/calls/:id/decline', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  run("UPDATE call_participants SET status = 'declined' WHERE call_id = ? AND user_id = ?", [session.id, req.userId]);
  const joined = get(
    "SELECT COUNT(*) AS n FROM call_participants WHERE call_id = ? AND status = 'joined'",
    [session.id],
  );
  if (Number(joined?.n ?? 0) <= 1) {
    run("UPDATE call_sessions SET status = 'declined', ended_at = ? WHERE id = ?", [new Date().toISOString(), session.id]);
    const startedBy = Number(session.started_by);
    if (startedBy !== Number(req.userId)) {
      notify(startedBy, req.userId, 'call', 'Your call was declined.', '/calls');
    }
  }
  res.json({ ok: true });
});

router.post('/calls/:id/end', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  const part = get('SELECT * FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part) return res.status(403).json({ error: 'You are not part of this call.' });
  const endedAt = new Date().toISOString();
  const duration = Math.max(
    0,
    Math.round((new Date(endedAt).getTime() - new Date(session.accepted_at || session.created_at).getTime()) / 1000),
  );
  run("UPDATE call_sessions SET status = 'ended', ended_at = ? WHERE id = ?", [endedAt, session.id]);
  const participants = all('SELECT user_id FROM call_participants WHERE call_id = ? AND status = ?', [
    session.id,
    'joined',
  ]);
  const others = participants.filter((p) => Number(p.user_id) !== Number(req.userId));
  const primary = others[0]?.user_id ?? session.started_by;
  run('INSERT INTO calls (caller_id, callee_id, kind, status, duration, created_at, session_id) VALUES (?, ?, ?, ?, ?, ?, ?)', [
    session.started_by,
    primary,
    session.kind,
    'completed',
    duration,
    endedAt,
    session.id,
  ]);
  res.json({ ok: true, duration });
});

router.post('/calls/:id/signal', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  const part = get('SELECT * FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part) return res.status(403).json({ error: 'You are not part of this call.' });
  const kind = String(req.body?.kind || '').slice(0, 20);
  if (!['offer', 'answer', 'ice', 'media-state', 'invite-request'].includes(kind)) {
    return res.status(400).json({ error: 'Unknown signal.' });
  }
  const toUser = req.body?.to ? clampInt(req.body.to, 1, Number.MAX_SAFE_INTEGER, 0) : null;
  const payload = JSON.stringify(req.body?.payload ?? {});
  run('INSERT INTO call_signals (call_id, from_user, to_user, kind, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)', [
    session.id,
    req.userId,
    toUser,
    kind,
    payload.slice(0, 200000),
    new Date().toISOString(),
  ]);
  if (kind === 'media-state') {
    run('UPDATE call_participants SET mic_on = ?, cam_on = ? WHERE call_id = ? AND user_id = ?', [
      req.body?.payload?.micOn ? 1 : 0,
      req.body?.payload?.camOn ? 1 : 0,
      session.id,
      req.userId,
    ]);
  }
  res.status(201).json({ ok: true });
});

router.get('/calls/:id/signals', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  const part = get('SELECT * FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part) return res.status(403).json({ error: 'You are not part of this call.' });
  const after = clampInt(req.query.after, 0, Number.MAX_SAFE_INTEGER, 0);
  const rows = all(
    `SELECT * FROM call_signals WHERE call_id = ? AND id > ? AND from_user != ?
       AND (to_user IS NULL OR to_user = ?)
     ORDER BY id ASC LIMIT 100`,
    [session.id, after, req.userId, req.userId],
  );
  res.json({
    call: sessionView(session.id, req.userId),
    signals: rows.map((r) => ({
      id: Number(r.id),
      from: Number(r.from_user),
      kind: r.kind,
      payload: JSON.parse(r.payload || '{}'),
      createdAt: r.created_at,
    })),
    cursor: rows.length ? Number(rows[rows.length - 1].id) : after,
  });
});

router.post('/calls/:id/invite', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  if (session.status !== 'active') return res.status(409).json({ error: 'Start the call before inviting guests.' });
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const part = get('SELECT 1 AS x FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part) return res.status(403).json({ error: 'You are not part of this call.' });
  if (get('SELECT 1 AS x FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, targetId])) {
    return res.status(409).json({ error: 'They are already on this call.' });
  }
  // Existing participants must approve before the new person is added.
  run('INSERT INTO call_signals (call_id, from_user, to_user, kind, payload, created_at) VALUES (?, ?, NULL, ?, ?, ?)', [
    session.id,
    req.userId,
    'invite-request',
    JSON.stringify({ userId: targetId, username: target.username, displayName: target.display_name, requestedBy: req.userId }),
    new Date().toISOString(),
  ]);
  res.status(201).json({ ok: true, pending: true, awaitingApproval: true });
});

router.post('/calls/:id/invite-response', requireAuth, (req, res) => {
  const session = get('SELECT * FROM call_sessions WHERE id = ?', [req.params.id]);
  if (!session) return res.status(404).json({ error: 'Call not found' });
  const part = get('SELECT * FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, req.userId]);
  if (!part || part.status !== 'joined') return res.status(403).json({ error: 'Only call participants can approve guests.' });
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const approve = Boolean(req.body?.approve);
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (!approve) return res.json({ ok: true, approved: false });

  const existing = get('SELECT 1 AS x FROM call_participants WHERE call_id = ? AND user_id = ?', [session.id, targetId]);
  if (!existing) {
    run(
      `INSERT INTO call_participants (call_id, user_id, status, invited_by, created_at) VALUES (?, ?, 'invited', ?, ?)`,
      [session.id, targetId, req.userId, new Date().toISOString()],
    );
  }
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  notify(targetId, req.userId, 'call', `${me.display_name} added you to a group call.`, '/calls');
  res.json({ ok: true, approved: true });
});

/* ------------------------------------------------------------------ live -- */

function liveView(stream, viewerId) {
  return {
    id: Number(stream.id),
    title: stream.title,
    category: stream.category,
    status: stream.status,
    viewerCount: Number(stream.viewer_count),
    thumbnailUrl: stream.thumbnail_url,
    videoUrl: stream.video_url || null,
    micOn: Boolean(stream.mic_on),
    guestInvites: Boolean(stream.guest_invites),
    startedAt: stream.started_at,
    isHost: Number(stream.host_id) === Number(viewerId),
    host: {
      id: Number(stream.host_id),
      username: stream.username,
      displayName: stream.display_name,
      avatarUrl: stream.avatar_url,
      isBot: Boolean(stream.is_bot),
    },
  };
}

router.get('/live', requireAuth, (req, res) => {
  const rows = all(
    `SELECT l.*, u.username, u.display_name, u.avatar_url, u.is_bot,
       (SELECT COUNT(*) FROM live_gifts g WHERE g.stream_id = l.id) AS gift_count,
       (SELECT COALESCE(SUM(g.coins), 0) FROM live_gifts g WHERE g.stream_id = l.id) AS gift_coins
     FROM live_streams l JOIN users u ON u.id = l.host_id
     ORDER BY (l.status = 'live') DESC, l.viewer_count DESC, l.started_at DESC LIMIT 20`,
  );
  res.json({
    streams: rows.map((l) => ({
      ...liveView(l, req.userId),
      giftCount: Number(l.gift_count),
      giftCoins: Number(l.gift_coins),
    })),
    gifts: giftCatalog(),
  });
});

router.post('/live', requireAuth, (req, res) => {
  const title = String(req.body?.title || '').trim().slice(0, 120);
  const category = String(req.body?.category || 'General').slice(0, 40);
  if (!title) return res.status(400).json({ error: 'Give your stream a title.' });
  const existing = get("SELECT id FROM live_streams WHERE host_id = ? AND status = 'live'", [req.userId]);
  if (existing) return res.status(409).json({ error: 'You already have a live stream running.', streamId: Number(existing.id) });
  const id = run(
    `INSERT INTO live_streams (host_id, title, category, status, viewer_count, thumbnail_url, video_url, started_at, ended_at)
     VALUES (?, ?, ?, 'live', 1, ?, NULL, ?, NULL)`,
    [req.userId, title, category, `/api/art/live-${req.userId}-${Date.now()}?w=1200&h=700`, new Date().toISOString()],
  );
  const me = get('SELECT display_name FROM users WHERE id = ?', [req.userId]);
  for (const friendId of friendIds(req.userId)) {
    notify(friendId, req.userId, 'live', `${me.display_name} is live: ${title}`, '/live');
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

router.post('/live/:id/leave', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) {
    run('UPDATE live_streams SET viewer_count = MAX(1, viewer_count - 1) WHERE id = ?', [stream.id]);
  }
  res.json({ ok: true });
});

router.post('/live/:id/mic', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) return res.status(403).json({ error: 'Only the host controls the stream microphone.' });
  const on = req.body?.on ? 1 : 0;
  run('UPDATE live_streams SET mic_on = ? WHERE id = ?', [on, stream.id]);
  res.json({ ok: true, micOn: Boolean(on) });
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
    `SELECT l.*, u.username, u.display_name, u.avatar_url, u.is_bot
     FROM live_streams l JOIN users u ON u.id = l.host_id WHERE l.id = ?`,
    [req.params.id],
  );
  if (!stream) return res.status(404).json({ error: 'Stream not found' });

  // AI bot viewers join and chat only while the stream is actually being watched.
  botTick(stream.id);
  if (stream.demo_on) demoBurst(stream.id);

  const chat = all(
    `SELECT m.*, u.username, u.display_name, u.avatar_url, u.is_bot FROM live_messages m JOIN users u ON u.id = m.user_id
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
    stream: liveView(stream, req.userId),
    chat: chat.map((m) => ({
      id: Number(m.id),
      body: m.body,
      createdAt: m.created_at,
      isDemo: Boolean(m.is_demo),
      user: {
        id: Number(m.user_id),
        username: m.username,
        displayName: m.display_name,
        avatarUrl: m.avatar_url,
        isBot: Boolean(m.is_bot),
      },
    })),
    gifts: gifts.map((g) => ({
      id: Number(g.id),
      gift: g.gift,
      giftId: g.gift_id || null,
      coins: Number(g.coins),
      createdAt: g.created_at,
      isDemo: Boolean(g.is_demo),
      user: { username: g.username, displayName: g.display_name, avatarUrl: g.avatar_url },
    })),
    guests: guests.map((g) => ({
      id: Number(g.id),
      status: g.status,
      micOn: Boolean(g.mic_on),
      camOn: Boolean(g.cam_on),
      user: { id: Number(g.user_id), username: g.username, displayName: g.display_name, avatarUrl: g.avatar_url },
    })),
    giftCatalog: giftCatalog(),
    demoOn: Boolean(stream.demo_on),
    demoViewers: Number(stream.demo_viewers || 0),
    promoImpressions: Number(stream.promo_impressions || 0),
    promoNextAt: stream.promo_next_at || null,
    aiViewers: Number(
      get(
        `SELECT COUNT(DISTINCT m.user_id) AS n FROM live_messages m
         JOIN users u ON u.id = m.user_id
         WHERE m.stream_id = ? AND m.is_demo = 0 AND u.is_bot = 1`,
        [stream.id],
      )?.n || 0,
    ),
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
  const catalog = giftCatalog();
  const gift = catalog.find((g) => g.id === String(req.body?.gift || ''));
  if (!gift) return res.status(400).json({ error: 'Unknown gift.' });
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (stream.status !== 'live') return res.status(409).json({ error: 'This stream has ended.' });
  if (Number(stream.host_id) === Number(req.userId)) return res.status(400).json({ error: 'You cannot gift your own stream.' });

  const spend = spendCoins(req.userId, gift.coins, 'gift', `Live stream gift: ${gift.name}`, stream.host_id);
  if (!spend.ok) return res.status(402).json({ error: spend.error });

  const id = run(
    'INSERT INTO live_gifts (stream_id, user_id, gift, gift_id, coins, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [stream.id, req.userId, gift.name, gift.id, gift.coins, new Date().toISOString()],
  );
  const me = get('SELECT * FROM users WHERE id = ?', [req.userId]);
  notify(stream.host_id, req.userId, 'gift', `${me.display_name} sent you a ${gift.name} (${gift.coins} coins).`, '/trade');
  res.json({
    ok: true,
    balance: spend.balance,
    gift: { id: Number(id), gift: gift.name, giftId: gift.id, coins: gift.coins, icon: gift.icon, accent: gift.accent },
  });
});

router.post('/live/:id/invite', requireAuth, (req, res) => {
  const stream = get('SELECT * FROM live_streams WHERE id = ?', [req.params.id]);
  if (!stream) return res.status(404).json({ error: 'Stream not found' });
  if (Number(stream.host_id) !== Number(req.userId)) return res.status(403).json({ error: 'Only the host can invite guests.' });
  const targetId = clampInt(req.body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  const target = getUserById(targetId);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const existing = get('SELECT * FROM live_guests WHERE stream_id = ? AND user_id = ?', [stream.id, targetId]);
  if (existing) run("UPDATE live_guests SET status = 'invited' WHERE id = ?", [existing.id]);
  else
    run('INSERT INTO live_guests (stream_id, user_id, status, created_at) VALUES (?, ?, ?, ?)', [
      stream.id,
      targetId,
      'invited',
      new Date().toISOString(),
    ]);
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

/* ----------------------------------------------------------------- games -- */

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

export { messageReactions, followState };
export default router;

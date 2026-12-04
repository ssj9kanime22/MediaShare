import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { getUserById, isCeo, notify, clampInt } from '../helpers.js';
import { botTick, demoBurst, grantPromo, ensureBotUsers } from '../liveBots.js';

/**
 * Live extensions: demo/showcase mode, promotional discovery, TikTok-style guest
 * signaling and guest media state.
 *
 * Demo mode is deliberately isolated: its counters live in live_streams.demo_viewers,
 * its chat and gifts are flagged is_demo = 1, and every demo gift is written with
 * coins = 0 so a simulated audience can never change a real balance.
 */

const router = Router();

ensureBotUsers();

function loadStream(id) {
  return get('SELECT * FROM live_streams WHERE id = ?', [clampInt(id, 1, Number.MAX_SAFE_INTEGER, 1)]);
}

/* ------------------------------- demo mode -------------------------------- */

router.post('/live/:id/demo', requireAuth, (req, res) => {
  const user = getUserById(req.userId);
  if (!isCeo(user)) return res.status(403).json({ error: 'Demo mode is restricted to the platform owner.' });

  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });
  if (stream.host_id !== req.userId) return res.status(403).json({ error: 'Only the host can control demo mode.' });

  const on = Boolean(req.body?.on);
  if (on) {
    run('UPDATE live_streams SET demo_on = 1, demo_viewers = 1200000, last_bot_tick = ? WHERE id = ?', [
      new Date().toISOString(),
      stream.id,
    ]);
    demoBurst(stream.id);
  } else {
    run('UPDATE live_streams SET demo_on = 0, demo_viewers = 0 WHERE id = ?', [stream.id]);
  }

  res.json({ demoOn: on, demoViewers: on ? 1200000 : 0 });
});

/* ------------------------------ promo boost ------------------------------- */

router.post('/live/:id/promo', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });
  if (stream.host_id !== req.userId) return res.status(403).json({ error: 'Only the host can start a promotion.' });

  const result = grantPromo(stream.id);
  if (!result) return res.status(404).json({ error: 'Stream not found.' });
  if (!result.granted) {
    return res.status(429).json({
      error: 'A promotion is already running. The next campaign unlocks hourly.',
      retryAt: result.nextAt,
    });
  }
  res.json(result);
});

/* -------------------------------- guests ---------------------------------- */

function guestRow(streamId, userId) {
  return get('SELECT * FROM live_guests WHERE stream_id = ? AND user_id = ?', [streamId, userId]);
}

router.post('/live/:id/guest-media', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });
  const guest = guestRow(stream.id, req.userId);
  if (!guest || guest.status !== 'accepted') {
    return res.status(403).json({ error: 'You are not a guest on this stream.' });
  }
  const micOn = req.body?.micOn ? 1 : 0;
  const camOn = req.body?.camOn ? 1 : 0;
  run('UPDATE live_guests SET mic_on = ?, cam_on = ? WHERE id = ?', [micOn, camOn, guest.id]);
  res.json({ micOn: Boolean(micOn), camOn: Boolean(camOn) });
});

router.post('/live/:id/guest-signal', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });

  const guest = guestRow(stream.id, req.userId);
  const isHost = stream.host_id === req.userId;
  if (!isHost && (!guest || guest.status !== 'accepted')) {
    return res.status(403).json({ error: 'Join the stream as a guest before signalling.' });
  }

  const to = req.body?.to ? Number(req.body.to) : null;
  const kind = String(req.body?.kind || '');
  const allowed = ['offer', 'answer', 'ice', 'hello'];
  if (!allowed.includes(kind)) return res.status(400).json({ error: 'Unsupported signal type.' });

  let payload = req.body?.payload;
  if (typeof payload !== 'string') payload = JSON.stringify(payload || {});
  if (payload.length > 60000) return res.status(413).json({ error: 'Signal payload too large.' });

  run(
    'INSERT INTO live_signals (stream_id, from_user, to_user, kind, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [stream.id, req.userId, to, kind, payload, new Date().toISOString()],
  );

  // Signals are ephemeral: keep a short window so the table cannot grow forever.
  run('DELETE FROM live_signals WHERE stream_id = ? AND created_at < ?', [
    stream.id,
    new Date(Date.now() - 120000).toISOString(),
  ]);

  res.json({ ok: true });
});

router.get('/live/:id/guest-signals', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });

  const since = clampInt(req.query.since, 0, Number.MAX_SAFE_INTEGER, 0);
  const rows = all(
    `SELECT * FROM live_signals
     WHERE stream_id = ? AND id > ? AND from_user != ?
       AND (to_user IS NULL OR to_user = ?)
     ORDER BY id LIMIT 40`,
    [stream.id, since, req.userId, req.userId],
  );

  res.json({
    signals: rows.map((row) => ({
      id: row.id,
      from: row.from_user,
      to: row.to_user,
      kind: row.kind,
      payload: row.payload,
    })),
  });
});

router.post('/live/:id/guest-leave', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });

  const guest = guestRow(stream.id, req.userId);
  if (guest) {
    run("UPDATE live_guests SET status = 'left' WHERE id = ?", [guest.id]);
    notify(stream.host_id, req.userId, 'live', 'A guest left your live stream.', `/live/${stream.id}`);
  }
  res.json({ ok: true });
});

router.post('/live/:id/guest-kick', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });
  if (stream.host_id !== req.userId) return res.status(403).json({ error: 'Only the host can remove a guest.' });

  const targetId = Number(req.body?.userId);
  const guest = guestRow(stream.id, targetId);
  if (!guest) return res.status(404).json({ error: 'Guest not found.' });

  run("UPDATE live_guests SET status = 'removed' WHERE id = ?", [guest.id]);
  notify(targetId, req.userId, 'live', 'The host removed you from their live stream.', '/live');
  res.json({ ok: true });
});

/* ------------------------- read-time activity hooks ------------------------ */

router.get('/live/:id/activity', requireAuth, (req, res) => {
  const stream = loadStream(req.params.id);
  if (!stream) return res.status(404).json({ error: 'Stream not found.' });

  // Bots act only while someone is actually watching, so idle streams stay quiet.
  botTick(stream.id);
  if (stream.demo_on) demoBurst(stream.id);

  const fresh = get('SELECT demo_on, demo_viewers, promo_impressions, promo_next_at FROM live_streams WHERE id = ?', [
    stream.id,
  ]);
  res.json({
    demoOn: Boolean(fresh.demo_on),
    demoViewers: fresh.demo_viewers || 0,
    promoImpressions: fresh.promo_impressions || 0,
    promoNextAt: fresh.promo_next_at || null,
  });
});

export default router;

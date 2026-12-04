import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  publicUser,
  getUserById,
  getUserByUsername,
  creditCoins,
  banPayload,
  isCeo,
  clampInt,
} from '../helpers.js';

const router = Router();

const MAX_BAN_MS = 10 * 365 * 24 * 60 * 60 * 1000;

export function audit(adminId, targetId, action, reason = '', meta = '') {
  run(
    'INSERT INTO admin_audit (admin_id, target_id, action, reason, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [adminId, targetId ?? null, action, reason || '', meta || '', new Date().toISOString()],
  );
}

// Administrator check runs against the database row, never a client-supplied flag.
function requireCeo(req, res, next) {
  const me = getUserById(req.userId);
  if (!me || !isCeo(me)) return res.status(403).json({ error: 'Administrator access only.' });
  next();
}

export function parseDuration(input) {
  const raw = String(input || '').trim().toLowerCase();
  if (!raw) return null;
  const match = raw.match(/^(\d+(?:\.\d+)?)\s*(s|sec|secs|second|seconds|m|min|mins|minute|minutes|h|hr|hrs|hour|hours|d|day|days|w|week|weeks|mo|month|months|y|yr|year|years)?$/);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;
  const unit = match[2] || 's';
  const table = {
    s: 1000, sec: 1000, secs: 1000, second: 1000, seconds: 1000,
    m: 60000, min: 60000, mins: 60000, minute: 60000, minutes: 60000,
    h: 3600000, hr: 3600000, hrs: 3600000, hour: 3600000, hours: 3600000,
    d: 86400000, day: 86400000, days: 86400000,
    w: 604800000, week: 604800000, weeks: 604800000,
    mo: 2592000000, month: 2592000000, months: 2592000000,
    y: 31536000000, yr: 31536000000, year: 31536000000, years: 31536000000,
  };
  const ms = Math.round(value * (table[unit] || 1000));
  if (ms < 1000 || ms > MAX_BAN_MS) return null;
  return ms;
}

export function formatDuration(ms) {
  const units = [
    ['year', 31536000000],
    ['month', 2592000000],
    ['day', 86400000],
    ['hour', 3600000],
    ['minute', 60000],
    ['second', 1000],
  ];
  for (const [label, size] of units) {
    if (ms >= size) {
      const n = Math.round(ms / size);
      return `${n} ${label}${n === 1 ? '' : 's'}`;
    }
  }
  return '0 seconds';
}

function targetFrom(body) {
  const id = clampInt(body?.userId, 1, Number.MAX_SAFE_INTEGER, 0);
  if (id) return getUserById(id);
  const username = String(body?.username || '').trim().toLowerCase();
  return username ? getUserByUsername(username) : null;
}

// The administrator check runs against the database row, never a client-supplied flag.
// It is applied only to the paths this router actually serves, so an unrelated or
// unknown /api path falls through to the JSON 404 instead of an admin 403.
const ADMIN_PATHS = new Set(['/overview', '/users', '/ban', '/unban', '/coins', '/jumpscare', '/audit', '/console']);

router.use((req, res, next) => {
  if (!ADMIN_PATHS.has(req.path)) return next();
  return requireAuth(req, res, () => requireCeo(req, res, next));
});

router.get('/overview', (req, res) => {
  const counts = {
    users: Number(get('SELECT COUNT(*) AS n FROM users')?.n ?? 0),
    posts: Number(get('SELECT COUNT(*) AS n FROM posts')?.n ?? 0),
    live: Number(get("SELECT COUNT(*) AS n FROM live_streams WHERE status = 'live'")?.n ?? 0),
    banned: Number(get('SELECT COUNT(*) AS n FROM users WHERE banned_until IS NOT NULL')?.n ?? 0),
    messages: Number(get('SELECT COUNT(*) AS n FROM messages')?.n ?? 0),
    coins: Number(get('SELECT COALESCE(SUM(coins), 0) AS n FROM users')?.n ?? 0),
  };
  const reports = all(
    `SELECT r.*, u.username AS reporter FROM reports r LEFT JOIN users u ON u.id = r.reporter_id
     ORDER BY r.created_at DESC LIMIT 20`,
  );
  res.json({ counts, reports });
});

router.get('/users', (req, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  const rows = all(
    `SELECT * FROM users
     ${q ? 'WHERE lower(username) LIKE ? OR lower(display_name) LIKE ?' : ''}
     ORDER BY id ASC LIMIT 40`,
    q ? [`%${q}%`, `%${q}%`] : [],
  );
  res.json({
    users: rows.map((u) => ({
      ...publicUser(u),
      banned: banPayload(u),
      canCall: u.can_call,
      canMessage: u.can_message,
      isBot: Boolean(u.is_bot),
      lastSeenAt: u.last_seen_at,
    })),
  });
});

router.post('/ban', (req, res) => {
  const target = targetFrom(req.body);
  if (!target) return res.status(404).json({ error: 'User not found' });
  if (isCeo(target)) return res.status(400).json({ error: 'You cannot ban the owner account.' });
  const ms = parseDuration(req.body?.duration);
  if (!ms) return res.status(400).json({ error: 'Enter a valid duration such as 1 hour, 2 days or 1 year.' });
  const reason = String(req.body?.reason || '').trim().slice(0, 300) || 'No reason provided';
  const until = new Date(Date.now() + ms).toISOString();
  run('UPDATE users SET banned_until = ?, ban_reason = ?, banned_by = ? WHERE id = ?', [
    until,
    reason,
    req.userId,
    target.id,
  ]);
  audit(req.userId, target.id, 'ban', reason, formatDuration(ms));
  res.json({ ok: true, banned: banPayload(getUserById(target.id)), duration: formatDuration(ms) });
});

router.post('/unban', (req, res) => {
  const target = targetFrom(req.body);
  if (!target) return res.status(404).json({ error: 'User not found' });
  run('UPDATE users SET banned_until = NULL, ban_reason = ?, banned_by = NULL WHERE id = ?', ['', target.id]);
  audit(req.userId, target.id, 'unban', String(req.body?.reason || '').slice(0, 300));
  res.json({ ok: true });
});

router.post('/coins', (req, res) => {
  const target = targetFrom(req.body);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const amount = clampInt(req.body?.amount, 0, 100000000, -1);
  if (amount < 0) return res.status(400).json({ error: 'Enter a whole number of coins.' });
  const mode = req.body?.mode === 'set' ? 'set' : 'give';
  const current = Number(getUserById(target.id)?.coins ?? 0);

  if (mode === 'set') {
    const delta = amount - current;
    run('UPDATE users SET coins = ? WHERE id = ?', [amount, target.id]);
    run(
      `INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at)
       VALUES (NULL, ?, ?, 'admin_set', ?, ?)`,
      [target.id, delta, `Balance set to ${amount} by admin`, new Date().toISOString()],
    );
    audit(req.userId, target.id, 'set_coins', `Set balance to ${amount}`, `previous=${current}`);
  } else {
    creditCoins({
      userId: target.id,
      amount,
      kind: 'admin_grant',
      note: `Granted by administrator`,
    });
    audit(req.userId, target.id, 'give_coins', `Gave ${amount} coins`, `previous=${current}`);
  }
  const balance = Number(getUserById(target.id)?.coins ?? 0);
  res.json({ ok: true, balance });
});

router.post('/jumpscare', (req, res) => {
  const target = targetFrom(req.body);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const at = new Date().toISOString();
  run('UPDATE users SET jumpscare_at = ? WHERE id = ?', [at, target.id]);
  audit(req.userId, target.id, 'jumpscare', String(req.body?.reason || '').slice(0, 300));
  res.json({ ok: true, at });
});

router.get('/audit', (req, res) => {
  const rows = all(
    `SELECT a.*, admin.username AS admin_username, target.username AS target_username
     FROM admin_audit a
     LEFT JOIN users admin ON admin.id = a.admin_id
     LEFT JOIN users target ON target.id = a.target_id
     ORDER BY a.created_at DESC LIMIT 60`,
  );
  res.json({
    entries: rows.map((r) => ({
      id: Number(r.id),
      admin: r.admin_username || 'unknown',
      target: r.target_username || null,
      action: r.action,
      reason: r.reason,
      meta: r.meta,
      createdAt: r.created_at,
    })),
  });
});

router.post('/console', (req, res) => {
  const line = String(req.body?.command || '').trim();
  if (!line) return res.status(400).json({ error: 'Enter a command.' });
  const [cmd, ...args] = line.split(/\s+/);
  const command = cmd.toLowerCase();
  const out = [];
  const push = (text) => out.push(text);

  const findUser = (name) => (name ? getUserByUsername(String(name).replace(/^@/, '').toLowerCase()) : null);

  try {
    if (command === 'help') {
      push('Commands: help, whois <user>, stats, coins <user> <n>, setcoins <user> <n>, ban <user> <duration> <reason>, unban <user>, jumpscare <user>');
    } else if (command === 'whois') {
      const u = findUser(args[0]);
      if (!u) push(`No user named ${args[0] || '(none)'}`);
      else
        push(
          `${u.username} (${u.display_name}) · id=${u.id} · coins=${u.coins} · role=${u.role} · bot=${u.is_bot} · ban=${
            banPayload(u) ? banPayload(u).until : 'none'
          }`,
        );
    } else if (command === 'stats') {
      push(`users=${get('SELECT COUNT(*) AS n FROM users').n} posts=${get('SELECT COUNT(*) AS n FROM posts').n} live=${get("SELECT COUNT(*) AS n FROM live_streams WHERE status = 'live'").n}`);
    } else if (command === 'coins' || command === 'setcoins') {
      const u = findUser(args[0]);
      const amount = clampInt(args[1], 0, 100000000, -1);
      if (!u) push(`No user named ${args[0] || '(none)'}`);
      else if (amount < 0) push('Amount must be a positive whole number.');
      else if (command === 'coins') {
        creditCoins({ userId: u.id, amount, kind: 'admin_grant', note: 'Console grant' });
        push(`Gave ${amount} coins to ${u.username} (balance ${getUserById(u.id).coins}).`);
      } else {
        const current = Number(u.coins);
        run('UPDATE users SET coins = ? WHERE id = ?', [amount, u.id]);
        run(
          `INSERT INTO coin_transactions (from_user_id, to_user_id, amount, kind, note, created_at)
           VALUES (NULL, ?, ?, 'admin_set', 'Console set', ?)`,
          [u.id, amount - current, new Date().toISOString()],
        );
        push(`Set ${u.username} balance to ${amount} (was ${current}).`);
      }
      audit(req.userId, u?.id ?? null, command === 'coins' ? 'give_coins' : 'set_coins', 'Console command', line);
    } else if (command === 'ban') {
      const u = findUser(args[0]);
      const ms = parseDuration(args[1]);
      const reason = args.slice(2).join(' ') || 'Banned by console';
      if (!u) push(`No user named ${args[0] || '(none)'}`);
      else if (isCeo(u)) push('Refusing to ban the owner account.');
      else if (!ms) push('Usage: ban <user> <duration> <reason> — e.g. ban ava 1d spamming');
      else {
        run('UPDATE users SET banned_until = ?, ban_reason = ?, banned_by = ? WHERE id = ?', [
          new Date(Date.now() + ms).toISOString(),
          reason,
          req.userId,
          u.id,
        ]);
        audit(req.userId, u.id, 'ban', reason, formatDuration(ms));
        push(`Banned ${u.username} for ${formatDuration(ms)} — ${reason}`);
      }
    } else if (command === 'unban') {
      const u = findUser(args[0]);
      if (!u) push(`No user named ${args[0] || '(none)'}`);
      else {
        run('UPDATE users SET banned_until = NULL, ban_reason = ?, banned_by = NULL WHERE id = ?', ['', u.id]);
        audit(req.userId, u.id, 'unban', 'Console command');
        push(`Unbanned ${u.username}.`);
      }
    } else if (command === 'jumpscare') {
      const u = findUser(args[0]);
      if (!u) push(`No user named ${args[0] || '(none)'}`);
      else {
        run('UPDATE users SET jumpscare_at = ? WHERE id = ?', [new Date().toISOString(), u.id]);
        audit(req.userId, u.id, 'jumpscare', 'Console command');
        push(`Jumpscare queued for ${u.username}.`);
      }
    } else {
      push(`Unknown command "${command}". Type help.`);
    }
  } catch (error) {
    push(`Error: ${error.message}`);
  }
  res.json({ output: out });
});

export default router;

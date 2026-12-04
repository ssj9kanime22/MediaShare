import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import { attachUser } from './auth.js';
import { initDb, UPLOAD_DIR } from './db.js';
import accountsRouter from './routes/accounts.js';
import contentRouter from './routes/content.js';
import socialRouter from './routes/social.js';
import economyRouter from './routes/economy.js';
import mediaRouter from './routes/media.js';
import editorRouter from './routes/editor.js';
import rewardsRouter from './routes/rewards.js';
import adminRouter from './routes/admin.js';
import livePlusRouter from './routes/liveplus.js';
import { getUserById, banPayload } from './helpers.js';
import { ensureBotUsers } from './liveBots.js';
import { ensureBotContent } from './botContent.js';

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

await initDb();
// AI bot accounts are seeded once the schema exists, so they are real, identifiable users.
ensureBotUsers();
// Bot creators and their shipped videos are added only when missing, so existing data is kept.
ensureBotContent();

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));
app.use(attachUser);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'mediashare', time: new Date().toISOString() });
});

app.use('/api', accountsRouter);
app.use('/api', contentRouter);
app.use('/api', socialRouter);
app.use('/api', economyRouter);
app.use('/api', mediaRouter);
app.use('/api', editorRouter);
app.use('/api', rewardsRouter);
app.use('/api', adminRouter);
app.use('/api', livePlusRouter);

// Active bans are enforced for every API call except the ones needed to show the
// ban screen, sign out, or acknowledge a jumpscare.
const BAN_EXEMPT = new Set([
  '/api/auth/me',
  '/api/auth/logout',
  '/api/auth/login',
  '/api/auth/register',
  '/api/health',
  '/api/jumpscare/ack',
]);
app.use('/api', (req, res, next) => {
  if (!req.userId || BAN_EXEMPT.has(req.path)) return next();
  const ban = banPayload(getUserById(req.userId));
  if (!ban) return next();
  return res.status(403).json({ error: 'You are banned from MediaShare.', banned: ban });
});

app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    maxAge: '7d',
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }),
);

app.use('/api', (req, res) => {
  res.status(404).json({ error: `Unknown API route: ${req.method} ${req.originalUrl}` });
});

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { maxAge: '1h', index: false }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res.sendFile(path.join(DIST, 'index.html'));
  });
} else {
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    res
      .status(503)
      .type('text/plain')
      .send('MediaShare API is running. Build the client with "npm run build" or use "npm run dev".');
  });
}

app.use((err, req, res, next) => {
  console.error('[api] unhandled error:', err);
  if (res.headersSent) return next(err);
  res.status(500).json({ error: 'Something went wrong on our side.' });
});

const server = app.listen(PORT, HOST, () => {
  console.log(`[mediashare] listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

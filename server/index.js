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

const PORT = Number(process.env.PORT) || 4000;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = process.cwd();
const DIST = path.join(ROOT, 'dist');

await initDb();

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

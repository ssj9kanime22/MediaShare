import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { requireAuth } from '../auth.js';
import { UPLOAD_DIR } from '../db.js';

const router = Router();

const PALETTES = [
  ['#fb923c', '#f97316', '#ea580c'],
  ['#fdba74', '#fb923c', '#f97316'],
  ['#f97316', '#ea580c', '#c2410c'],
  ['#fbbf24', '#f97316', '#ea580c'],
  ['#fb7185', '#f97316', '#f59e0b'],
  ['#fcd34d', '#fb923c', '#ef4444'],
];

function hash(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function escapeXml(value) {
  return String(value).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c]));
}

router.get('/avatar/:seed', (req, res) => {
  const seed = String(req.params.seed || 'mediashare').slice(0, 40);
  const h = hash(seed);
  const palette = PALETTES[h % PALETTES.length];
  const initials = seed
    .replace(/[^a-zA-Z0-9 ._-]/g, '')
    .split(/[ ._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('') || 'MS';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette[0]}"/>
      <stop offset="55%" stop-color="${palette[1]}"/>
      <stop offset="100%" stop-color="${palette[2]}"/>
    </linearGradient>
  </defs>
  <rect width="200" height="200" fill="url(#g)"/>
  <circle cx="${60 + (h % 80)}" cy="${50 + (h % 60)}" r="90" fill="#ffffff" opacity="0.12"/>
  <text x="100" y="100" text-anchor="middle" dominant-baseline="central" font-family="Inter, Segoe UI, Helvetica, Arial, sans-serif" font-size="78" font-weight="700" fill="#ffffff" letter-spacing="2">${escapeXml(initials)}</text>
</svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.send(svg);
});

router.get('/art/:seed', (req, res) => {
  const seed = String(req.params.seed || 'art').slice(0, 60);
  const width = Math.min(Math.max(Number.parseInt(req.query.w, 10) || 900, 80), 2000);
  const height = Math.min(Math.max(Number.parseInt(req.query.h, 10) || 900, 80), 2000);
  const h = hash(seed);
  const palette = PALETTES[h % PALETTES.length];
  const blobs = Array.from({ length: 4 }, (_, i) => {
    const cx = ((h >> (i * 3)) % 100) / 100 * width;
    const cy = ((h >> (i * 5 + 2)) % 100) / 100 * height;
    const r = (0.18 + (((h >> (i * 2)) % 30) / 100)) * Math.max(width, height);
    const color = palette[(i + 1) % palette.length];
    return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${r.toFixed(0)}" fill="${color}" opacity="0.55"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${palette[0]}"/>
      <stop offset="60%" stop-color="${palette[1]}"/>
      <stop offset="100%" stop-color="${palette[2]}"/>
    </linearGradient>
    <filter id="blur"><feGaussianBlur stdDeviation="${Math.round(Math.max(width, height) / 12)}"/></filter>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <g filter="url(#blur)">${blobs}</g>
  <rect width="${width}" height="${height}" fill="url(#bg)" opacity="0.18"/>
</svg>`;
  res.setHeader('Content-Type', 'image/svg+xml');
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.send(svg);
});

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MIME_EXT = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
};

router.post('/upload', requireAuth, (req, res) => {
  const dataUrl = String(req.body?.dataUrl || '');
  const match = /^data:([a-z0-9.+/-]+);base64,([a-z0-9+/=\s]+)$/i.exec(dataUrl);
  if (!match) return res.status(400).json({ error: 'Upload a PNG, JPG, WEBP, GIF, MP4, WEBM or MOV file.' });
  const mime = match[1].toLowerCase();
  const ext = MIME_EXT[mime];
  if (!ext) return res.status(415).json({ error: 'That file type is not supported.' });
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > MAX_UPLOAD_BYTES) return res.status(413).json({ error: 'Files must be 8 MB or smaller.' });
  if (buffer.length < 32) return res.status(400).json({ error: 'That file looks empty.' });

  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext}`;
  fs.writeFileSync(path.join(UPLOAD_DIR, filename), buffer);
  res.status(201).json({
    url: `/uploads/${filename}`,
    mediaType: mime.startsWith('video/') ? 'video' : 'image',
    bytes: buffer.length,
  });
});

export default router;

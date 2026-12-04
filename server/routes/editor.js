import { Router } from 'express';
import { all, get, run } from '../db.js';
import { requireAuth } from '../auth.js';
import { getPost, clampInt } from '../helpers.js';

const router = Router();

function projectView(row) {
  let data = {};
  try {
    data = JSON.parse(row.data || '{}');
  } catch {
    data = {};
  }
  return {
    id: Number(row.id),
    name: row.name,
    data,
    postId: row.post_id ? Number(row.post_id) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

router.get('/editor/projects', requireAuth, (req, res) => {
  const rows = all('SELECT * FROM editor_projects WHERE user_id = ? ORDER BY updated_at DESC LIMIT 40', [req.userId]);
  res.json({ projects: rows.map(projectView) });
});

router.post('/editor/projects', requireAuth, (req, res) => {
  const name = String(req.body?.name || 'Untitled project').trim().slice(0, 80) || 'Untitled project';
  const data = JSON.stringify(req.body?.data ?? {}).slice(0, 400000);
  const now = new Date().toISOString();
  const id = run(
    'INSERT INTO editor_projects (user_id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
    [req.userId, name, data, now, now],
  );
  res.status(201).json({ project: projectView(get('SELECT * FROM editor_projects WHERE id = ?', [id])) });
});

router.patch('/editor/projects/:id', requireAuth, (req, res) => {
  const row = get('SELECT * FROM editor_projects WHERE id = ?', [req.params.id]);
  if (!row || Number(row.user_id) !== Number(req.userId)) {
    return res.status(404).json({ error: 'Project not found.' });
  }
  const name = req.body?.name !== undefined ? String(req.body.name).trim().slice(0, 80) : row.name;
  const data = req.body?.data !== undefined ? JSON.stringify(req.body.data).slice(0, 400000) : row.data;
  run('UPDATE editor_projects SET name = ?, data = ?, updated_at = ? WHERE id = ?', [
    name || row.name,
    data,
    new Date().toISOString(),
    row.id,
  ]);
  res.json({ project: projectView(get('SELECT * FROM editor_projects WHERE id = ?', [row.id])) });
});

router.delete('/editor/projects/:id', requireAuth, (req, res) => {
  run('DELETE FROM editor_projects WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
  res.json({ ok: true });
});

// Publishing an export creates a real video post owned by the editor.
router.post('/editor/publish', requireAuth, (req, res) => {
  const mediaUrl = String(req.body?.mediaUrl || '').trim();
  if (!mediaUrl.startsWith('/uploads/')) {
    return res.status(400).json({ error: 'Export the project first, then publish it.' });
  }
  const caption = String(req.body?.caption || '').slice(0, 2000);
  const duration = clampInt(req.body?.duration, 0, 86400, 0);
  const now = new Date().toISOString();
  const postId = run(
    `INSERT INTO posts (user_id, kind, content, media_url, media_type, thumbnail_url, duration, views, created_at)
     VALUES (?, 'video', ?, ?, 'video', ?, ?, 0, ?)`,
    [req.userId, caption, mediaUrl, mediaUrl, duration, now],
  );
  run('INSERT INTO history_items (user_id, post_id, kind, created_at) VALUES (?, ?, ?, ?)', [
    req.userId,
    postId,
    'post',
    now,
  ]);
  const projectId = clampInt(req.body?.projectId, 1, Number.MAX_SAFE_INTEGER, 0);
  if (projectId) {
    run('UPDATE editor_projects SET post_id = ?, updated_at = ? WHERE id = ? AND user_id = ?', [
      postId,
      now,
      projectId,
      req.userId,
    ]);
  }
  res.status(201).json({ post: getPost(postId, req.userId) });
});

export default router;

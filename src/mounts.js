import fs from 'node:fs';
import path from 'node:path';
import { db } from './db.js';
import { FILES_DIR } from './config.js';
import { requireAuth, requireWrite } from './auth.js';
import { safePath } from './files.js';
import { rel } from './library.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS folder_shares (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    path TEXT NOT NULL,
    user_id INTEGER NOT NULL,
    can_edit INTEGER NOT NULL,
    UNIQUE (path, user_id)
  )
`);

// A shared folder appears as "Name (from owner) ~12"
export const MOUNT = /^.+ \(from .+\) ~(\d+)$/;
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

export function mount(root, segment) {
  const match = MOUNT.exec(segment || '');
  if (!match) return null;
  const folder = path.resolve(root) === path.resolve(FILES_DIR) ? '' : path.basename(root);
  const row = db.prepare(`
    SELECT f.path FROM folder_shares f JOIN users u ON u.id = f.user_id
    WHERE f.id = ? AND u.folder = ?
  `).get(Number(match[1]), folder);
  if (!row) throw fail(404, 'This folder is no longer shared with you');
  return { base: path.resolve(FILES_DIR, row.path) };
}

export function incoming(userId) {
  return db.prepare(`
    SELECT f.id, f.path, u.username FROM folder_shares f
    JOIN users u ON u.id = f.owner_id WHERE f.user_id = ?
  `).all(userId)
    .filter((s) => fs.existsSync(path.resolve(FILES_DIR, s.path)))
    .map((s) => ({
      name: `${path.basename(s.path)} (from ${s.username.replace(/[\\/#?%]/g, '-')}) ~${s.id}`,
      folder: true, size: 0, modified: 0, mounted: true,
    }));
}

export function checkEdit(req) {
  const data = { ...req.query, ...req.body };
  const paths = data.copy ? [data.to] : [data.path, data.from, data.to];
  for (const p of paths) {
    const match = MOUNT.exec(String(p ?? '').split(/[\\/]+/).filter((x) => x && x !== '.')[0] || '');
    if (!match) continue;
    const row = db.prepare('SELECT can_edit FROM folder_shares WHERE id = ? AND user_id = ?')
      .get(Number(match[1]), req.user.id);
    if (!row?.can_edit) throw fail(403, 'You can only view this folder');
  }
}

async function ownFolder(req, value) {
  const first = String(value || '').split(/[\\/]+/).filter((x) => x && x !== '.')[0] || '';
  if (MOUNT.test(first) || first.toLowerCase() === 'everyone') {
    throw fail(400, 'Only your own folders can be shared');
  }
  const full = safePath(req.user.root, value);
  if (!path.relative(req.user.root, full) || !fs.statSync(full).isDirectory()) {
    throw fail(400, 'Choose a folder');
  }
  return rel(full);
}

export function mountRoutes(app) {
  app.get('/api/folder-access', { preHandler: requireAuth }, async (req) => {
    const key = await ownFolder(req, req.query.path);
    const people = db.prepare(`
      SELECT u.id, u.username, f.can_edit FROM users u
      LEFT JOIN folder_shares f ON f.user_id = u.id AND f.path = ?
      WHERE u.id != ? ORDER BY u.username
    `).all(key, req.user.id);
    return { people };
  });

  app.post('/api/folder-access', { preHandler: requireWrite }, async (req) => {
    const key = await ownFolder(req, req.body.path);
    const { userId, access } = req.body;
    const user = db.prepare('SELECT id FROM users WHERE id = ? AND id != ?')
      .get(Number(userId), req.user.id);
    if (!user) throw fail(404, 'User not found');
    if (access === 'none') {
      db.prepare('DELETE FROM folder_shares WHERE path = ? AND user_id = ?').run(key, user.id);
    } else {
      db.prepare(`
        INSERT INTO folder_shares (owner_id, path, user_id, can_edit) VALUES (?, ?, ?, ?)
        ON CONFLICT (path, user_id) DO UPDATE SET can_edit = excluded.can_edit
      `).run(req.user.id, key, user.id, access === 'edit' ? 1 : 0);
    }
    return { ok: true };
  });
}
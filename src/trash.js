import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { db } from './db.js';
import { DATA_DIR, FILES_DIR, SHARED_DIR } from './config.js';
import { requireAuth, requireWrite, requireDelete } from './auth.js';
import { freeName } from './files.js';
import { rel } from './library.js';

const TRASH = path.join(path.dirname(DATA_DIR), '.homecloud-trash');
const MONTH = 30 * 24 * 60 * 60 * 1000;
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

fs.mkdirSync(TRASH, { recursive: true });
db.exec(`
  CREATE TABLE IF NOT EXISTS trash (
    id TEXT PRIMARY KEY,
    deleter TEXT NOT NULL,
    origin TEXT NOT NULL,
    deleted INTEGER NOT NULL
  )
`);

const within = (root, full) => {
  const r = path.relative(root, full);
  return !r.startsWith('..') && !path.isAbsolute(r);
};
const who = (user) => user.folder || 'admin';
const stored = (row) => path.join(TRASH, row.id, path.basename(row.origin));

function visible(user) {
  return db.prepare('SELECT * FROM trash ORDER BY deleted DESC').all().filter((row) => {
    const origin = path.resolve(FILES_DIR, row.origin);
    return row.deleter === who(user) || within(user.root, origin)
      || (user.role === 'admin' && within(SHARED_DIR, origin));
  });
}

async function erase(row) {
  await fsp.rm(path.join(TRASH, row.id), { recursive: true, force: true });
  db.prepare('DELETE FROM trash WHERE id = ?').run(row.id);
}

async function purge() {
  const rows = db.prepare('SELECT * FROM trash WHERE deleted < ?').all(Date.now() - MONTH);
  for (const row of rows) await erase(row);
}

export async function moveToTrash(user, full) {
  const row = { id: crypto.randomUUID(), origin: rel(full) };
  await fsp.mkdir(path.join(TRASH, row.id));
  await fsp.rename(full, stored(row));
  db.prepare('INSERT INTO trash VALUES (?, ?, ?, ?)').run(row.id, who(user), row.origin, Date.now());
}

export function trashRoutes(app) {
  const run = () => purge().catch(console.error);
  run();
  setInterval(run, 60 * 60 * 1000);

  app.get('/api/trash', { preHandler: requireAuth }, async (req) => ({
    items: visible(req.user).map((row) => ({
      id: row.id, name: path.basename(row.origin), deleted: row.deleted,
    })),
  }));

  app.post('/api/trash/restore', { preHandler: requireWrite }, async (req) => {
    const row = visible(req.user).find((r) => r.id === req.body.id);
    if (!row) throw fail(404, 'File not found');
    const origin = path.resolve(FILES_DIR, row.origin);
    const dir = path.dirname(origin);
    await fsp.mkdir(dir, { recursive: true });
    await fsp.rename(stored(row), freeName(dir, path.basename(origin)));
    await erase(row);
    return { ok: true };
  });

  app.post('/api/trash/delete', { preHandler: requireDelete }, async (req) => {
    const rows = visible(req.user).filter((r) => req.body.all || r.id === req.body.id);
    for (const row of rows) await erase(row);
    return { ok: true };
  });
}
import path from 'node:path';
import { db } from './db.js';
import { FILES_DIR } from './config.js';

export const rel = (full) => path.relative(FILES_DIR, full).split(path.sep).join('/');

const TABLES = ['favorites', 'album_items', 'shares', 'folder_shares'];

function matching(table, base) {
  return db.prepare(`SELECT DISTINCT path FROM ${table}`).all()
    .map((r) => r.path)
    .filter((p) => p === base || p.startsWith(base + '/'));
}

export function movePaths(from, to) {
  const oldBase = rel(from);
  const newBase = rel(to);
  for (const table of TABLES) {
    const update = db.prepare(`UPDATE OR REPLACE ${table} SET path = ? WHERE path = ?`);
    for (const p of matching(table, oldBase)) update.run(newBase + p.slice(oldBase.length), p);
  }
}

export function forgetPaths(full) {
  const base = rel(full);
  for (const table of TABLES) {
    const remove = db.prepare(`DELETE FROM ${table} WHERE path = ?`);
    for (const p of matching(table, base)) remove.run(p);
  }
}
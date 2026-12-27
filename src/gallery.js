import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { db } from './db.js';
import { DATA_DIR } from './config.js';
import { requireAuth, requireWrite } from './auth.js';
import { safePath } from './files.js';
import { rel } from './library.js';

const TYPES = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png',
  '.gif': 'image/gif', '.webp': 'image/webp',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm',
};
const THUMBS = path.join(DATA_DIR, 'thumbs');
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });
const typeOf = (file) => TYPES[path.extname(file).toLowerCase()];

fs.mkdirSync(THUMBS, { recursive: true });
sharp.cache(false);

async function media(req, relPath) {
  const full = safePath(req.user.root, relPath);
  const type = typeOf(full);
  if (!type) throw fail(400, 'Lloj i pambështetur');
  const stat = await fsp.stat(full).catch(() => null);
  if (!stat?.isFile()) throw fail(404, 'Skedari nuk u gjet');
  return { full, type, stat };
}

function ownAlbum(req, id) {
  const album = db.prepare('SELECT id FROM albums WHERE id = ? AND user_id = ?')
    .get(Number(id), req.user.id);
  if (!album) throw fail(404, 'Albumi nuk u gjet');
  return album.id;
}

export function galleryRoutes(app) {
  const read = { preHandler: requireAuth };
  const write = { preHandler: requireWrite };

  app.get('/api/media', read, async (req) => {
    const { root, id } = req.user;
    const favorites = new Set(db.prepare('SELECT path FROM favorites').all().map((r) => r.path));
    const albums = db.prepare('SELECT id, name FROM albums WHERE user_id = ? ORDER BY name').all(id);
    const links = db.prepare(`
      SELECT i.album_id, i.path FROM album_items i
      JOIN albums a ON a.id = i.album_id WHERE a.user_id = ?
    `).all(id);
    const entries = await fsp.readdir(root, { recursive: true, withFileTypes: true });
    const items = [];
    for (const e of entries) {
      if (!e.isFile() || !typeOf(e.name)) continue;
      const full = path.join(e.parentPath, e.name);
      const key = rel(full);
      const stat = await fsp.stat(full);
      items.push({
        path: path.relative(root, full).split(path.sep).join('/'),
        name: e.name,
        video: typeOf(e.name).startsWith('video'),
        modified: stat.mtimeMs,
        favorite: favorites.has(key),
        albums: links.filter((l) => l.path === key).map((l) => l.album_id),
      });
    }
    items.sort((a, b) => b.modified - a.modified);
    return { items, albums };
  });

  app.get('/api/thumb', read, async (req, reply) => {
    const { full, stat } = await media(req, req.query.path);
    const key = crypto.createHash('sha256').update(`${full}|${stat.mtimeMs}|${stat.size}`).digest('hex');
    const thumb = path.join(THUMBS, `${key}.webp`);
    if (!fs.existsSync(thumb)) {
      const temp = `${thumb}.${crypto.randomUUID()}`;
      await sharp(full).rotate().resize(320, 320, { fit: 'cover' }).webp().toFile(temp);
      await fsp.rename(temp, thumb);
    }
    reply.header('Content-Type', 'image/webp');
    return reply.send(fs.createReadStream(thumb));
  });

  app.get('/api/media/file', read, async (req, reply) => {
    const { full, type, stat } = await media(req, req.query.path);
    reply.header('Content-Type', type);
    reply.header('Accept-Ranges', 'bytes');
    reply.header('X-Content-Type-Options', 'nosniff');

    const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    if (!match || (!match[1] && !match[2])) {
      reply.header('Content-Length', stat.size);
      return reply.send(fs.createReadStream(full));
    }
    let start = Number(match[1]);
    let end = match[2] ? Number(match[2]) : stat.size - 1;
    if (!match[1]) {
      start = Math.max(stat.size - Number(match[2]), 0);
      end = stat.size - 1;
    }
    end = Math.min(end, stat.size - 1);
    if (start > end) {
      reply.header('Content-Range', `bytes */${stat.size}`);
      return reply.code(416).send();
    }
    reply.code(206);
    reply.header('Content-Range', `bytes ${start}-${end}/${stat.size}`);
    reply.header('Content-Length', end - start + 1);
    return reply.send(fs.createReadStream(full, { start, end }));
  });

  app.post('/api/favorite', write, async (req) => {
    const key = rel((await media(req, req.body.path)).full);
    db.prepare(req.body.value
      ? 'INSERT OR IGNORE INTO favorites VALUES (?)'
      : 'DELETE FROM favorites WHERE path = ?').run(key);
    return { ok: true };
  });

  app.post('/api/albums', write, async (req) => {
    const name = String(req.body.name || '').trim();
    if (!name || name.length > 100) throw fail(400, 'Emër i pavlefshëm');
    db.prepare('INSERT INTO albums (name, user_id) VALUES (?, ?)').run(name, req.user.id);
    return { ok: true };
  });

  app.post('/api/albums/delete', write, async (req) => {
    const id = ownAlbum(req, req.body.id);
    db.prepare('DELETE FROM album_items WHERE album_id = ?').run(id);
    db.prepare('DELETE FROM albums WHERE id = ?').run(id);
    return { ok: true };
  });

  app.post('/api/album-item', write, async (req) => {
    const key = rel((await media(req, req.body.path)).full);
    const id = ownAlbum(req, req.body.album);
    db.prepare(req.body.value
      ? 'INSERT OR IGNORE INTO album_items VALUES (?, ?)'
      : 'DELETE FROM album_items WHERE album_id = ? AND path = ?').run(id, key);
    return { ok: true };
  });
}
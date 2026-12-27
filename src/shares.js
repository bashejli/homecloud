import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import archiver from 'archiver';
import { db } from './db.js';
import { DATA_DIR, FILES_DIR, SHARED_DIR } from './config.js';
import { requireAuth, requireWrite } from './auth.js';
import { safePath } from './files.js';
import { rel } from './library.js';
import { MOUNT } from './mounts.js';

db.exec(`
  CREATE TABLE IF NOT EXISTS shares (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    path TEXT NOT NULL,
    password TEXT,
    expires INTEGER
  )
`);

const scrypt = promisify(crypto.scrypt);
const DAY = 24 * 60 * 60 * 1000;
const seen = new Map();
const attempts = new Map();
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });
const escape = (text) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const attachment = (name) => `attachment; filename*=UTF-8''${encodeURIComponent(name)}`;

async function hash(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

function sendZip(reply, filename, items) {
  const archive = archiver('zip', { zlib: { level: 0 } });
  archive.on('error', (e) => { console.error(e); archive.destroy(); });
  for (const { full, stat } of items) {
    const name = path.basename(full);
    if (stat.isDirectory()) {
      archive.glob('**/*', { cwd: full, dot: true, ignore: ['**/*.hcpart'] }, { prefix: name });
    } else {
      archive.file(full, { name });
    }
  }
  archive.finalize();
  reply.header('Content-Type', 'application/zip');
  reply.header('Content-Disposition', attachment(filename));
  return reply.send(archive);
}

async function findShare(token) {
  const share = db.prepare(`
    SELECT s.*, u.folder FROM shares s JOIN users u ON u.id = s.user_id
    WHERE s.id = ? AND (s.expires IS NULL OR s.expires > ?)
  `).get(token, Date.now());
  if (!share) return null;
  const root = share.folder ? path.join(DATA_DIR, 'users', share.folder) : FILES_DIR;
  const full = path.resolve(FILES_DIR, share.path);
  const inside = path.relative(root, full);
  const within = (r) => r && !r.startsWith('..') && !path.isAbsolute(r);
  if (!within(inside) && !within(path.relative(SHARED_DIR, full))) return null;
  const stat = await fsp.stat(full).catch(() => null);
  return stat?.isFile() || stat?.isDirectory() ? { ...share, full, stat } : null;
}

function page(reply, code, body) {
  reply.code(code).type('text/html; charset=utf-8').header('Cache-Control', 'no-store');
  return reply.send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>HomeCloud</title><link rel="stylesheet" href="/style.css"></head>
    <body><main><h1><img src="/logo.svg" alt="" width="36" height="36"> HomeCloud</h1>
    ${body}</main></body></html>`);
}

const gone = (reply) => page(reply, 404, '<p>This link does not exist or has expired.</p>');

function form(reply, share, code = 200, error = '') {
  const folder = share.stat.isDirectory();
  const detail = folder ? 'folder' : `${(share.stat.size / 1048576).toFixed(2)} MB`;
  const input = share.password
    ? '<input type="password" name="password" placeholder="Password" required> ' : '';
  return page(reply, code, `<p>${escape(path.basename(share.full))} (${detail})</p>
    <p id="message">${error}</p>
    <form method="post">${input}<button>⬇ Download${folder ? ' folder (.zip)' : ''}</button></form>`);
}

async function diskUsage(dir) {
  let total = 0;
  for (const e of await fsp.readdir(dir, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const stat = await fsp.stat(path.join(e.parentPath, e.name)).catch(() => null);
    total += stat?.size || 0;
  }
  return total;
}

export function shareRoutes(app) {
  app.addHook('onResponse', async (req) => {
    if (req.user) seen.set(req.user.username, Date.now());
  });

  app.post('/api/shares', { preHandler: requireWrite }, async (req) => {
    const full = safePath(req.user.root, req.body.path);
    if (MOUNT.test(String(req.body.path).split('/')[0])) throw fail(400, 'Only the owner can share this');
    if (!path.relative(req.user.root, full) || full === path.resolve(SHARED_DIR)) throw fail(400, 'Action not allowed');
    await fsp.stat(full);
    const days = Number(req.body.days) || 0;
    if (days < 0 || days > 365) throw fail(400, 'Expiry: 0 to 365 days');
    const password = String(req.body.password || '');
    const id = crypto.randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO shares VALUES (?, ?, ?, ?, ?)').run(
      id, req.user.id, rel(full),
      password ? await hash(password) : null,
      days ? Date.now() + days * DAY : null,
    );
    return { url: `/s/${id}` };
  });

  app.get('/api/panel', { preHandler: requireAuth }, async (req) => {
    const shares = db.prepare('SELECT * FROM shares WHERE user_id = ?').all(req.user.id)
      .map((s) => ({
        id: s.id,
        name: path.basename(s.path),
        locked: !!s.password,
        expires: s.expires,
      }));
    if (req.user.role !== 'admin') return { shares, server: null };
    const disk = await fsp.statfs(DATA_DIR);
    const active = [...seen].filter(([, t]) => Date.now() - t < 5 * 60 * 1000).map(([n]) => n);
    return {
      shares,
      server: {
        used: await diskUsage(DATA_DIR),
        free: disk.bavail * disk.bsize,
        total: disk.blocks * disk.bsize,
        users: db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
        active,
        uptime: process.uptime(),
      },
    };
  });

  app.post('/api/shares/delete', { preHandler: requireAuth }, async (req) => {
    db.prepare('DELETE FROM shares WHERE id = ? AND user_id = ?')
      .run(String(req.body.id), req.user.id);
    return { ok: true };
  });

  app.register(async (scope) => {
    scope.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' },
      (req, body, done) => done(null, Object.fromEntries(new URLSearchParams(body))));

    scope.post('/api/zip', { preHandler: requireAuth }, async (req, reply) => {
      let paths;
      try { paths = JSON.parse(req.body.paths); } catch { paths = null; }
      if (!Array.isArray(paths) || !paths.length) throw fail(400, 'Nothing selected');
      const items = [];
      for (const p of paths) {
        const full = safePath(req.user.root, String(p));
        if (!path.relative(req.user.root, full)) throw fail(400, 'Action not allowed');
        items.push({ full, stat: await fsp.stat(full) });
      }
      return sendZip(reply, 'HomeCloud.zip', items);
    });

    scope.get('/s/:token', async (req, reply) => {
      const share = await findShare(req.params.token);
      return share ? form(reply, share) : gone(reply);
    });

    scope.post('/s/:token', async (req, reply) => {
      const share = await findShare(req.params.token);
      if (!share) return gone(reply);
      if (share.password) {
        const key = `${req.ip}:${share.id}`;
        const a = attempts.get(key);
        const active = a && Date.now() < a.until;
        if (active && a.count >= 5) return form(reply, share, 429, 'Try again in 5 minutes');
        const given = String(req.body?.password || '');
        if (await hash(given, share.password.split(':')[0]) !== share.password) {
          attempts.set(key, { count: active ? a.count + 1 : 1, until: Date.now() + 5 * 60 * 1000 });
          return form(reply, share, 401, 'Wrong password');
        }
        attempts.delete(key);
      }
      const name = path.basename(share.full);
      if (share.stat.isDirectory()) return sendZip(reply, `${name}.zip`, [share]);
      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Length', share.stat.size);
      reply.header('Content-Disposition', attachment(name));
      return reply.send(fs.createReadStream(share.full));
    });
  });
}
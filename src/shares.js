import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { DATA_DIR, FILES_DIR } from './config.js';
import { requireAuth, requireWrite } from './auth.js';
import { safePath } from './files.js';
import { rel } from './library.js';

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

async function hash(password, salt = crypto.randomBytes(16).toString('hex')) {
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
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
  if (inside.startsWith('..') || path.isAbsolute(inside)) return null;
  const stat = await fsp.stat(full).catch(() => null);
  return stat?.isFile() ? { ...share, full, stat } : null;
}

function page(reply, code, body) {
  reply.code(code).type('text/html; charset=utf-8').header('Cache-Control', 'no-store');
  return reply.send(`<!doctype html><html lang="en"><head><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>HomeCloud</title><link rel="stylesheet" href="/style.css"></head>
    <body><main><h1><img src="/logo.svg" alt="" width="36" height="36" style="vertical-align:middle"> HomeCloud</h1>${body}</main></body></html>`);
}

const gone = (reply) => page(reply, 404, '<p>This link does not exist or has expired.</p>');

function form(reply, share, code = 200, error = '') {
  const input = share.password
    ? '<input type="password" name="password" placeholder="Password" required> ' : '';
  return page(reply, code, `<p>${escape(path.basename(share.full))}
    (${(share.stat.size / 1048576).toFixed(2)} MB)</p><p id="message">${error}</p>
    <form method="post">${input}<button>⬇ Download</button></form>`);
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
    const stat = await fsp.stat(full);
    if (!stat.isFile()) throw fail(400, 'Only files can be shared');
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
      reply.header('Content-Type', 'application/octet-stream');
      reply.header('Content-Length', share.stat.size);
      reply.header('Content-Disposition',
        `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(share.full))}`);
      return reply.send(fs.createReadStream(share.full));
    });
  });
}
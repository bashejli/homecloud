import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { requireAuth, requireWrite, requireDelete } from './auth.js';
import { movePaths, forgetPaths } from './library.js';

const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

export function safePath(root, rel = '') {
  const full = path.resolve(root, '.' + path.sep + rel);
  const r = path.relative(root, full);
  if (r === '..' || r.startsWith('..' + path.sep) || path.isAbsolute(r)) throw fail(400, 'Rrugë e palejuar');
  return full;
}

export function safeName(name) {
  if (typeof name !== 'string' || !/^[^<>:"/\\|?*\x00-\x1f]{1,200}$/.test(name)
    || /[. ]$/.test(name) || name.endsWith('.hcpart')) {
    throw fail(400, 'Emër i pavlefshëm');
  }
  return name;
}

function notRoot(root, rel) {
  const full = safePath(root, rel);
  if (path.relative(root, full) === '') throw fail(400, 'Veprim i palejuar');
  return full;
}

export function freeName(dir, name) {
  const { name: base, ext } = path.parse(name);
  let target = path.join(dir, name);
  for (let i = 1; fs.existsSync(target); i++) target = path.join(dir, `${base} (${i})${ext}`);
  return target;
}

export function fileRoutes(app) {
  const read = { preHandler: requireAuth };
  const write = { preHandler: requireWrite };
  const remove = { preHandler: requireDelete };

  app.get('/api/files', read, async (req) => {
    const dir = safePath(req.user.root, req.query.path);
    const entries = await fsp.readdir(dir, { withFileTypes: true });
    const items = [];
    for (const e of entries) {
      if (e.name.endsWith('.hcpart') || !(e.isFile() || e.isDirectory())) continue;
      const stat = await fsp.stat(path.join(dir, e.name));
      items.push({ name: e.name, folder: e.isDirectory(), size: stat.size, modified: stat.mtimeMs });
    }
    items.sort((a, b) => b.folder - a.folder || a.name.localeCompare(b.name));
    return { items };
  });

  app.post('/api/folder', write, async (req) => {
    const target = path.join(safePath(req.user.root, req.body.path), safeName(req.body.name));
    if (fs.existsSync(target)) throw fail(409, 'Ekziston tashmë');
    await fsp.mkdir(target);
    return { ok: true };
  });

  app.get('/api/download', read, async (req, reply) => {
    const full = safePath(req.user.root, req.query.path);
    const stat = await fsp.stat(full);
    if (!stat.isFile()) throw fail(400, 'Nuk është skedar');
    reply.header('Content-Type', 'application/octet-stream');
    reply.header('Content-Length', stat.size);
    reply.header('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(full))}`);
    return reply.send(fs.createReadStream(full));
  });

  app.post('/api/rename', write, async (req) => {
    const from = notRoot(req.user.root, req.body.path);
    const to = path.join(path.dirname(from), safeName(req.body.name));
    if (fs.existsSync(to)) throw fail(409, 'Ekziston tashmë');
    await fsp.rename(from, to);
    movePaths(from, to);
    return { ok: true };
  });

  app.post('/api/transfer', write, async (req) => {
    const from = notRoot(req.user.root, req.body.from);
    const folder = safePath(req.user.root, req.body.to);
    const inside = path.relative(from, folder);
    if (inside === '' || (!inside.startsWith('..') && !path.isAbsolute(inside))) {
      throw fail(400, 'Folderi nuk vendoset brenda vetes');
    }
    const to = freeName(folder, path.basename(from));
    if (req.body.copy) {
      await fsp.cp(from, to, { recursive: true });
    } else {
      await fsp.rename(from, to);
      movePaths(from, to);
    }
    return { ok: true };
  });

  app.post('/api/delete', remove, async (req) => {
    const target = notRoot(req.user.root, req.body.path);
    await fsp.rm(target, { recursive: true });
    forgetPaths(target);
    return { ok: true };
  });
}
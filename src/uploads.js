import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { DATA_DIR } from './config.js';
import { requireWrite } from './auth.js';
import { safePath, safeName, freeName } from './files.js';

const CHUNK = 4 * 1024 * 1024;
const WEEK = 7 * 24 * 60 * 60 * 1000;
const busy = new Set();
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

function info(root, data) {
  const dir = safePath(root, data.path);
  const name = safeName(data.name);
  const size = Number(data.size);
  if (!Number.isSafeInteger(size) || size < 0) throw fail(400, 'Invalid size');
  const id = crypto.createHash('sha256')
    .update(JSON.stringify([dir, name, size, Number(data.modified)]))
    .digest('hex');
  return { dir, name, size, temp: path.join(dir, `${id}.hcpart`) };
}

async function sizeOf(file) {
  try {
    return (await fsp.stat(file)).size;
  } catch (e) {
    if (e.code === 'ENOENT') return 0;
    throw e;
  }
}

async function cleanOld() {
  const entries = await fsp.readdir(DATA_DIR, { recursive: true, withFileTypes: true });
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.hcpart')) continue;
    const file = path.join(e.parentPath, e.name);
    const stat = await fsp.stat(file);
    if (Date.now() - stat.mtimeMs > WEEK) await fsp.rm(file, { force: true });
  }
}

export function uploadRoutes(app) {
  cleanOld().catch(console.error);

  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' },
    (req, body, done) => done(null, body));

  app.post('/api/uploads', { preHandler: requireWrite }, async (req) => {
    const { dir, name, size, temp } = info(req.user.root, req.body || {});
    if (size === 0) {
      await fsp.writeFile(freeName(dir, name), '', { flag: 'wx' });
      return { offset: 0, done: true };
    }
    return { offset: await sizeOf(temp), done: false };
  });

  app.put('/api/uploads', { preHandler: requireWrite, bodyLimit: CHUNK }, async (req) => {
    const { dir, name, size, temp } = info(req.user.root, req.query);
    const chunk = req.body;
    if (!Buffer.isBuffer(chunk) || !chunk.length) throw fail(400, 'Empty chunk');
    if (busy.has(temp)) throw fail(409, 'This file is already uploading');
    busy.add(temp);
    try {
      const offset = await sizeOf(temp);
      if (offset !== Number(req.query.offset)) throw fail(409, 'Wrong position');
      if (offset + chunk.length > size) throw fail(400, 'The file has changed');
      await fsp.appendFile(temp, chunk);
      const next = offset + chunk.length;
      if (next === size) await fsp.rename(temp, freeName(dir, name));
      return { offset: next, done: next === size };
    } finally {
      busy.delete(temp);
    }
  });

  // Whole file in one request, used by Background Fetch
  app.register(async (scope) => {
    scope.addContentTypeParser('application/x-homecloud-stream',
      (req, payload, done) => done(null, payload));

    scope.put('/api/bg-upload', { preHandler: requireWrite }, async (req) => {
      const { dir, name, size } = info(req.user.root, req.query);
      if (size === 0) {
        await fsp.writeFile(freeName(dir, name), '', { flag: 'wx' });
        return { ok: true };
      }
      if (!req.body?.pipe) throw fail(400, 'Empty upload');
      const temp = path.join(dir, `${crypto.randomUUID()}.hcpart`);
      let received = 0;
      const count = new Transform({
        transform(chunk, encoding, callback) {
          received += chunk.length;
          callback(received > size ? fail(400, 'The file has changed') : null, chunk);
        },
      });
      try {
        await pipeline(req.body, count, fs.createWriteStream(temp));
        if (received !== size) throw fail(400, 'Incomplete upload');
        await fsp.rename(temp, freeName(dir, name));
      } finally {
        await fsp.rm(temp, { force: true });
      }
      return { ok: true };
    });
  });
}
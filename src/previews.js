import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import sharp from 'sharp';
import ffmpeg from 'ffmpeg-static';
import convert from 'heic-convert';
import { DATA_DIR } from './config.js';
import { requireAuth } from './auth.js';
import { safePath } from './files.js';

const DIR = path.join(DATA_DIR, 'previews');
const VIDEOS = ['.mp4', '.m4v', '.mov', '.webm'];
const PHOTOS = ['.jpg', '.jpeg', '.png', '.webp', '.heic', '.heif'];
const run = promisify(execFile);
const pending = new Set();
const failed = new Set();
let queue = Promise.resolve();

fs.mkdirSync(DIR, { recursive: true });

const ext = (file) => path.extname(file).toLowerCase();
const nameFor = (full, stat, type) =>
  crypto.createHash('sha256').update(`${full}|${stat.mtimeMs}|${stat.size}`).digest('hex') + type;

// Videos are converted one at a time, in the background
function convertVideo(full, name) {
  const target = path.join(DIR, name);
  if (pending.has(name) || failed.has(name) || fs.existsSync(target)) return;
  pending.add(name);
  queue = queue.then(async () => {
    const temp = `${target}.tmp.mp4`;
    try {
      await run(ffmpeg, [
        '-y', '-loglevel', 'error', '-i', full,
        '-vf', "scale='if(gt(iw,ih),-2,min(720,iw))':'if(gt(iw,ih),min(720,ih),-2)'",
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28',
        '-maxrate', '1500k', '-bufsize', '3000k', '-pix_fmt', 'yuv420p',
        '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart', '-threads', '2', temp,
      ], { windowsHide: true });
      await fsp.rename(temp, target);
    } catch (e) {
      failed.add(name);
      console.error('Video preview failed:', full, e.message);
    } finally {
      pending.delete(name);
      await fsp.rm(temp, { force: true });
    }
  }).catch(console.error);
}

// Finds new videos and removes previews of deleted ones
async function scan() {
  const wanted = new Set();
  const entries = await fsp.readdir(DATA_DIR, { recursive: true, withFileTypes: true });
  for (const e of entries) {
    if (!e.isFile() || e.parentPath.startsWith(DIR) || !VIDEOS.includes(ext(e.name))) continue;
    const full = path.join(e.parentPath, e.name);
    const stat = await fsp.stat(full).catch(() => null);
    if (!stat) continue;
    const name = nameFor(full, stat, '.mp4');
    wanted.add(name);
    convertVideo(full, name);
  }
  for (const file of await fsp.readdir(DIR)) {
    if (file.endsWith('.mp4') && !file.endsWith('.tmp.mp4') && !wanted.has(file)) {
      await fsp.rm(path.join(DIR, file), { force: true });
    }
  }
}

async function photoPreview(full, name) {
  const target = path.join(DIR, name);
  if (fs.existsSync(target)) return;
  let source = full;
  if (['.heic', '.heif'].includes(ext(full))) {
    const buffer = await fsp.readFile(full);
    source = Buffer.from(await convert({ buffer, format: 'JPEG', quality: 0.85 }));
  }
  const temp = `${target}.${crypto.randomUUID()}.tmp`;
  await sharp(source).rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 75 }).toFile(temp);
  await fsp.rename(temp, target);
}

export function previewRoutes(app) {
  const start = () => scan().catch(console.error);
  setTimeout(start, 5000);
  setInterval(start, 60 * 1000);

  // Thumbnails stay in the phone's cache
  app.addHook('onSend', async (req, reply, payload) => {
    if (req.url.startsWith('/api/thumb') && reply.statusCode === 200) {
      reply.header('Cache-Control', 'private, max-age=604800');
    }
    return payload;
  });

  app.get('/api/view', { preHandler: requireAuth }, async (req, reply) => {
    const full = safePath(req.user.root, req.query.path);
    const stat = await fsp.stat(full);
    const original = `/api/media/file?path=${encodeURIComponent(req.query.path)}`;
    const video = VIDEOS.includes(ext(full));
    if (!video && !PHOTOS.includes(ext(full))) return reply.redirect(original);

    const name = nameFor(full, stat, video ? '.mp4' : '.webp');
    if (video && !fs.existsSync(path.join(DIR, name))) {
      convertVideo(full, name);
      return reply.redirect(original);
    }
    if (!video) await photoPreview(full, name);
    reply.header('Cache-Control', 'private, max-age=604800');
    return reply.sendFile(name, DIR, { cacheControl: false });
  });
}
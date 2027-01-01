import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import QRCode from 'qrcode';
import { PORT, SHARED_DIR } from './config.js';
import { requireAuth } from './auth.js';

const run = promisify(execFile);
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

async function search(base, prefix, query, results) {
  const entries = await fsp.readdir(base, { recursive: true, withFileTypes: true });
  for (const e of entries) {
    if (results.length >= 100) return;
    if (!(e.isFile() || e.isDirectory()) || e.name.endsWith('.hcpart')) continue;
    if (!e.name.toLowerCase().includes(query)) continue;
    const relative = path.relative(base, path.join(e.parentPath, e.name)).split(path.sep).join('/');
    results.push({ name: e.name, folder: e.isDirectory(), path: prefix + relative });
  }
}

async function addresses() {
  const list = [];
  try {
    const exe = path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe');
    const { stdout } = await run(exe, ['status', '--json'], { windowsHide: true, timeout: 5000 });
    const name = JSON.parse(stdout).Self?.DNSName?.replace(/\.$/, '');
    if (name) list.push({ label: 'From anywhere (needs Serve or Funnel)', url: `https://${name}` });
  } catch { /* Tailscale is not installed */ }
  for (const network of Object.values(os.networkInterfaces())) {
    for (const n of network) {
      if (n.family === 'IPv4' && !n.internal && !n.address.startsWith('100.')) {
        list.push({ label: 'Same Wi-Fi', url: `http://${n.address}:${PORT}` });
      }
    }
  }
  return list;
}

export function extraRoutes(app) {
  app.get('/api/search', { preHandler: requireAuth }, async (req) => {
    const query = String(req.query.q || '').trim().toLowerCase();
    const results = [];
    if (query) {
      await search(req.user.root, '', query, results);
      await search(SHARED_DIR, 'Everyone/', query, results);
    }
    return { results };
  });

  // Only for a browser on the PC itself
  app.get('/api/qr', async (req) => {
    const local = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
      && !req.headers['x-forwarded-for']
      && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
    if (!local) throw fail(403, 'Open this page on the PC');
    const items = await addresses();
    for (const item of items) item.svg = await QRCode.toString(item.url, { type: 'svg', margin: 2 });
    return { items };
  });
}
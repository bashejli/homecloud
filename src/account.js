import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { db } from './db.js';
import { requireAuth } from './auth.js';

const scrypt = promisify(crypto.scrypt);
const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });

async function hash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  return `${salt}:${(await scrypt(password, salt, 64)).toString('hex')}`;
}

async function verify(password, stored) {
  const [salt, key] = stored.split(':');
  return crypto.timingSafeEqual(await scrypt(password, salt, 64), Buffer.from(key, 'hex'));
}

async function setPassword(userId, password, keepToken = '') {
  if (typeof password !== 'string' || password.length < 8) {
    throw fail(400, 'Password: at least 8 characters');
  }
  db.prepare('UPDATE users SET password = ? WHERE id = ?').run(await hash(password), userId);
  db.prepare('DELETE FROM sessions WHERE user_id = ? AND token != ?').run(userId, keepToken);
}

// Only a browser on the PC itself, not through Tailscale or the network
function onThisPc(req) {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
    && !req.headers['x-forwarded-for']
    && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '');
}

export function accountRoutes(app) {
  const guard = { preHandler: requireAuth };

  app.post('/api/password', guard, async (req) => {
    const { current, password } = req.body || {};
    const user = db.prepare('SELECT password FROM users WHERE id = ?').get(req.user.id);
    if (!(await verify(String(current || ''), user.password))) {
      throw fail(400, 'Current password is wrong');
    }
    const token = crypto.createHash('sha256').update(req.cookies.hc_session).digest('hex');
    await setPassword(req.user.id, password, token);
    return { ok: true };
  });

  app.post('/api/users/password', guard, async (req) => {
    if (req.user.role !== 'admin') throw fail(403, 'Admins only');
    const user = db.prepare("SELECT id FROM users WHERE id = ? AND role != 'admin'")
      .get(Number(req.body.id));
    if (!user) throw fail(404, 'User not found');
    await setPassword(user.id, req.body.password);
    return { ok: true };
  });

  app.post('/api/recover', async (req) => {
    if (!onThisPc(req)) throw fail(403, 'Open http://localhost:3000/recover.html on the PC');
    const admin = db.prepare("SELECT id, username FROM users WHERE role = 'admin'").get();
    if (!admin) throw fail(404, 'No account yet');
    await setPassword(admin.id, req.body?.password);
    return { username: admin.username };
  });
}
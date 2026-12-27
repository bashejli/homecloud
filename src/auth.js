import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { db } from './db.js';
import { DATA_DIR, FILES_DIR } from './config.js';
import { forgetPaths } from './library.js';
import { checkEdit } from './mounts.js';

const scrypt = promisify(crypto.scrypt);
const WEEK = 7 * 24 * 60 * 60 * 1000;
const sha = (t) => crypto.createHash('sha256').update(t).digest('hex');
const attempts = new Map();

const fail = (code, message) => Object.assign(new Error(message), { statusCode: code });
const isLocal = (ip) => ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(ip);
const hasUsers = () => db.prepare('SELECT COUNT(*) AS n FROM users').get().n > 0;
const rootOf = (folder) => (folder ? path.join(DATA_DIR, 'users', folder) : FILES_DIR);

async function hash(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString('hex')}`;
}

async function verify(password, stored) {
  const [salt, key] = stored.split(':');
  const test = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(test, Buffer.from(key, 'hex'));
}

function checkNew(username, password) {
  if (typeof username !== 'string' || username.trim().length < 3) throw fail(400, 'Username: at least 3 characters');
  if (typeof password !== 'string' || password.length < 8) throw fail(400, 'Password: at least 8 characters');
}

function startSession(reply, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions VALUES (?, ?, ?)').run(sha(token), userId, Date.now() + WEEK);
  reply.setCookie('hc_session', token, {
    path: '/', httpOnly: true, sameSite: 'strict', maxAge: WEEK / 1000,
  });
}

function currentUser(req) {
  const token = req.cookies.hc_session;
  if (!token) return null;
  return db.prepare(`
    SELECT u.id, u.username, u.role, u.folder, u.can_write, u.can_delete FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ? AND s.expires > ?
  `).get(sha(token), Date.now()) || null;
}

export async function requireAuth(req) {
  const user = currentUser(req);
  if (!user) throw fail(401, 'Please sign in');
  req.user = { ...user, root: rootOf(user.folder) };
}

export async function requireWrite(req) {
  await requireAuth(req);
  if (!req.user.can_write) throw fail(403, 'You do not have permission to make changes');
  checkEdit(req);
}

export async function requireDelete(req) {
  await requireAuth(req);
  if (!req.user.can_delete) throw fail(403, 'You do not have permission to delete');
  checkEdit(req);
}

async function requireAdmin(req) {
  await requireAuth(req);
  if (req.user.role !== 'admin') throw fail(403, 'Admins only');
}

export function authRoutes(app) {
  app.get('/api/status', async (req) => {
    const user = currentUser(req);
    return {
      needsSetup: !hasUsers(),
      local: isLocal(req.ip),
      user: user && { username: user.username, role: user.role },
    };
  });

  app.post('/api/setup', async (req, reply) => {
    if (!isLocal(req.ip)) throw fail(403, 'The first account can only be created on the PC');
    const { username, password } = req.body || {};
    checkNew(username, password);
    const hashed = await hash(password);
    if (hasUsers()) throw fail(409, 'Account already exists');
    const result = db.prepare('INSERT INTO users (username, password, role) VALUES (?, ?, ?)')
      .run(username.trim(), hashed, 'admin');
    startSession(reply, result.lastInsertRowid);
    return { ok: true };
  });

  app.post('/api/login', async (req, reply) => {
    const now = Date.now();
    const a = attempts.get(req.ip);
    if (a && a.count >= 5 && now < a.until) throw fail(429, 'Too many attempts, try again in 5 minutes');
    const { username, password } = req.body || {};
    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
    if (!user || !(await verify(String(password || ''), user.password))) {
      const count = a && now < a.until ? a.count + 1 : 1;
      attempts.set(req.ip, { count, until: now + 5 * 60 * 1000 });
      throw fail(401, 'Wrong username or password');
    }
    attempts.delete(req.ip);
    startSession(reply, user.id);
    return { ok: true };
  });

  app.post('/api/logout', async (req, reply) => {
    const token = req.cookies.hc_session;
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(sha(token));
    reply.clearCookie('hc_session', { path: '/' });
    return { ok: true };
  });

  const admin = { preHandler: requireAdmin };

  app.get('/api/users', admin, async () => ({
    users: db.prepare('SELECT id, username, role, can_write, can_delete FROM users').all(),
  }));

  app.post('/api/users', admin, async (req) => {
    const { username, password } = req.body || {};
    checkNew(username, password);
    const hashed = await hash(password);
    if (db.prepare('SELECT 1 FROM users WHERE username = ?').get(username.trim())) {
      throw fail(409, 'This username is taken');
    }
    const folder = crypto.randomUUID();
    fs.mkdirSync(rootOf(folder), { recursive: true });
    db.prepare('INSERT INTO users (username, password, role, folder) VALUES (?, ?, ?, ?)')
      .run(username.trim(), hashed, 'user', folder);
    return { ok: true };
  });

  app.post('/api/users/permissions', admin, async (req) => {
    const { id, can_write, can_delete } = req.body;
    db.prepare("UPDATE users SET can_write = ?, can_delete = ? WHERE id = ? AND role != 'admin'")
      .run(can_write ? 1 : 0, can_delete ? 1 : 0, Number(id));
    return { ok: true };
  });

  app.post('/api/users/delete', admin, async (req) => {
    const user = db.prepare("SELECT id, folder FROM users WHERE id = ? AND role != 'admin'")
      .get(Number(req.body.id));
    if (!user) throw fail(404, 'User not found');
    forgetPaths(rootOf(user.folder));
    db.prepare('DELETE FROM albums WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM shares WHERE user_id = ?').run(user.id);
    db.prepare('DELETE FROM folder_shares WHERE user_id = ? OR owner_id = ?').run(user.id, user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    return { ok: true };
  });
}
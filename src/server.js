import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify from 'fastify';
import cookie from '@fastify/cookie';
import fastifyStatic from '@fastify/static';
import { PORT, FILES_DIR } from './config.js';
import { authRoutes } from './auth.js';
import { fileRoutes } from './files.js';
import { uploadRoutes } from './uploads.js';
import { galleryRoutes } from './gallery.js';
import { shareRoutes } from './shares.js';
import { accountRoutes } from './account.js';
import { mountRoutes } from './mounts.js';
import { previewRoutes } from './previews.js';
import { extraRoutes } from './extras.js';

const app = Fastify({ trustProxy: 'loopback' });
const here = path.dirname(fileURLToPath(import.meta.url));

await app.register(cookie);
await app.register(fastifyStatic, { root: path.join(here, '..', 'public') });

app.setErrorHandler((error, req, reply) => {
  const code = error.statusCode || 500;
  if (code >= 500) console.error(error);
  reply.code(code).send({ error: code >= 500 ? 'Server error' : error.message });
});

previewRoutes(app);
shareRoutes(app);
authRoutes(app);
accountRoutes(app);
mountRoutes(app);
fileRoutes(app);
uploadRoutes(app);
galleryRoutes(app);
extraRoutes(app);

await app.listen({ port: PORT, host: '0.0.0.0' });

console.log(`\nHomeCloud is running. Files: ${FILES_DIR}`);
console.log(`On this PC:  http://localhost:${PORT}`);
for (const list of Object.values(os.networkInterfaces())) {
  for (const n of list) {
    if (n.family === 'IPv4' && !n.internal) console.log(`On your phone: http://${n.address}:${PORT}`);
  }
}
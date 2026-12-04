import 'dotenv/config';
import Fastify from 'fastify';
import fastifyWs from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from './db/index.js';
import { loadConfig } from './config.js';
import { registerRoutes } from './http/routes.js';
import { registerAuthRoutes } from './http/auth.js';
import { createDoorHandler } from './ws/door.js';
import { createConsoleHandler, broadcastToConsole } from './ws/console.js';
import { flushToDb } from './egress/counter.js';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

const args = process.argv.slice(2);
const isLan = args.includes('--lan');
const host = isLan ? '0.0.0.0' : '127.0.0.1';
const port = Number(process.env['PORT'] ?? 8080);

if (isLan) {
  process.stderr.write(
    '[WARNING] --lan mode: server bound to all interfaces. Development only.\n',
  );
}

const config = loadConfig();
const dataDir = process.env['DATA_DIR'] ?? './.data';
const db = openDb(join(dataDir, 'door-unit.db'));

const app = Fastify({ logger: { level: 'info' } });

await app.register(fastifyCookie);
await app.register(fastifyRateLimit, { global: false });
await app.register(fastifyWs, { options: { maxPayload: 256 * 1024 } });

// Serve built door-client files at /door
await app.register(fastifyStatic, {
  root: join(__dirname, '../../door-client/dist'),
  prefix: '/door',
  decorateReply: false,
});

await registerRoutes(app);
await registerAuthRoutes(app);

// Door WebSocket
const doorHandler = createDoorHandler({
  db,
  config,
  log: app.log,
  notifyConsole: broadcastToConsole,
});

await app.register(async (instance) => {
  instance.get('/ws/door', { websocket: true }, (socket, request) => {
    // Validate Origin header — must come from our own server
    const origin = request.headers.origin ?? '';
    const expectedOrigins = [
      `http://127.0.0.1:${port}`,
      `http://localhost:${port}`,
      ...(isLan ? [`http://${request.hostname}`] : []),
    ];
    if (origin && !expectedOrigins.some((o) => origin.startsWith(o))) {
      app.log.warn('[door] rejected origin: %s', origin);
      socket.close(4003, 'forbidden origin');
      return;
    }
    doorHandler(socket as Parameters<typeof doorHandler>[0]);
  });
});

// Console WebSocket
const consoleHandler = createConsoleHandler({ db, log: app.log });

await app.register(async (instance) => {
  instance.get('/ws/console', { websocket: true }, (socket, request) => {
    consoleHandler(socket as Parameters<typeof consoleHandler>[0], request);
  });
});

// Log memory usage every minute
setInterval(() => {
  const { rss, heapUsed } = process.memoryUsage();
  app.log.info(`[mem] rss=${(rss / 1_048_576).toFixed(1)} MB heap=${(heapUsed / 1_048_576).toFixed(1)} MB`);
}, 60_000);

// Flush egress counters to DB every minute
setInterval(() => flushToDb(db), 60_000);

await app.listen({ port, host });
app.log.info('Server listening on http://%s:%d', host, port);
if (isLan) app.log.warn('LAN mode active — accessible to all network devices');

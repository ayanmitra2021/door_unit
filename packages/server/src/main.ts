import 'dotenv/config';
import Fastify from 'fastify';
import fastifyWs from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import fastifyCookie from '@fastify/cookie';
import fastifyRateLimit from '@fastify/rate-limit';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { openDb } from './db/index.js';
import { loadConfig } from './config.js';
import { registerRoutes } from './http/routes.js';
import { registerAuthRoutes } from './http/auth.js';
import { createDoorHandler, sendConfigToAllDoors } from './ws/door.js';
import { createConsoleHandler, broadcastToConsole } from './ws/console.js';
import { flushToDb } from './egress/counter.js';
import { frameBus } from './ws/frame-bus.js';
import { MotionDetector } from './pipeline/motion.js';
import { EventEngine } from './pipeline/engine.js';
import { initSnapshotStore, runRetention } from './pipeline/snapshots.js';
import { sendOfflineAlert } from './notify/index.js';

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

sharp.cache(false);
sharp.concurrency(1);

const config = loadConfig();
const dataDir = process.env['DATA_DIR'] ?? './.data';
const db = openDb(join(dataDir, 'door-unit.db'));

initSnapshotStore(dataDir);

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
  onBell: (deviceId, ts) => engine.onBell(deviceId, ts),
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

// Motion + event pipeline
const motionDetector = new MotionDetector(config.motion);
const engine = new EventEngine(
  config,
  db,
  app.log,
  async () => [], // inference stub — wired in Phase 5
  (fps) => sendConfigToAllDoors({ fps }),
);

frameBus.subscribe((event) => {
  motionDetector.update(event.jpeg).then((update) => {
    if (update.started) engine.onMotionStart();
    if (update.ended) engine.onMotionEnd();
    void engine.onFrame(event.jpeg, event.ts);
  }).catch((err: unknown) => app.log.warn('[pipeline] motion error: %s', String(err)));
});

// Offline monitor: alert if no frame received for offlineAfterSec
let lastFrameTs = Date.now();
frameBus.subscribe(() => { lastFrameTs = Date.now(); });

setInterval(() => {
  const elapsed = (Date.now() - lastFrameTs) / 1000;
  if (elapsed > config.offlineAfterSec) {
    app.log.warn('[offline] no frame for %ds', Math.round(elapsed));
    void sendOfflineAlert('unknown', config, app.log);
  }
}, config.offlineAfterSec * 1000);

// Nightly retention job: run once at startup and then every 24 h aligned to midnight UTC
function scheduleRetention(): void {
  const now = new Date();
  const msUntilMidnight =
    (24 * 60 * 60 * 1000) -
    (now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds()) * 1000 -
    now.getUTCMilliseconds();

  setTimeout(() => {
    void runRetention(db, config.retention.days, config.retention.maxDiskMB)
      .then(() => app.log.info('[retention] nightly job done'))
      .catch((err: unknown) => app.log.warn('[retention] error: %s', String(err)));
    setInterval(
      () => void runRetention(db, config.retention.days, config.retention.maxDiskMB),
      24 * 60 * 60 * 1000,
    );
  }, msUntilMidnight);
}
scheduleRetention();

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

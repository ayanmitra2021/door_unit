import 'dotenv/config';
import Fastify from 'fastify';
import fastifyWs from '@fastify/websocket';
import fastifyStatic from '@fastify/static';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FRAME_MSG_TYPE, DoorToServerMsg } from '@door-unit/shared';
import { loadConfig } from './config.js';
import { registerRoutes } from './http/routes.js';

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

const app = Fastify({ logger: { level: 'info' } });

await app.register(fastifyWs);

// Serve built door-client files at /door
await app.register(fastifyStatic, {
  root: join(__dirname, '../../door-client/dist'),
  prefix: '/door',
  decorateReply: false,
});

await registerRoutes(app);

// Door WebSocket — Phase 1 stub (no auth yet, logs frames)
await app.register(async (instance) => {
  instance.get('/ws/door', { websocket: true }, (socket) => {
    app.log.info('[door] client connected');

    socket.on('message', (rawData: Buffer | ArrayBuffer | Buffer[]) => {
      const data = Buffer.isBuffer(rawData)
        ? rawData
        : Array.isArray(rawData)
          ? Buffer.concat(rawData)
          : Buffer.from(rawData);

      if (data.length > 0 && data[0] === FRAME_MSG_TYPE) {
        app.log.info('[door] received frame, %d bytes', data.length);
        return;
      }

      try {
        const msg = DoorToServerMsg.parse(JSON.parse(data.toString()));
        app.log.info('[door] message: t=%s', msg.t);

        if (msg.t === 'hello') {
          socket.send(
            JSON.stringify({
              t: 'welcome',
              deviceId: 'dev-stub',
              config: {
                fps: config.fps.idle,
                width: config.capture.width,
                height: config.capture.height,
                quality: config.capture.quality,
                gate: config.gate,
                facingMode: config.capture.facingMode,
              },
            }),
          );
        }
      } catch {
        app.log.warn('[door] failed to parse message, dropping');
      }
    });

    socket.on('close', () => app.log.info('[door] client disconnected'));
  });
});

await app.listen({ port, host });
app.log.info('Server listening on http://%s:%d', host, port);
if (isLan) {
  app.log.warn('LAN mode active — accessible to all devices on the network');
}

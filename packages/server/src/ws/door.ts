import type { FastifyBaseLogger } from 'fastify';
import type Database from 'better-sqlite3';
import { FRAME_MSG_TYPE, DoorToServerMsg, parseFrame, type Config } from '@door-unit/shared';
import { validateDeviceToken } from '../auth/device-tokens.js';
import { touchDevice } from '../db/queries/devices.js';
import { countBytes } from '../egress/counter.js';
import { frameBus } from './frame-bus.js';

const HELLO_TIMEOUT_MS = 5_000;
const PING_INTERVAL_MS = 10_000;
const PONG_TIMEOUT_MS = 30_000;
const MAX_PAYLOAD = 256 * 1024; // 256 KB

// Online devices: deviceId → close function
const onlineDevices = new Map<string, () => void>();

export function getOnlineDeviceIds(): string[] {
  return [...onlineDevices.keys()];
}

export function createDoorHandler(deps: {
  db: Database.Database;
  config: Config;
  log: FastifyBaseLogger;
  notifyConsole: (msg: object) => void;
}) {
  const { db, config, log, notifyConsole } = deps;
  const maxFps = config.fps.active * 2;
  const minFrameIntervalMs = 1000 / maxFps;

  return function handler(socket: { send: (d: unknown) => void; on: (e: string, cb: (...a: unknown[]) => void) => void; close: (code?: number, reason?: string) => void; readyState: number }) {
    let deviceId: string | undefined;
    let lastFrameTs = 0;
    let lastPongTs = Date.now();

    const helloTimer = setTimeout(() => {
      log.warn('[door] no hello received within 5 s, closing');
      socket.close(4008, 'hello timeout');
    }, HELLO_TIMEOUT_MS);

    const pingTimer = setInterval(() => {
      if (Date.now() - lastPongTs > PONG_TIMEOUT_MS) {
        log.warn('[door] pong timeout, closing %s', deviceId ?? 'unknown');
        socket.close(4001, 'pong timeout');
        return;
      }
      socket.send(JSON.stringify({ t: 'ping' }));
    }, PING_INTERVAL_MS);

    function cleanup() {
      clearTimeout(helloTimer);
      clearInterval(pingTimer);
      if (deviceId) {
        onlineDevices.delete(deviceId);
        notifyConsole({ t: 'door_status', online: false, deviceId });
        log.info('[door] %s offline', deviceId);
      }
    }

    socket.on('message', (rawData: unknown) => {
      const data = Buffer.isBuffer(rawData)
        ? rawData
        : Array.isArray(rawData)
          ? Buffer.concat(rawData as Buffer[])
          : Buffer.from(rawData as ArrayBuffer);

      if (data.length > MAX_PAYLOAD) {
        log.warn('[door] oversized message (%d bytes), closing', data.length);
        socket.close(4009, 'message too large');
        return;
      }

      // Binary frame
      if (data.length > 0 && data[0] === FRAME_MSG_TYPE) {
        if (!deviceId) return; // not authenticated yet

        const now = Date.now();
        if (now - lastFrameTs < minFrameIntervalMs) {
          log.debug('[door] rate limit drop from %s', deviceId);
          return;
        }
        lastFrameTs = now;

        try {
          const { header, jpeg } = parseFrame(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer);
          frameBus.emit({ jpeg: Buffer.from(jpeg), seq: header.seq, ts: header.captureTs, deviceId });
          countBytes('relay', data.length);
          log.debug('[door] frame #%d from %s (%d bytes)', header.seq, deviceId, data.length);
        } catch (err) {
          log.warn('[door] bad frame from %s: %s', deviceId, String(err));
        }
        return;
      }

      // JSON message
      try {
        const msg = DoorToServerMsg.parse(JSON.parse(data.toString()));

        if (msg.t === 'hello') {
          clearTimeout(helloTimer);
          const device = validateDeviceToken(db, msg.token);
          if (!device) {
            log.warn('[door] invalid token, closing');
            socket.close(4003, 'invalid token');
            return;
          }
          deviceId = device.id;
          touchDevice(db, deviceId);
          onlineDevices.set(deviceId, () => socket.close());

          socket.send(
            JSON.stringify({
              t: 'welcome',
              deviceId,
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
          notifyConsole({ t: 'door_status', online: true, deviceId });
          log.info('[door] %s authenticated', deviceId);
          return;
        }

        if (msg.t === 'pong_door') {
          lastPongTs = Date.now();
          return;
        }

        if (msg.t === 'bell') {
          log.info('[door] bell pressed by %s', deviceId);
          notifyConsole({ t: 'bell', deviceId, ts: msg.ts });
          socket.send(JSON.stringify({ t: 'bell_ack', ts: msg.ts }));
          return;
        }

        if (msg.t === 'status') {
          log.debug('[door] status from %s: %o', deviceId, msg);
          return;
        }
      } catch {
        log.warn('[door] unparseable message, dropping');
      }
    });

    socket.on('close', cleanup);
    socket.on('error', cleanup);
  };
}

import type { FastifyBaseLogger, FastifyRequest } from 'fastify';
import type Database from 'better-sqlite3';
import { ServerToConsoleMsg } from '@door-unit/shared';
import { validateSession } from '../auth/sessions.js';
import { SESSION_COOKIE } from '../auth/middleware.js';
import { frameBus } from './frame-bus.js';
import { getEgressSummary } from '../egress/counter.js';
import { listRecentEvents } from '../db/queries/events.js';
import { getOnlineDeviceIds } from './door.js';

type WsSocket = {
  send: (d: string) => void;
  on: (e: string, cb: (...a: unknown[]) => void) => void;
  readyState: number;
};

const clients = new Set<WsSocket>();

/** Broadcast to all connected console clients. */
export function broadcastToConsole(msg: object): void {
  const payload = JSON.stringify(msg);
  for (const client of clients) {
    if (client.readyState === 1 /* OPEN */) client.send(payload);
  }
}

export function createConsoleHandler(deps: {
  db: Database.Database;
  log: FastifyBaseLogger;
}) {
  const { db, log } = deps;

  // Relay frames as lightweight ticks (not full JPEG — use /api/snapshot/latest for the image)
  const unsubscribe = frameBus.subscribe((event) => {
    broadcastToConsole({ t: 'frame_tick', seq: event.seq, ts: event.ts, bytes: event.jpeg.length, deviceId: event.deviceId });
  });

  // Flush egress to console every 60 s
  const egressTimer = setInterval(() => {
    broadcastToConsole({ t: 'egress', ...getEgressSummary(db) });
  }, 60_000);

  // Cleanup when server shuts down
  process.once('SIGTERM', () => { unsubscribe(); clearInterval(egressTimer); });
  process.once('SIGINT',  () => { unsubscribe(); clearInterval(egressTimer); });

  return function handler(socket: WsSocket, request: FastifyRequest) {
    // Validate session cookie
    const token = request.cookies[SESSION_COOKIE];
    if (!token || !validateSession(db, token)) {
      socket.send(JSON.stringify({ t: 'reject', reason: 'unauthenticated' }));
      // Can't call socket.close() here with @fastify/websocket's raw handler — send reject and let client close
      return;
    }

    clients.add(socket);
    log.info('[console] client connected (%d total)', clients.size);

    // Send initial state
    const egress = getEgressSummary(db);
    const events = listRecentEvents(db, 20);
    const onlineDevices = getOnlineDeviceIds();
    socket.send(
      JSON.stringify(
        ServerToConsoleMsg.parse({
          t: 'snapshot_state',
          doorStatus: {
            online: onlineDevices.length > 0,
            deviceId: onlineDevices[0] ?? null,
            lastFrameTs: null,
          },
          events: events.map((e) => ({
            id: e.id, ts: e.ts, deviceId: e.device_id, kind: e.kind,
            detail: e.detail ? (JSON.parse(e.detail) as Record<string, unknown>) : undefined,
            snapshotPath: e.snapshot_path,
            ackedAt: e.acked_at,
            notifiedChannels: JSON.parse(e.notified_channels) as string[],
          })),
          egress: {
            monthlyBudgetMB: egress.monthlyBudgetMB,
            usedMB: egress.usedMB,
            pct: egress.pct,
            byCategory: egress.byCategory,
            month: egress.month,
          },
          settingsSummary: { fps: { idle: 1, active: 4 } },
        }),
      ),
    );

    socket.on('message', (rawData: unknown) => {
      try {
        const msg = JSON.parse(String(rawData)) as { t?: string };
        if (msg.t === 'ping_console') {
          socket.send(JSON.stringify({ t: 'pong_console' }));
        }
      } catch {
        log.warn('[console] unparseable message, dropping');
      }
    });

    socket.on('close', () => {
      clients.delete(socket);
      log.info('[console] client disconnected (%d remaining)', clients.size);
    });
  };
}

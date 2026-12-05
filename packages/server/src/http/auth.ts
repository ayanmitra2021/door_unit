import type { FastifyInstance } from 'fastify';
import { getDb } from '../db/index.js';
import { hashPassword, verifyPassword } from '../auth/hash.js';
import { cleanupSessions, destroySession, newSession } from '../auth/sessions.js';
import { generatePairingCode, usePairingCode } from '../auth/pairing.js';
import { issueDeviceToken } from '../auth/device-tokens.js';
import { getSetting, setSetting } from '../db/queries/settings.js';
import { requireSession, SESSION_COOKIE } from '../auth/middleware.js';

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: 'strict' as const,
  secure: process.env['NODE_ENV'] === 'production',
  path: '/',
  maxAge: 7 * 24 * 60 * 60, // seconds
};

export async function registerAuthRoutes(app: FastifyInstance): Promise<void> {
  // Ensure the admin password hash exists in settings on first boot
  app.addHook('onReady', async () => {
    const db = getDb();
    if (!getSetting(db, 'admin_password_hash')) {
      const plain = process.env['DEV_ADMIN_PASSWORD'];
      if (!plain) {
        app.log.error('DEV_ADMIN_PASSWORD not set — cannot hash admin password');
        return;
      }
      const hash = await hashPassword(plain);
      setSetting(db, 'admin_password_hash', hash);
      app.log.info('Admin password hash stored in settings');
    }
  });

  // POST /api/login
  app.post(
    '/api/login',
    {
      config: { rateLimit: { max: 5, timeWindow: '1 minute' } },
    },
    async (request, reply) => {
      const { password } = request.body as { password?: string };
      if (!password) return reply.code(400).send({ error: 'Password required' });

      const db = getDb();
      const hash = getSetting(db, 'admin_password_hash');
      if (!hash) return reply.code(503).send({ error: 'Server not ready' });

      const ok = await verifyPassword(password, hash);
      if (!ok) {
        await new Promise((r) => setTimeout(r, 500)); // slow-down on bad creds
        return reply.code(400).send({ error: 'Invalid password' });
      }

      cleanupSessions(db);
      const token = newSession(db);
      return reply.setCookie(SESSION_COOKIE, token, COOKIE_OPTS).send({ ok: true });
    },
  );

  // POST /api/logout
  app.post('/api/logout', async (request, reply) => {
    const token = request.cookies[SESSION_COOKIE];
    if (token) destroySession(getDb(), token);
    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).send({ ok: true });
  });

  // POST /api/pair/code — generate a pairing code (requires session)
  app.post('/api/pair/code', { preHandler: requireSession }, async (_request, reply) => {
    const code = generatePairingCode(getDb());
    return reply.send({ code, expiresInSec: 600 });
  });

  // GET /api/pair/code — alias
  app.get('/api/pair/code', { preHandler: requireSession }, async (_request, reply) => {
    const code = generatePairingCode(getDb());
    return reply.send({ code, expiresInSec: 600 });
  });

  // POST /api/pair — door client redeems a pairing code for a device token
  app.post('/api/pair', async (request, reply) => {
    const { code, capabilities = [] } = request.body as {
      code?: string;
      capabilities?: string[];
    };
    if (!code) return reply.code(400).send({ error: 'code required' });

    const valid = usePairingCode(getDb(), code);
    if (!valid) return reply.code(400).send({ error: 'Invalid or expired code' });

    const { token, deviceId } = issueDeviceToken(getDb(), capabilities);
    app.log.info('Device paired: %s', deviceId);
    return reply.send({ token, deviceId });
  });

  // GET /api/me — check session validity
  app.get('/api/me', { preHandler: requireSession }, async (_request, reply) => {
    return reply.send({ ok: true });
  });

  // GET /api/snapshot/latest — serve last received JPEG (requires session)
  app.get(
    '/api/snapshot/latest',
    { preHandler: requireSession },
    async (_request, reply) => {
      const { getLatestFrame } = await import('../ws/frame-bus.js');
      const frame = getLatestFrame();
      if (!frame) return reply.code(404).send({ error: 'No frame yet' });
      return reply
        .header('Content-Type', 'image/jpeg')
        .header('Cache-Control', 'no-store')
        .send(frame.jpeg);
    },
  );

  // GET /api/snapshot/:eventId — serve saved snapshot for an event (requires session)
  app.get(
    '/api/snapshot/:eventId',
    { preHandler: requireSession },
    async (request, reply) => {
      const { eventId } = request.params as { eventId: string };
      const db = getDb();
      const row = db
        .prepare('SELECT snapshot_path FROM events WHERE id = ?')
        .get(eventId) as { snapshot_path: string | null } | undefined;

      if (!row?.snapshot_path) return reply.code(404).send({ error: 'Snapshot not found' });

      const { readFile } = await import('node:fs/promises');
      try {
        const jpeg = await readFile(row.snapshot_path);
        return reply
          .header('Content-Type', 'image/jpeg')
          .header('Cache-Control', 'max-age=86400')
          .send(jpeg);
      } catch {
        return reply.code(404).send({ error: 'Snapshot file missing' });
      }
    },
  );
}

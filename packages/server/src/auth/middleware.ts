import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { getDb } from '../db/index.js';
import { validateSession } from './sessions.js';

export const SESSION_COOKIE = 'sid';

export async function requireSession(
  request: FastifyRequest,
  reply: FastifyReply,
): Promise<void> {
  const token = request.cookies[SESSION_COOKIE];
  if (!token || !validateSession(getDb(), token)) {
    await reply.code(401).send({ error: 'Unauthorised' });
  }
}

export function registerAuthHooks(app: FastifyInstance): void {
  // Individual routes call requireSession directly — this hook is opt-in per route.
  // A future globalPreHandler could protect all /api/ routes by default.
  app.addHook('onRequest', async (_req, _reply) => {
    // placeholder for future global checks (e.g. CORS)
  });
}

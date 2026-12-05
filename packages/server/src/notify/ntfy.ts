import type { EventRecord } from '@door-unit/shared';
import type { Config } from '@door-unit/shared';
import { readFileSync } from 'node:fs';
import { countBytes } from '../egress/counter.js';

export async function sendNtfy(
  event: EventRecord,
  snapshotPath: string | null,
  config: Config,
): Promise<void> {
  const { ntfy } = config.notify;
  if (!ntfy.enabled) return;

  const topic = process.env[ntfy.topicEnv];
  if (!topic) return;

  const url = `${ntfy.server}/${topic}`;
  const title = `Door: ${event.kind.replace(/_/g, ' ')}`;
  const message = new Date(event.ts).toLocaleString();

  const headers: Record<string, string> = {
    Title: title,
    Message: message,
    Priority: event.kind === 'bell' || event.kind === 'person_unknown' ? 'high' : 'default',
  };

  let body: BodyInit;
  let contentType: string;

  if (snapshotPath) {
    try {
      body = readFileSync(snapshotPath);
      contentType = 'image/jpeg';
      headers['Filename'] = 'snapshot.jpg';
    } catch {
      body = message;
      contentType = 'text/plain';
    }
  } else {
    body = message;
    contentType = 'text/plain';
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': contentType },
    body,
  });

  const sent = typeof body === 'string' ? body.length : (body as Buffer).length;
  countBytes('notify', sent);

  if (!res.ok) {
    throw new Error(`ntfy returned ${res.status}`);
  }
}

import type { EventRecord } from '@door-unit/shared';
import type { Config } from '@door-unit/shared';
import { readFileSync } from 'node:fs';
import { countBytes } from '../egress/counter.js';

export async function sendTelegram(
  event: EventRecord,
  snapshotPath: string | null,
  config: Config,
): Promise<void> {
  if (!config.notify.telegram.enabled) return;

  const botToken = process.env['TELEGRAM_BOT_TOKEN'];
  const chatId = process.env['TELEGRAM_CHAT_ID'];
  if (!botToken || !chatId) return;

  const caption = `Door: ${event.kind.replace(/_/g, ' ')} — ${new Date(event.ts).toLocaleString()}`;
  const baseUrl = `https://api.telegram.org/bot${botToken}`;

  if (snapshotPath) {
    try {
      const photo = readFileSync(snapshotPath);
      const form = new FormData();
      form.append('chat_id', chatId);
      form.append('caption', caption);
      form.append('photo', new Blob([photo], { type: 'image/jpeg' }), 'snapshot.jpg');

      const res = await fetch(`${baseUrl}/sendPhoto`, { method: 'POST', body: form });
      countBytes('notify', photo.length + caption.length);
      if (!res.ok) throw new Error(`Telegram sendPhoto ${res.status}`);
      return;
    } catch { /* fall through to sendMessage */ }
  }

  const res = await fetch(`${baseUrl}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: caption }),
  });
  countBytes('notify', caption.length);
  if (!res.ok) throw new Error(`Telegram sendMessage ${res.status}`);
}

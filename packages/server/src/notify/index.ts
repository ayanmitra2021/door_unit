import type { FastifyBaseLogger } from 'fastify';
import type { Config, EventRecord } from '@door-unit/shared';
import { notifyDecision } from './policy.js';
import { notifyConsoleEvent } from './console.js';
import { sendNtfy } from './ntfy.js';
import { sendTelegram } from './telegram.js';

export async function dispatchNotification(
  event: EventRecord,
  config: Config,
  log: FastifyBaseLogger,
): Promise<string[]> {
  const decision = notifyDecision(event.kind, config);
  const channels: string[] = [];

  if (decision.consoleFeed) {
    try {
      notifyConsoleEvent(event);
      channels.push('console');
    } catch (err) {
      log.warn('[notify] console error: %s', String(err));
    }
  }

  const snapshotPath = event.snapshotPath ?? null;

  if (decision.push) {
    try {
      await sendNtfy(event, snapshotPath, config);
      channels.push('ntfy');
    } catch (err) {
      log.warn('[notify] ntfy error: %s', String(err));
    }

    try {
      await sendTelegram(event, snapshotPath, config);
      channels.push('telegram');
    } catch (err) {
      log.warn('[notify] telegram error: %s', String(err));
    }
  }

  return channels;
}

/** Send an offline alert for the door unit. */
export async function sendOfflineAlert(
  deviceId: string,
  config: Config,
  log: FastifyBaseLogger,
): Promise<void> {
  const fakeEvent: EventRecord = {
    id: `offline-${deviceId}-${Date.now()}`,
    ts: Date.now(),
    deviceId,
    kind: 'motion_only', // used as transport; actual text is in detail
    detail: { alert: 'door_unit_offline' },
    snapshotPath: null,
    ackedAt: null,
    notifiedChannels: [],
  };

  // Always send console and push for offline alert
  try { notifyConsoleEvent({ ...fakeEvent, kind: 'motion_only' }); } catch (err) { log.warn(String(err)); }

  const offlineEvent: EventRecord = { ...fakeEvent };
  try { await sendNtfy(offlineEvent, null, config); } catch (err) { log.warn('[notify] offline ntfy: %s', String(err)); }
  try { await sendTelegram(offlineEvent, null, config); } catch (err) { log.warn('[notify] offline telegram: %s', String(err)); }
}

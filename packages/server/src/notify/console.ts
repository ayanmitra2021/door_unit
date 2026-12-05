import type { EventRecord } from '@door-unit/shared';
import { broadcastToConsole } from '../ws/console.js';

export function notifyConsoleEvent(event: EventRecord): void {
  broadcastToConsole({ t: 'event', event });
}

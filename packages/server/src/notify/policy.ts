import type { Config } from '@door-unit/shared';
import type { EventKind } from '@door-unit/shared';

export interface NotifyDecision {
  consoleFeed: boolean;
  push: boolean;
  sound: boolean;
}

function isQuietHours(quietHours: Config['quietHours']): boolean {
  if (!quietHours.enabled) return false;

  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: quietHours.timezone,
  });
  const timeStr = formatter.format(now); // "HH:MM"

  const [sh, sm] = quietHours.start.split(':').map(Number) as [number, number];
  const [eh, em] = quietHours.end.split(':').map(Number) as [number, number];
  const [ch, cm] = timeStr.split(':').map(Number) as [number, number];

  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const curMin = ch * 60 + cm;

  if (startMin <= endMin) {
    return curMin >= startMin && curMin < endMin;
  }
  // Wraps midnight
  return curMin >= startMin || curMin < endMin;
}

export function notifyDecision(kind: EventKind, config: Config): NotifyDecision {
  const quiet = isQuietHours(config.quietHours);

  switch (kind) {
    case 'bell':
      // Bell always pushes, even during quiet hours
      return { consoleFeed: true, push: true, sound: true };

    case 'person_unknown':
    case 'person_unclear':
      return { consoleFeed: true, push: !quiet, sound: !quiet };

    case 'person_family':
      // Push is off by default; console entry is quiet
      return { consoleFeed: true, push: false, sound: false };

    case 'animal':
    case 'vehicle':
      return { consoleFeed: true, push: false, sound: false };

    case 'motion_only':
      return { consoleFeed: false, push: false, sound: false };

    default:
      return { consoleFeed: true, push: false, sound: false };
  }
}

import { z } from 'zod';

export const EventKindSchema = z.enum([
  'bell',
  'person_family',
  'person_unknown',
  'person_unclear',
  'animal',
  'vehicle',
  'motion_only',
]);

export type EventKind = z.infer<typeof EventKindSchema>;

export const EventRecordSchema = z.object({
  id: z.string(),
  ts: z.number(),
  deviceId: z.string(),
  kind: EventKindSchema,
  detail: z.record(z.unknown()).optional(),
  snapshotPath: z.string().nullable(),
  ackedAt: z.number().nullable(),
  notifiedChannels: z.array(z.string()),
});

export type EventRecord = z.infer<typeof EventRecordSchema>;

export const EgressMeterSchema = z.object({
  monthlyBudgetMB: z.number(),
  usedMB: z.number(),
  pct: z.number(),
  byCategory: z.record(z.number()),
  month: z.string(),
});

export type EgressMeter = z.infer<typeof EgressMeterSchema>;

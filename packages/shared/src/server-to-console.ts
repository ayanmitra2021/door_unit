import { z } from 'zod';
import { EventRecordSchema, EgressMeterSchema } from './events';

const DoorStatusPayloadSchema = z.object({
  online: z.boolean(),
  deviceId: z.string().nullable().optional(),
  fps: z.number().optional(),
  lastFrameTs: z.number().nullable().optional(),
});

const SettingsSummarySchema = z.object({
  fps: z.object({ idle: z.number(), active: z.number() }),
});

const SnapshotStateMsg = z.object({
  t: z.literal('snapshot_state'),
  doorStatus: DoorStatusPayloadSchema,
  events: z.array(EventRecordSchema),
  egress: EgressMeterSchema,
  settingsSummary: SettingsSummarySchema,
});

const EventMsg = z.object({
  t: z.literal('event'),
  event: EventRecordSchema,
});

const DoorStatusMsg = z.object({
  t: z.literal('door_status'),
  online: z.boolean(),
  deviceId: z.string().nullable().optional(),
  fps: z.number().optional(),
  lastFrameTs: z.number().nullable().optional(),
});

const EgressMsg = z.object({
  t: z.literal('egress'),
  monthlyBudgetMB: z.number(),
  usedMB: z.number(),
  pct: z.number(),
  byCategory: z.record(z.number()),
  month: z.string(),
});

const RtcRelayMsg = z.object({
  t: z.literal('rtc'),
  sessionId: z.string(),
  kind: z.enum(['offer', 'ice']),
  data: z.unknown(),
});

export const ServerToConsoleMsg = z.discriminatedUnion('t', [
  SnapshotStateMsg,
  EventMsg,
  DoorStatusMsg,
  EgressMsg,
  RtcRelayMsg,
]);

export type ServerToConsoleMsg = z.infer<typeof ServerToConsoleMsg>;
export type SnapshotStateMsg = z.infer<typeof SnapshotStateMsg>;
export type EventMsg = z.infer<typeof EventMsg>;
export type DoorStatusMsg = z.infer<typeof DoorStatusMsg>;
export type EgressMsg = z.infer<typeof EgressMsg>;
export type RtcRelayMsg = z.infer<typeof RtcRelayMsg>;

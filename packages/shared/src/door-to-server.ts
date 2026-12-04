import { z } from 'zod';

const HelloMsg = z.object({
  t: z.literal('hello'),
  token: z.string(),
  deviceId: z.string().optional(),
  capabilities: z.array(z.string()).optional(),
});

const BellMsg = z.object({
  t: z.literal('bell'),
  ts: z.number(),
  id: z.string().optional(),
});

const StatusMsg = z.object({
  t: z.literal('status'),
  avgEncodeMs: z.number().optional(),
  fps: z.number().optional(),
  uptimeSec: z.number().optional(),
});

const RtcDoorMsg = z.object({
  t: z.literal('rtc'),
  sessionId: z.string(),
  kind: z.enum(['offer', 'ice']),
  data: z.unknown(),
});

const LiveStateMsg = z.object({
  t: z.literal('live_state'),
  sessionId: z.string(),
  state: z.enum(['started', 'ended', 'failed']),
  reason: z.string().optional(),
});

const PingDoorMsg = z.object({
  t: z.literal('ping'),
  ts: z.number().optional(),
});

const PongDoorMsg = z.object({
  t: z.literal('pong_door'),
});

export const DoorToServerMsg = z.discriminatedUnion('t', [
  HelloMsg,
  BellMsg,
  StatusMsg,
  RtcDoorMsg,
  LiveStateMsg,
  PingDoorMsg,
  PongDoorMsg,
]);

export type DoorToServerMsg = z.infer<typeof DoorToServerMsg>;
export type HelloMsg = z.infer<typeof HelloMsg>;
export type BellMsg = z.infer<typeof BellMsg>;
export type StatusMsg = z.infer<typeof StatusMsg>;
export type RtcDoorMsg = z.infer<typeof RtcDoorMsg>;
export type LiveStateMsg = z.infer<typeof LiveStateMsg>;
export type PingDoorMsg = z.infer<typeof PingDoorMsg>;
export type PongDoorMsg = z.infer<typeof PongDoorMsg>;

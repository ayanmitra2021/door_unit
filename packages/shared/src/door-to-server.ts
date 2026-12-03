import { z } from 'zod';

const HelloMsg = z.object({
  t: z.literal('hello'),
  token: z.string(),
  clientVersion: z.string(),
  userAgent: z.string(),
  caps: z.object({
    webrtc: z.boolean(),
    mic: z.boolean(),
    speaker: z.boolean(),
  }),
});

const BellMsg = z.object({
  t: z.literal('bell'),
  id: z.string().uuid(),
  ts: z.number(),
});

const StatusMsg = z.object({
  t: z.literal('status'),
  ts: z.number(),
  fps: z.number(),
  width: z.number().int(),
  height: z.number().int(),
  uptimeSec: z.number(),
  visibility: z.enum(['visible', 'hidden']),
  rtcState: z.string(),
  avgEncodeMs: z.number().optional(),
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
  ts: z.number(),
});

export const DoorToServerMsg = z.discriminatedUnion('t', [
  HelloMsg,
  BellMsg,
  StatusMsg,
  RtcDoorMsg,
  LiveStateMsg,
  PingDoorMsg,
]);

export type DoorToServerMsg = z.infer<typeof DoorToServerMsg>;
export type HelloMsg = z.infer<typeof HelloMsg>;
export type BellMsg = z.infer<typeof BellMsg>;
export type StatusMsg = z.infer<typeof StatusMsg>;
export type RtcDoorMsg = z.infer<typeof RtcDoorMsg>;
export type LiveStateMsg = z.infer<typeof LiveStateMsg>;
export type PingDoorMsg = z.infer<typeof PingDoorMsg>;

import { z } from 'zod';

const LiveRequestMsg = z.object({
  t: z.literal('live_request'),
});

const LiveEndMsg = z.object({
  t: z.literal('live_end'),
  sessionId: z.string(),
});

const RtcConsoleMsg = z.object({
  t: z.literal('rtc'),
  sessionId: z.string(),
  kind: z.enum(['answer', 'ice']),
  data: z.unknown(),
});

const AckMsg = z.object({
  t: z.literal('ack'),
  eventId: z.string(),
});

const PingConsoleMsg = z.object({
  t: z.literal('ping'),
  ts: z.number(),
});

export const ConsoleToServerMsg = z.discriminatedUnion('t', [
  LiveRequestMsg,
  LiveEndMsg,
  RtcConsoleMsg,
  AckMsg,
  PingConsoleMsg,
]);

export type ConsoleToServerMsg = z.infer<typeof ConsoleToServerMsg>;
export type LiveRequestMsg = z.infer<typeof LiveRequestMsg>;
export type LiveEndMsg = z.infer<typeof LiveEndMsg>;
export type RtcConsoleMsg = z.infer<typeof RtcConsoleMsg>;
export type AckMsg = z.infer<typeof AckMsg>;
export type PingConsoleMsg = z.infer<typeof PingConsoleMsg>;

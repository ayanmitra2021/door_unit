import { z } from 'zod';
import { DoorConfigSchema } from './config';

const IceServerSchema = z.object({
  urls: z.array(z.string()),
  username: z.string().optional(),
  credential: z.string().optional(),
});

const WelcomeMsg = z.object({
  t: z.literal('welcome'),
  deviceId: z.string(),
  config: DoorConfigSchema,
});

const ConfigMsg = z.object({
  t: z.literal('config'),
  fps: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  quality: z.number().min(0).max(1),
  gate: z.string(),
  facingMode: z.enum(['user', 'environment']),
});

const PingMsg = z.object({
  t: z.literal('ping'),
});

const StartLiveMsg = z.object({
  t: z.literal('start_live'),
  sessionId: z.string(),
  iceServers: z.array(IceServerSchema),
});

const StopLiveMsg = z.object({
  t: z.literal('stop_live'),
  sessionId: z.string(),
});

const RtcServerMsg = z.object({
  t: z.literal('rtc'),
  sessionId: z.string(),
  kind: z.enum(['answer', 'ice']),
  data: z.unknown(),
});

const BellAckMsg = z.object({
  t: z.literal('bell_ack'),
  ts: z.number(),
});

const RejectMsg = z.object({
  t: z.literal('reject'),
  reason: z.string(),
});

export const ServerToDoorMsg = z.discriminatedUnion('t', [
  WelcomeMsg,
  ConfigMsg,
  PingMsg,
  StartLiveMsg,
  StopLiveMsg,
  RtcServerMsg,
  BellAckMsg,
  RejectMsg,
]);

export type ServerToDoorMsg = z.infer<typeof ServerToDoorMsg>;
export type WelcomeMsg = z.infer<typeof WelcomeMsg>;
export type ConfigMsg = z.infer<typeof ConfigMsg>;
export type PingMsg = z.infer<typeof PingMsg>;
export type StartLiveMsg = z.infer<typeof StartLiveMsg>;
export type StopLiveMsg = z.infer<typeof StopLiveMsg>;
export type RtcServerMsg = z.infer<typeof RtcServerMsg>;
export type BellAckMsg = z.infer<typeof BellAckMsg>;
export type RejectMsg = z.infer<typeof RejectMsg>;

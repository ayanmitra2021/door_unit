import { z } from 'zod';

const IgnoreRegionSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  w: z.number().min(0).max(1),
  h: z.number().min(0).max(1),
});

export const ConfigSchema = z.object({
  capture: z
    .object({
      width: z.number().int().positive().default(320),
      height: z.number().int().positive().default(240),
      quality: z.number().min(0).max(1).default(0.6),
      facingMode: z.enum(['user', 'environment']).default('user'),
    })
    .default({}),
  fps: z
    .object({
      idle: z.number().int().positive().default(1),
      active: z.number().int().positive().default(4),
    })
    .default({}),
  gate: z.string().default('always'),
  motion: z
    .object({
      pixelDiff: z.number().int().min(0).max(255).default(18),
      minAreaPct: z.number().min(0).max(100).default(1.5),
      maxAreaPct: z.number().min(0).max(100).default(70),
      consecutiveFrames: z.number().int().positive().default(2),
      bgAlpha: z.number().min(0).max(1).default(0.05),
      quietMs: z.number().int().nonnegative().default(5000),
      ignoreRegions: z.array(IgnoreRegionSchema).default([]),
    })
    .default({}),
  analysis: z
    .object({
      windowMs: z.number().int().positive().default(4000),
      personMinFrames: z.number().int().positive().default(2),
    })
    .default({}),
  detector: z
    .object({
      model: z.string().default(''),
      inputSize: z.number().int().positive().default(320),
      personThreshold: z.number().min(0).max(1).default(0.5),
      personStrongThreshold: z.number().min(0).max(1).default(0.75),
      animalClasses: z
        .array(z.string())
        .default(['cat', 'dog', 'bird', 'horse', 'cow', 'sheep']),
      vehicleClasses: z
        .array(z.string())
        .default(['car', 'motorcycle', 'bus', 'truck', 'bicycle']),
    })
    .default({}),
  faces: z
    .object({
      enabled: z.boolean().default(false),
      matchThreshold: z.number().min(0).max(1).nullable().default(null),
      minVotes: z.number().int().positive().default(2),
      deleteEnrollmentPhotos: z.boolean().default(true),
    })
    .default({}),
  inference: z
    .object({
      idleUnloadSec: z.number().int().nonnegative().default(120),
      threads: z.number().int().positive().default(1),
    })
    .default({}),
  cooldown: z
    .object({
      sec: z.number().int().nonnegative().default(90),
    })
    .default({}),
  bell: z
    .object({
      debounceSec: z.number().int().nonnegative().default(3),
    })
    .default({}),
  quietHours: z
    .object({
      enabled: z.boolean().default(false),
      start: z.string().default('23:00'),
      end: z.string().default('06:00'),
      timezone: z.string().default('Asia/Kolkata'),
    })
    .default({}),
  offlineAfterSec: z.number().int().positive().default(120),
  live: z
    .object({
      maxMinutes: z.number().int().positive().default(10),
      stunUrls: z.array(z.string()).default(['stun:stun.l.google.com:19302']),
      turn: z
        .object({
          enabled: z.boolean().default(false),
        })
        .default({}),
    })
    .default({}),
  retention: z
    .object({
      days: z.number().int().positive().default(14),
      maxDiskMB: z.number().int().positive().default(5000),
    })
    .default({}),
  egress: z
    .object({
      source: z.enum(['app', 'proc']).default('app'),
      monthlyBudgetMB: z.number().int().positive().default(1024),
      warnPct: z.number().int().min(0).max(100).default(60),
      disableRelayPct: z.number().int().min(0).max(100).default(85),
      essentialOnlyPct: z.number().int().min(0).max(100).default(95),
      overheadFactor: z.number().positive().default(1.15),
    })
    .default({}),
  notify: z
    .object({
      ntfy: z
        .object({
          enabled: z.boolean().default(true),
          server: z.string().default('https://ntfy.sh'),
          topicEnv: z.string().default('NTFY_TOPIC'),
        })
        .default({}),
      telegram: z
        .object({
          enabled: z.boolean().default(false),
        })
        .default({}),
    })
    .default({}),
});

export type Config = z.infer<typeof ConfigSchema>;

export const DoorConfigSchema = z.object({
  fps: z.number().int().positive(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  quality: z.number().min(0).max(1),
  gate: z.string(),
  facingMode: z.enum(['user', 'environment']),
});

export type DoorConfig = z.infer<typeof DoorConfigSchema>;

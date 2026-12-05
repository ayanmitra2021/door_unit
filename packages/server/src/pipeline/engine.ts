import { randomUUID } from 'node:crypto';
import type { FastifyBaseLogger } from 'fastify';
import type Database from 'better-sqlite3';
import type { Config, EventRecord } from '@door-unit/shared';
import type { EventKind } from '@door-unit/shared';
import { insertEvent } from '../db/queries/events.js';
import { saveSnapshot } from './snapshots.js';
import { dispatchNotification } from '../notify/index.js';

export type EngineState = 'IDLE' | 'ANALYZING' | 'COOLDOWN';

export interface Detection {
  label: string;
  score: number;
  box?: { x: number; y: number; w: number; h: number };
  faceVisible?: boolean;
}

/** Called by inference worker (Phase 5). Stub returns [] until wired in. */
export type InferFn = (jpeg: Buffer) => Promise<Detection[]>;

interface AnalysisFrame {
  jpeg: Buffer;
  detections: Detection[];
  ts: number;
}

interface CooldownEntry {
  kind: EventKind;
  expiresAt: number;
}

function decideKind(frames: AnalysisFrame[], config: Config): { kind: EventKind; best: AnalysisFrame } {
  const lastFrame = frames[frames.length - 1];
  const firstFrame = frames[0];
  if (!firstFrame) throw new Error('decideKind called with empty frames');
  const best: AnalysisFrame = lastFrame ?? firstFrame;

  // Count person detections across frames
  let personFrames = 0;
  let bestPersonScore = 0;
  let bestAnimalScore = 0;
  let bestVehicleScore = 0;
  let bestFrame: AnalysisFrame = firstFrame;

  for (const f of frames) {
    for (const d of f.detections) {
      if (d.label === 'person') {
        if (d.score > bestPersonScore) {
          bestPersonScore = d.score;
          bestFrame = f;
        }
        if (d.score >= config.detector.personThreshold) personFrames++;
      }
      if (config.detector.animalClasses.includes(d.label)) {
        if (d.score > bestAnimalScore) bestAnimalScore = d.score;
      }
      if (config.detector.vehicleClasses.includes(d.label)) {
        if (d.score > bestVehicleScore) bestVehicleScore = d.score;
      }
    }
  }

  // Strong single-frame person detection
  if (bestPersonScore >= config.detector.personStrongThreshold) {
    return { kind: 'person_unknown', best: bestFrame };
  }

  // Multi-frame person detection
  if (personFrames >= config.analysis.personMinFrames) {
    return { kind: 'person_unknown', best: bestFrame };
  }

  if (bestAnimalScore >= config.detector.personThreshold) {
    return { kind: 'animal', best: best };
  }

  if (bestVehicleScore >= config.detector.personThreshold) {
    return { kind: 'vehicle', best: best };
  }

  return { kind: 'motion_only', best: best };
}

export class EventEngine {
  private state: EngineState = 'IDLE';
  private analysisFrames: AnalysisFrame[] = [];
  private analysisStartTs = 0;
  private cooldowns: CooldownEntry[] = [];
  private lastMotionTs = 0;
  private bellDebounceTs = 0;

  constructor(
    private readonly config: Config,
    private readonly db: Database.Database,
    private readonly log: FastifyBaseLogger,
    private readonly infer: InferFn,
    private readonly sendDoorConfig: (fps: number) => void,
  ) {}

  async onFrame(jpeg: Buffer, ts: number): Promise<void> {
    this.lastMotionTs = ts;

    if (this.state === 'IDLE') return;

    if (this.state === 'ANALYZING') {
      const detections = await this.infer(jpeg).catch(() => [] as Detection[]);
      this.analysisFrames.push({ jpeg, detections, ts });

      if (ts - this.analysisStartTs >= this.config.analysis.windowMs) {
        await this.finishAnalysis();
      }
    }
  }

  onMotionStart(): void {
    if (this.state !== 'IDLE') return;
    this.state = 'ANALYZING';
    this.analysisFrames = [];
    this.analysisStartTs = Date.now();
    this.sendDoorConfig(this.config.fps.active);
    this.log.info('[engine] IDLE → ANALYZING');
  }

  onMotionEnd(): void {
    if (this.state === 'ANALYZING' && this.analysisFrames.length > 0) {
      void this.finishAnalysis();
    }
  }

  private async finishAnalysis(): Promise<void> {
    this.state = 'COOLDOWN';
    this.sendDoorConfig(this.config.fps.idle);
    this.log.info('[engine] ANALYZING → COOLDOWN');

    const { kind, best } = decideKind(this.analysisFrames, this.config);
    this.analysisFrames = [];

    if (this.isSuppressed(kind)) {
      this.log.info('[engine] suppressed by cooldown: %s', kind);
      return;
    }

    await this.createEvent(kind, best.jpeg, best.ts, {});

    this.addCooldown(kind);
    this.scheduleCooldownExit();
  }

  private isSuppressed(kind: EventKind): boolean {
    const now = Date.now();
    for (const entry of this.cooldowns) {
      if (entry.expiresAt < now) continue;
      if (entry.kind === kind) return true;
      // person_family never suppresses person_unknown/unclear
      if (entry.kind === 'person_family' && (kind === 'person_unknown' || kind === 'person_unclear')) {
        return false;
      }
    }
    return false;
  }

  private addCooldown(kind: EventKind): void {
    const expiresAt = Date.now() + this.config.cooldown.sec * 1000;
    this.cooldowns = this.cooldowns.filter((e) => e.kind !== kind);
    this.cooldowns.push({ kind, expiresAt });
  }

  private scheduleCooldownExit(): void {
    setTimeout(() => {
      if (this.state === 'COOLDOWN' && Date.now() - this.lastMotionTs > this.config.motion.quietMs) {
        this.state = 'IDLE';
        this.log.info('[engine] COOLDOWN → IDLE');
      }
    }, this.config.motion.quietMs + 100);
  }

  async onBell(deviceId: string, ts: number): Promise<void> {
    const now = Date.now();
    if (now - this.bellDebounceTs < this.config.bell.debounceSec * 1000) {
      this.log.debug('[engine] bell debounced');
      return;
    }
    this.bellDebounceTs = now;
    this.log.info('[engine] bell event from %s', deviceId);
    await this.createEvent('bell', null, ts, { deviceId });
  }

  private async createEvent(
    kind: EventKind,
    jpeg: Buffer | null,
    ts: number,
    detail: Record<string, unknown>,
  ): Promise<void> {
    const id = randomUUID();
    let snapshotPath: string | null = null;

    if (jpeg) {
      try {
        snapshotPath = await saveSnapshot(id, jpeg);
      } catch (err) {
        this.log.warn('[engine] snapshot save failed: %s', String(err));
      }
    }

    const event: EventRecord = {
      id,
      ts,
      deviceId: (detail['deviceId'] as string) ?? 'unknown',
      kind,
      detail,
      snapshotPath,
      ackedAt: null,
      notifiedChannels: [],
    };

    insertEvent(this.db, {
      id,
      ts,
      device_id: event.deviceId,
      kind,
      detail: Object.keys(detail).length > 0 ? JSON.stringify(detail) : null,
      snapshot_path: snapshotPath,
    });

    const channels = await dispatchNotification(event, this.config, this.log);

    if (channels.length > 0) {
      this.db
        .prepare('UPDATE events SET notified_channels = ? WHERE id = ?')
        .run(JSON.stringify(channels), id);
    }

    this.log.info('[engine] event %s kind=%s channels=%j', id, kind, channels);
  }

  get currentState(): EngineState {
    return this.state;
  }
}

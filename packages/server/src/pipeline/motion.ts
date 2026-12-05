import sharp from 'sharp';
import type { Config } from '@door-unit/shared';

export interface MotionResult {
  moving: boolean;
  changedPct: number;
  background: Float32Array;
}

export interface MotionUpdate {
  started: boolean;
  ended: boolean;
  moving: boolean;
}

/** Decode JPEG, resize to 64×48 grayscale, return raw pixel bytes. */
async function decodeToGray(jpeg: Buffer): Promise<{ pixels: Uint8Array; width: number; height: number }> {
  const W = 64;
  const H = 48;
  const pixels = await sharp(jpeg)
    .resize(W, H, { fit: 'fill' })
    .grayscale()
    .raw()
    .toBuffer();
  return { pixels: new Uint8Array(pixels), width: W, height: H };
}

/** Process a single frame against a background model. */
export async function processFrame(
  jpeg: Buffer,
  background: Float32Array | null,
  config: Pick<Config['motion'], 'pixelDiff' | 'maxAreaPct' | 'bgAlpha' | 'ignoreRegions'>,
): Promise<MotionResult> {
  const { pixels, width, height } = await decodeToGray(jpeg);
  const total = width * height;

  const bg: Float32Array = background ?? new Float32Array(pixels);

  let changedCount = 0;
  for (let i = 0; i < total; i++) {
    const diff = Math.abs((pixels[i] ?? 0) - (bg[i] ?? 0));
    changedCount += diff > config.pixelDiff ? 1 : 0;
  }

  // Apply ignore regions: zero out diffs in those rectangles
  if (config.ignoreRegions.length > 0) {
    for (const region of config.ignoreRegions) {
      const x0 = Math.round(region.x * width);
      const y0 = Math.round(region.y * height);
      const x1 = Math.round((region.x + region.w) * width);
      const y1 = Math.round((region.y + region.h) * height);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * width + x;
          if (Math.abs((pixels[i] ?? 0) - (bg[i] ?? 0)) > config.pixelDiff) changedCount--;
        }
      }
    }
  }

  changedCount = Math.max(0, changedCount);
  const changedPct = (changedCount / total) * 100;

  // Sudden brightness change (>70% area) → not motion, just lighting
  const isBrightnessFlood = changedPct > config.maxAreaPct;

  // Update background via EMA
  const alpha = config.bgAlpha;
  const newBg = new Float32Array(total);
  for (let i = 0; i < total; i++) {
    const bgVal = bg[i] ?? 0;
    const pxVal = pixels[i] ?? 0;
    newBg[i] = bgVal + alpha * (pxVal - bgVal);
  }

  return {
    moving: !isBrightnessFlood && changedPct > 0,
    changedPct,
    background: newBg,
  };
}

/** Stateful motion detector — tracks consecutive frames and quiet period. */
export class MotionDetector {
  private background: Float32Array | null = null;
  private consecutiveMoving = 0;
  private consecutiveStill = 0;
  private _moving = false;
  private lastMotionTs = 0;

  constructor(private readonly config: Config['motion']) {}

  async update(jpeg: Buffer): Promise<MotionUpdate> {
    const result = await processFrame(jpeg, this.background, this.config);
    this.background = result.background;

    const wasMoving = this._moving;

    if (result.moving && result.changedPct >= this.config.minAreaPct) {
      this.consecutiveMoving++;
      this.consecutiveStill = 0;
      this.lastMotionTs = Date.now();
    } else {
      this.consecutiveMoving = 0;
      this.consecutiveStill++;
    }

    // Trigger motion start after consecutiveFrames threshold
    if (!this._moving && this.consecutiveMoving >= this.config.consecutiveFrames) {
      this._moving = true;
    }

    // Reset after quietMs of no motion
    if (this._moving && Date.now() - this.lastMotionTs > this.config.quietMs) {
      this._moving = false;
      this.consecutiveMoving = 0;
    }

    const started = !wasMoving && this._moving;
    const ended = wasMoving && !this._moving;

    return { started, ended, moving: this._moving };
  }

  resetBackground(): void {
    this.background = null;
  }

  get isMoving(): boolean {
    return this._moving;
  }
}

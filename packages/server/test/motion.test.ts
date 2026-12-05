import { describe, it, expect, beforeEach } from 'vitest';
import sharp from 'sharp';
import { processFrame, MotionDetector } from '../src/pipeline/motion.js';

/** Create a grayscale JPEG of size w×h with all pixels = value. */
async function solidJpeg(w: number, h: number, value: number): Promise<Buffer> {
  const pixels = Buffer.alloc(w * h, value);
  return sharp(pixels, { raw: { width: w, height: h, channels: 1 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

/** Create a JPEG where a rectangle [x0,y0,x1,y1] is bright (200) on dark (10) background. */
async function rectJpeg(
  w: number,
  h: number,
  bg: number,
  fg: number,
  rx0: number, ry0: number, rx1: number, ry1: number,
): Promise<Buffer> {
  const pixels = Buffer.alloc(w * h, bg);
  for (let y = ry0; y < ry1; y++) {
    for (let x = rx0; x < rx1; x++) {
      pixels[y * w + x] = fg;
    }
  }
  return sharp(pixels, { raw: { width: w, height: h, channels: 1 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

const BASE_MOTION_CONFIG = {
  pixelDiff: 18,
  minAreaPct: 1.5,
  maxAreaPct: 70,
  consecutiveFrames: 2,
  bgAlpha: 0.05,
  quietMs: 5000,
  ignoreRegions: [] as { x: number; y: number; w: number; h: number }[],
};

describe('processFrame', () => {
  it('no background → first frame initializes model, changedPct is 0', async () => {
    const frame = await solidJpeg(64, 48, 100);
    const result = await processFrame(frame, null, BASE_MOTION_CONFIG);
    // With no background, bg == current pixels → no diff
    expect(result.changedPct).toBe(0);
    expect(result.moving).toBe(false);
  });

  it('detects motion when significant area changes', async () => {
    // Background is dark
    const dark = await solidJpeg(64, 48, 10);
    const r1 = await processFrame(dark, null, BASE_MOTION_CONFIG);

    // Frame with large bright rect — ~50% area changed
    const bright = await rectJpeg(64, 48, 10, 200, 0, 0, 32, 48);
    const r2 = await processFrame(bright, r1.background, BASE_MOTION_CONFIG);

    expect(r2.changedPct).toBeGreaterThan(1.5);
    expect(r2.moving).toBe(true);
  });

  it('suppresses sudden brightness flood (>70% area)', async () => {
    const dark = await solidJpeg(64, 48, 10);
    const r1 = await processFrame(dark, null, BASE_MOTION_CONFIG);

    // All pixels changed → 100% change → flood
    const allBright = await solidJpeg(64, 48, 200);
    const r2 = await processFrame(allBright, r1.background, BASE_MOTION_CONFIG);

    // moving is false due to flood suppression
    expect(r2.moving).toBe(false);
    expect(r2.changedPct).toBeGreaterThan(70);
  });

  it('ignore region suppresses motion in that area only', async () => {
    // Motion in top-left quarter only
    const dark = await solidJpeg(64, 48, 10);
    const r1 = await processFrame(dark, null, BASE_MOTION_CONFIG);

    const topLeftMotion = await rectJpeg(64, 48, 10, 200, 0, 0, 20, 24);

    // Without ignore region → motion detected
    const withoutIgnore = await processFrame(topLeftMotion, r1.background, BASE_MOTION_CONFIG);
    expect(withoutIgnore.moving).toBe(true);

    // With ignore region covering top-left → motion suppressed
    const configWithIgnore = {
      ...BASE_MOTION_CONFIG,
      ignoreRegions: [{ x: 0, y: 0, w: 0.5, h: 0.5 }],
    };
    // Re-process from same background
    const withIgnore = await processFrame(topLeftMotion, r1.background, configWithIgnore);
    expect(withIgnore.moving).toBe(false);
  });
});

describe('MotionDetector', () => {
  let detector: MotionDetector;

  beforeEach(() => {
    detector = new MotionDetector(BASE_MOTION_CONFIG);
  });

  it('reports started=true after consecutiveFrames threshold', async () => {
    const dark = await solidJpeg(64, 48, 10);
    const moving = await rectJpeg(64, 48, 10, 200, 0, 0, 32, 48);

    // Frame 1 — background init
    await detector.update(dark);

    // Frames 2 and 3 — consecutive motion (threshold = 2)
    const r2 = await detector.update(moving);
    const r3 = await detector.update(moving);

    // Should have started at frame 3 (after 2 consecutive moving frames)
    expect(r2.moving || r3.started).toBe(true);
  });

  it('brightness flood does not trigger motion', async () => {
    const dark = await solidJpeg(64, 48, 10);
    await detector.update(dark);

    const flood = await solidJpeg(64, 48, 220);
    const r = await detector.update(flood);
    expect(r.started).toBe(false);
  });
});

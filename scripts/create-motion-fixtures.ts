/**
 * Creates a sequence of real JPEG files that simulate a person walking
 * into frame, holding, and walking out. Uses sharp.
 *
 * Output: fixtures/motion/  (30 frames)
 *   frame001–010 : static scene  (no motion)
 *   frame011–020 : moving block  (motion)
 *   frame021–030 : static again  (no motion)
 */

import sharp from 'sharp';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(root, 'fixtures', 'motion');
mkdirSync(outDir, { recursive: true });

const W = 320;
const H = 240;

/** Create a raw RGB pixel buffer for one frame. */
function makeFrame(motionX: number | null): Buffer {
  const buf = Buffer.alloc(W * H * 3);

  // Dark background (value 20)
  buf.fill(20);

  // Static foreground: a fixed light-grey rectangle simulating a door frame
  for (let y = 60; y < 180; y++) {
    for (let x = 100; x < 220; x++) {
      const idx = (y * W + x) * 3;
      buf[idx] = 60; buf[idx + 1] = 60; buf[idx + 2] = 60;
    }
  }

  // Moving "person" block (bright, 60×80 px) at given X, vertically centred
  if (motionX !== null) {
    const bx = Math.max(0, Math.min(W - 60, motionX));
    for (let y = 80; y < 160; y++) {
      for (let x = bx; x < bx + 60; x++) {
        const idx = (y * W + x) * 3;
        buf[idx] = 200; buf[idx + 1] = 180; buf[idx + 2] = 160;
      }
    }
  }

  return buf;
}

const frames: { name: string; motionX: number | null }[] = [];

// 10 static frames
for (let i = 1; i <= 10; i++) {
  frames.push({ name: `frame${String(i).padStart(3, '0')}.jpg`, motionX: null });
}
// 10 motion frames — block sweeps from x=10 to x=250
for (let i = 1; i <= 10; i++) {
  const x = 10 + (i - 1) * 24;
  frames.push({ name: `frame${String(i + 10).padStart(3, '0')}.jpg`, motionX: x });
}
// 10 static frames
for (let i = 1; i <= 10; i++) {
  frames.push({ name: `frame${String(i + 20).padStart(3, '0')}.jpg`, motionX: null });
}

let count = 0;
for (const { name, motionX } of frames) {
  const pixels = makeFrame(motionX);
  const jpeg = await sharp(pixels, { raw: { width: W, height: H, channels: 3 } })
    .jpeg({ quality: 80 })
    .toBuffer();
  writeFileSync(join(outDir, name), jpeg);
  count++;
}

console.log(`Created ${count} motion-fixture frames in fixtures/motion/`);
console.log('  frame001-010: static (no motion)');
console.log('  frame011-020: moving block (motion should be detected)');
console.log('  frame021-030: static again (motion should end)');

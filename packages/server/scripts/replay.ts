#!/usr/bin/env tsx
/**
 * Replay harness: feeds JPEG frames from a fixture directory through the
 * motion + event pipeline. Accepts an optional labels JSON file for accuracy
 * reporting.
 *
 * Usage:
 *   npm run replay -- --fixtures <dir> [--labels <labels.json>]
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { loadConfig } from '../src/config.js';
import { MotionDetector } from '../src/pipeline/motion.js';

const args = process.argv.slice(2);
const fixturesIdx = args.indexOf('--fixtures');
const labelsIdx = args.indexOf('--labels');

if (fixturesIdx === -1 || !args[fixturesIdx + 1]) {
  console.error('Usage: replay --fixtures <dir> [--labels <labels.json>]');
  process.exit(1);
}

const fixturesDir = args[fixturesIdx + 1] as string;
const labelsFile = labelsIdx !== -1 ? (args[labelsIdx + 1] ?? null) : null;

type LabelMap = Record<string, string>;
let labels: LabelMap = {};
if (labelsFile != null) {
  const raw = await readFile(labelsFile, 'utf8');
  labels = JSON.parse(raw) as LabelMap;
}

const config = loadConfig();
const detector = new MotionDetector(config.motion);

const files = (await readdir(fixturesDir))
  .filter((f) => f.endsWith('.jpg') || f.endsWith('.jpeg'))
  .sort();

if (files.length === 0) {
  console.error('No JPEG files found in', fixturesDir);
  process.exit(1);
}

// confusion: expected → decided → count
const confusion: Record<string, Record<string, number>> = {};
function inc(expected: string, decided: string): void {
  confusion[expected] ??= {};
  confusion[expected][decided] = (confusion[expected][decided] ?? 0) + 1;
}

let totalMs = 0;
const timings: number[] = [];
let skipped = 0;

for (const filename of files) {
  const path = join(fixturesDir, filename);
  const jpeg = await readFile(path);

  const t0 = performance.now();
  let update: Awaited<ReturnType<typeof detector.update>>;
  try {
    update = await detector.update(jpeg);
  } catch (err) {
    const elapsed = performance.now() - t0;
    console.log(`${filename.padEnd(40)} SKIPPED (${(err as Error).message.split('\n')[0]})`);
    skipped++;
    void elapsed; // don't count corrupt frames in timing
    continue;
  }
  const elapsed = performance.now() - t0;
  timings.push(elapsed);
  totalMs += elapsed;

  const decided = update.moving ? 'motion' : 'no_motion';
  const expected = labels[filename] ?? 'unknown';

  if (expected !== 'unknown') inc(expected, decided);

  console.log(
    `${filename.padEnd(40)} motion=${String(update.moving).padEnd(5)} ` +
    `started=${String(update.started).padEnd(5)} ` +
    `elapsed=${elapsed.toFixed(1)} ms` +
    (expected !== 'unknown' ? `  expected=${expected}` : ''),
  );
}

timings.sort((a, b) => a - b);
const p50 = timings[Math.floor(timings.length * 0.5)] ?? 0;
const p95 = timings[Math.floor(timings.length * 0.95)] ?? 0;

console.log('\n--- Timing ---');
console.log(`Frames: ${timings.length}  Skipped: ${skipped}  Total: ${totalMs.toFixed(0)} ms`);
console.log(`p50: ${p50.toFixed(1)} ms  p95: ${p95.toFixed(1)} ms`);

if (Object.keys(confusion).length > 0) {
  console.log('\n--- Confusion Table ---');
  const allDecided = [...new Set(Object.values(confusion).flatMap(Object.keys))];
  const header = ['expected \\ decided', ...allDecided].map((h) => h.padEnd(14)).join(' ');
  console.log(header);
  for (const [exp, row] of Object.entries(confusion)) {
    const cols = [exp, ...allDecided.map((d) => String(row[d] ?? 0))];
    console.log(cols.map((c) => c.padEnd(14)).join(' '));
  }
}

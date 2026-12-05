import 'dotenv/config';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { buildFrame } from '@door-unit/shared';

const args = process.argv.slice(2);
const fixturesIdx = args.indexOf('--fixtures');
const fixturesDir = fixturesIdx !== -1 ? args[fixturesIdx + 1] : undefined;
const urlArg = args.find((a) => a.startsWith('--url='));
const serverUrl = urlArg ? urlArg.slice(6) : 'ws://localhost:8080/ws/door';

let jpegFiles: string[] = [];
if (fixturesDir) {
  const files = readdirSync(fixturesDir)
    .filter((f) => /\.(jpg|jpeg)$/i.test(f))
    .sort();
  jpegFiles = files.map((f) => join(fixturesDir, f));
  if (jpegFiles.length === 0) {
    process.stderr.write(`[fake-door] no JPEG files found in ${fixturesDir}\n`);
    process.exit(1);
  }
  console.log(`[fake-door] loaded ${jpegFiles.length} frames from ${fixturesDir}`);
} else {
  console.log('[fake-door] no --fixtures dir, using synthetic frames');
}

// Minimal JFIF-skeleton JPEG bytes (not a real image, Phase 1 only)
const SYNTHETIC_JPEG = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
  0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

const ws = new WebSocket(serverUrl);
let seq = 0;
let frameIdx = 0;
let timer: ReturnType<typeof setInterval> | undefined;

ws.addEventListener('open', () => {
  console.log(`[fake-door] connected → ${serverUrl}`);
  ws.send(
    JSON.stringify({
      t: 'hello',
      token: 'dev-stub-token',
      deviceId: 'fake-door-dev',
      capabilities: ['jpeg'],
    }),
  );

  timer = setInterval(() => {
    let jpeg: Buffer;
    if (jpegFiles.length > 0) {
      const path = jpegFiles[frameIdx % jpegFiles.length]!;
      jpeg = readFileSync(path);
      frameIdx++;
    } else {
      jpeg = SYNTHETIC_JPEG;
    }

    const frame = buildFrame(seq++, Date.now(), new Uint8Array(jpeg));
    ws.send(frame);
    console.log(`[fake-door] frame #${seq} sent (${frame.byteLength} bytes)`);
  }, 1000);
});

ws.addEventListener('message', (event) => {
  if (typeof event.data === 'string') {
    try {
      const msg = JSON.parse(event.data) as { t?: string };
      if (msg.t === 'ping') {
        ws.send(JSON.stringify({ t: 'pong_door' }));
        return;
      }
      console.log(`[fake-door] received: t=${msg.t ?? '?'}`);
    } catch {
      // ignore malformed
    }
  }
});

ws.addEventListener('close', () => {
  console.log('[fake-door] disconnected');
  if (timer !== undefined) clearInterval(timer);
});

ws.addEventListener('error', () => {
  process.stderr.write('[fake-door] WebSocket error — is the server running?\n');
  if (timer !== undefined) clearInterval(timer);
  process.exit(1);
});

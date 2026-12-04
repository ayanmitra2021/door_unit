import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const outDir = join(root, 'fixtures', 'sample');
const COUNT = 10;

mkdirSync(outDir, { recursive: true });

for (let i = 1; i <= COUNT; i++) {
  // Minimal JFIF skeleton: SOI + APP0 header + EOI
  // Not a real decodable image; just valid JPEG frame markers for Phase 1 pipeline testing
  const buf = Buffer.alloc(32, 0x80);
  buf[0] = 0xff; buf[1] = 0xd8;        // SOI
  buf[2] = 0xff; buf[3] = 0xe0;        // APP0 marker
  buf[4] = 0x00; buf[5] = 0x10;        // APP0 length = 16
  buf[6] = 0x4a; buf[7] = 0x46; buf[8] = 0x49; buf[9] = 0x46; buf[10] = 0x00; // "JFIF\0"
  buf[11] = 0x01; buf[12] = 0x01;      // version 1.1
  buf[13] = 0x00;                      // pixel aspect ratio = no units
  buf[14] = 0x00; buf[15] = 0x01;      // X density = 1
  buf[16] = 0x00; buf[17] = 0x01;      // Y density = 1
  buf[18] = 0x00; buf[19] = 0x00;      // no thumbnail
  buf[30] = 0xff; buf[31] = 0xd9;      // EOI
  const filename = join(outDir, `frame${String(i).padStart(3, '0')}.jpg`);
  writeFileSync(filename, buf);
}

console.log(`Created ${COUNT} synthetic fixture frames in fixtures/sample/`);

/**
 * Seeds the dev database with the hardcoded fake-door token
 * ('dev-stub-token') so that `npm run fake-door` can authenticate.
 *
 * Run once after creating the .data directory:
 *   npx tsx scripts/seed-dev-token.ts
 *
 * Safe to re-run — uses INSERT OR IGNORE.
 */

import 'dotenv/config';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { openDb } from '../packages/server/src/db/index.js';

const DEV_TOKEN = 'dev-stub-token';
const DEV_DEVICE_ID = 'fake-door-dev';

function sha256hex(s: string): string {
  return createHash('sha256').update(s).digest('hex');
}

const dataDir = process.env['DATA_DIR'] ?? './.data';
const db = openDb(join(dataDir, 'door-unit.db'));

db.prepare(
  `INSERT OR IGNORE INTO devices (id, token_hash, capabilities, created_at)
   VALUES (?, ?, ?, ?)`,
).run(DEV_DEVICE_ID, sha256hex(DEV_TOKEN), JSON.stringify(['jpeg']), Date.now());

console.log(`Dev token seeded:`);
console.log(`  device_id : ${DEV_DEVICE_ID}`);
console.log(`  token     : ${DEV_TOKEN}`);
console.log(`  db        : ${join(dataDir, 'door-unit.db')}`);

import type Database from 'better-sqlite3';

const TTL_MS = 10 * 60 * 1000; // 10 minutes

export function insertPairingCode(db: Database.Database, codeHash: string): void {
  const now = Date.now();
  db.prepare(
    'INSERT INTO pairing_codes (code_hash, created_at, expires_at, used) VALUES (?, ?, ?, 0)',
  ).run(codeHash, now, now + TTL_MS);
}

export function redeemPairingCode(db: Database.Database, codeHash: string): boolean {
  const now = Date.now();
  const result = db
    .prepare(
      'UPDATE pairing_codes SET used = 1 WHERE code_hash = ? AND used = 0 AND expires_at > ?',
    )
    .run(codeHash, now);
  return result.changes === 1;
}

export function purgeExpiredCodes(db: Database.Database): void {
  db.prepare('DELETE FROM pairing_codes WHERE expires_at <= ? OR used = 1').run(Date.now());
}

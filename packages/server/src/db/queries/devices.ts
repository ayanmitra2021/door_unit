import type Database from 'better-sqlite3';

export interface DeviceRow {
  id: string;
  capabilities: string;
  created_at: number;
  last_seen_at: number | null;
}

export function upsertDevice(
  db: Database.Database,
  id: string,
  tokenHash: string,
  capabilities: string[],
): void {
  db.prepare(
    `INSERT INTO devices (id, token_hash, capabilities, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET token_hash = excluded.token_hash,
       capabilities = excluded.capabilities`,
  ).run(id, tokenHash, JSON.stringify(capabilities), Date.now());
}

export function findDeviceByTokenHash(
  db: Database.Database,
  tokenHash: string,
): DeviceRow | undefined {
  return db
    .prepare('SELECT id, capabilities, created_at, last_seen_at FROM devices WHERE token_hash = ?')
    .get(tokenHash) as DeviceRow | undefined;
}

export function touchDevice(db: Database.Database, id: string): void {
  db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(Date.now(), id);
}

export function listDevices(db: Database.Database): DeviceRow[] {
  return db
    .prepare('SELECT id, capabilities, created_at, last_seen_at FROM devices ORDER BY created_at')
    .all() as DeviceRow[];
}

import type Database from 'better-sqlite3';

export interface EventRow {
  id: string;
  ts: number;
  device_id: string;
  kind: string;
  detail: string | null;
  snapshot_path: string | null;
  acked_at: number | null;
  notified_channels: string;
}

export function insertEvent(
  db: Database.Database,
  row: Omit<EventRow, 'acked_at' | 'notified_channels'>,
): void {
  db.prepare(
    `INSERT INTO events (id, ts, device_id, kind, detail, snapshot_path)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(row.id, row.ts, row.device_id, row.kind, row.detail ?? null, row.snapshot_path ?? null);
}

export function listRecentEvents(db: Database.Database, limit = 50): EventRow[] {
  return db
    .prepare('SELECT * FROM events ORDER BY ts DESC LIMIT ?')
    .all(limit) as EventRow[];
}

export function ackEvent(db: Database.Database, id: string): void {
  db.prepare('UPDATE events SET acked_at = ? WHERE id = ?').run(Date.now(), id);
}

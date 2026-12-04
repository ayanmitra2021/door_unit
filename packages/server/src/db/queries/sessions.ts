import type Database from 'better-sqlite3';

const TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function createSession(db: Database.Database, idHash: string): void {
  const now = Date.now();
  db.prepare('INSERT INTO sessions (id_hash, created_at, expires_at) VALUES (?, ?, ?)').run(
    idHash,
    now,
    now + TTL_MS,
  );
}

export function findSession(db: Database.Database, idHash: string): boolean {
  const now = Date.now();
  const row = db
    .prepare('SELECT 1 FROM sessions WHERE id_hash = ? AND expires_at > ?')
    .get(idHash, now);
  return row !== undefined;
}

export function deleteSession(db: Database.Database, idHash: string): void {
  db.prepare('DELETE FROM sessions WHERE id_hash = ?').run(idHash);
}

export function purgeExpiredSessions(db: Database.Database): void {
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(Date.now());
}

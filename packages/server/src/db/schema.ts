import type Database from 'better-sqlite3';

export function runMigrations(db: Database.Database): void {
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key        TEXT PRIMARY KEY,
      value      TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS devices (
      id           TEXT PRIMARY KEY,
      token_hash   TEXT NOT NULL UNIQUE,
      capabilities TEXT NOT NULL DEFAULT '[]',
      created_at   INTEGER NOT NULL,
      last_seen_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id_hash    TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS pairing_codes (
      code_hash  TEXT PRIMARY KEY,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      used       INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS events (
      id                 TEXT PRIMARY KEY,
      ts                 INTEGER NOT NULL,
      device_id          TEXT NOT NULL,
      kind               TEXT NOT NULL,
      detail             TEXT,
      snapshot_path      TEXT,
      acked_at           INTEGER,
      notified_channels  TEXT NOT NULL DEFAULT '[]'
    );

    CREATE INDEX IF NOT EXISTS events_ts ON events (ts DESC);

    CREATE TABLE IF NOT EXISTS egress_daily (
      date     TEXT    NOT NULL,
      category TEXT    NOT NULL,
      bytes    INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (date, category)
    );
  `);
}

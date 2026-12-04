import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { runMigrations } from './schema.js';

export type Db = Database.Database;

let _db: Database.Database | undefined;

export function openDb(path: string): Database.Database {
  mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  runMigrations(db);
  _db = db;
  return db;
}

export function getDb(): Database.Database {
  if (!_db) throw new Error('DB not initialised — call openDb() first');
  return _db;
}

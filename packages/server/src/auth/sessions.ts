import { randomBytes } from 'node:crypto';
import type Database from 'better-sqlite3';
import { hashToken } from './hash.js';
import {
  createSession,
  deleteSession,
  findSession,
  purgeExpiredSessions,
} from '../db/queries/sessions.js';

const SESSION_BYTES = 32; // 256-bit token

export function newSession(db: Database.Database): string {
  const token = randomBytes(SESSION_BYTES).toString('hex');
  const hash = hashToken(token);
  createSession(db, hash);
  return token;
}

export function validateSession(db: Database.Database, token: string): boolean {
  if (!token) return false;
  return findSession(db, hashToken(token));
}

export function destroySession(db: Database.Database, token: string): void {
  deleteSession(db, hashToken(token));
}

export function cleanupSessions(db: Database.Database): void {
  purgeExpiredSessions(db);
}

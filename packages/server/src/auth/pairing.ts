import { randomInt } from 'node:crypto';
import type Database from 'better-sqlite3';
import { hashToken } from './hash.js';
import {
  insertPairingCode,
  purgeExpiredCodes,
  redeemPairingCode,
} from '../db/queries/pairing.js';

export function generatePairingCode(db: Database.Database): string {
  purgeExpiredCodes(db);
  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  insertPairingCode(db, hashToken(code));
  return code;
}

export function usePairingCode(db: Database.Database, code: string): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  return redeemPairingCode(db, hashToken(code));
}

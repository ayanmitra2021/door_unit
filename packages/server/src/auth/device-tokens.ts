import { randomBytes } from 'node:crypto';
import { randomUUID } from 'node:crypto';
import type Database from 'better-sqlite3';
import { hashToken } from './hash.js';
import { findDeviceByTokenHash, touchDevice, upsertDevice } from '../db/queries/devices.js';

const TOKEN_BYTES = 32; // 256-bit token

export interface DeviceInfo {
  id: string;
  capabilities: string[];
}

export function issueDeviceToken(
  db: Database.Database,
  capabilities: string[],
): { token: string; deviceId: string } {
  const token = randomBytes(TOKEN_BYTES).toString('hex');
  const deviceId = randomUUID();
  upsertDevice(db, deviceId, hashToken(token), capabilities);
  return { token, deviceId };
}

export function validateDeviceToken(
  db: Database.Database,
  token: string,
): DeviceInfo | undefined {
  if (!token) return undefined;
  const row = findDeviceByTokenHash(db, hashToken(token));
  if (!row) return undefined;
  touchDevice(db, row.id);
  return { id: row.id, capabilities: JSON.parse(row.capabilities) as string[] };
}

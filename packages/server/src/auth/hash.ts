import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
const KEY_LEN = 64;

export async function hashPassword(plain: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derived = (await scryptAsync(plain, salt, KEY_LEN)) as Buffer;
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;
  const known = Buffer.from(hashHex, 'hex');
  const derived = (await scryptAsync(plain, salt, KEY_LEN)) as Buffer;
  return known.length === derived.length && timingSafeEqual(known, derived);
}

/** SHA-256 hex of a token — safe to store in DB without exposing the raw token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

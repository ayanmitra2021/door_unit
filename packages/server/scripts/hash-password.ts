import { scrypt, randomBytes } from 'node:crypto';
import { promisify } from 'node:util';
import { createInterface } from 'node:readline';

const scryptAsync = promisify(scrypt);

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('hex');
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hash] = parts;
  if (!salt || !hash) return false;
  const derivedKey = (await scryptAsync(password, salt, 64)) as Buffer;
  return derivedKey.toString('hex') === hash;
}

// Run as a script: echo "mypassword" | npx tsx hash-password.ts
if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv[2];
  if (arg) {
    hashPassword(arg).then(console.log).catch(console.error);
  } else {
    const rl = createInterface({ input: process.stdin });
    let input = '';
    rl.on('line', (line) => {
      input += line;
    });
    rl.on('close', () => {
      const password = input.trim();
      if (!password) {
        console.error('Usage: echo "password" | npm run hash-password');
        console.error('   or: npm run hash-password -- mypassword');
        process.exit(1);
      }
      hashPassword(password).then(console.log).catch(console.error);
    });
  }
}

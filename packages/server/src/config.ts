import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ConfigSchema, type Config } from '@door-unit/shared';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

export function loadConfig(): Config {
  const configPath =
    process.env['CONFIG_FILE'] ?? join(__dirname, '../../../config.dev.json');
  try {
    const raw = JSON.parse(readFileSync(configPath, 'utf8')) as unknown;
    return ConfigSchema.parse(raw);
  } catch (err) {
    process.stderr.write(`Failed to load config from ${configPath}: ${String(err)}\n`);
    process.exit(1);
  }
}

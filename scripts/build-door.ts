import { build } from 'esbuild';
import { cpSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const publicDir = join(root, 'packages/door-client/public');
const distDir = join(root, 'packages/door-client/dist');

mkdirSync(distDir, { recursive: true });
cpSync(publicDir, distDir, { recursive: true });

await build({
  entryPoints: [join(root, 'packages/door-client/src/test.ts')],
  bundle: true,
  target: ['chrome110'],
  outfile: join(distDir, 'test.js'),
  format: 'esm',
});

await build({
  entryPoints: [join(root, 'packages/door-client/src/main.ts')],
  bundle: true,
  target: ['chrome110'],
  outfile: join(distDir, 'main.js'),
  format: 'esm',
});

console.log('Built → packages/door-client/dist/');

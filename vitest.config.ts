import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
  resolve: {
    alias: {
      '@door-unit/shared': resolve('./packages/shared/src/index.ts'),
      '@door-unit/server': resolve('./packages/server/src/index.ts'),
      '@door-unit/door-client': resolve('./packages/door-client/src/index.ts'),
      '@door-unit/console': resolve('./packages/console/src/index.ts'),
    },
  },
  test: {
    include: ['packages/*/test/**/*.test.ts'],
  },
});

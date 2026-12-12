import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/*.test.ts', 'apps/server/test/**/*.test.ts', 'apps/web/test/**/*.test.ts'],
    environment: 'node',
    // node:sqlite is only available in a full Node process, not a worker thread.
    pool: 'forks',
    testTimeout: 20_000,
  },
});

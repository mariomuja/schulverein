import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      'next/headers': fileURLToPath(new URL('./scripts/confirm-race-headers.mjs', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    include: ['scripts/confirm-race.test.js', 'scripts/join-flow.test.js'],
    setupFiles: [],
    fileParallelism: false,
    testTimeout: 20000,
    env: {
      TZ: 'Europe/Berlin',
    },
  },
});

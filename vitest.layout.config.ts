import { defineConfig } from 'vitest/config';

// Порог 3000 мс считается на одном воркере и без v8 coverage.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/graph/graph-500.timing.test.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    coverage: {
      enabled: false,
    },
  },
});

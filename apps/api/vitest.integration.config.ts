import { defineConfig } from 'vitest/config';
import { TEST_ENV } from './test/setup/test-env.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ['test/**/*.int-spec.ts'],
    globalSetup: ['test/setup/global-setup.ts'],
    fileParallelism: false,
    env: { ...TEST_ENV },
  },
});
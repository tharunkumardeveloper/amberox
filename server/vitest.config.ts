import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**'],
      exclude: ['src/index.ts', 'src/fixtures/**'],
      // CI fails if coverage drops below today's level.
      thresholds: { statements: 85, lines: 85, functions: 85, branches: 65 },
    },
  },
});

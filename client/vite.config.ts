import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    sourcemap: false,
    // Firestore is the largest chunk (~170 kB gzip) but is lazy-loaded only
    // when a signed-in user saves or opens plans, so it never blocks first load.
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      onwarn(warning, defaultHandler) {
        // React Flow ships React Compiler output with a harmless "use no memo" directive.
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') return;
        defaultHandler(warning);
      },
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});

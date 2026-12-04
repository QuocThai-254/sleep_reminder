import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./vitest.setup.ts'],
      include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
      // `*.css?raw` gives tests the real stylesheet text (computed-style checks); plain CSS imports
      // stay empty in unit tests.
      css: { include: [/\.css\?raw$/] },
      restoreMocks: true,
      unstubGlobals: true,
      coverage: {
        provider: 'v8',
        include: ['src/**/*.ts'],
        exclude: ['src/**/*.test.ts'],
      },
    },
  }),
);

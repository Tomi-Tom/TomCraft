/**
 * @file vitest.config.ts
 * @description Test runner configuration.
 * @author Tomi-Tom
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // jsdom gives us window/document so THREE.js math classes (Box3, Vector3)
    // can be instantiated without crashing.
    environment: 'jsdom',
    globals: true,
    // No `vite-plugin-glsl` here on purpose: as of 1.5.5 adding it makes every
    // suite collect as empty ("No test suite found"). No test imports a .glsl
    // module today; when one does, stub the extension via `test.alias` rather
    // than pulling the plugin in.
    //
    // Only our own suite. Without this, agent worktrees under .claude/ are
    // collected too, running every test three times over.
    include: ['src/**/*.{test,spec}.ts'],
    exclude: ['**/node_modules/**', '**/dist/**', '**/coverage/**', '**/.claude/**'],
    // Benchmarks are matched separately; test.exclude does not cover them.
    benchmark: {
      include: ['src/**/*.bench.ts'],
      exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**'],
    },
  },
});

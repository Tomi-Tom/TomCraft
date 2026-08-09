/**
 * @file vitest.config.ts
 * @description Test runner configuration.
 * @author Tomi-Tom
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // `node` by default: only 6 of the ~150 suites actually touch the DOM, and
    // they opt in with a `@vitest-environment jsdom` docblock on their first
    // line (src/tests/tooling/environment.test.ts keeps that list honest).
    // Booting jsdom everywhere cost ~5s of wall clock per run, and the old
    // "THREE.js needs it for Box3/Vector3" rationale was simply wrong.
    environment: 'node',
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
    // `include` is what makes the number honest: since vitest 3 the v8 provider
    // only instruments files a test actually imported, which reported 77% while
    // ~95 source files (all of render/, ui/, network/, game.ts) were simply
    // absent from the denominator. Thresholds are a ratchet: today's scoped
    // measurement is 50.78 / 46.37 / 49.04 / 51.14, and they sit a couple of
    // points under it so a single refactor cannot turn the gate red on noise.
    // Raise them as coverage climbs; never lower them.
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      exclude: ['src/tests/**', 'src/**/*.d.ts', 'src/**/*.{test,spec,bench}.ts'],
      reporter: ['text-summary', 'json-summary', 'lcov'],
      thresholds: { statements: 49, branches: 44, functions: 47, lines: 49 },
    },
    // Benchmarks are matched separately; test.exclude does not cover them.
    benchmark: {
      include: ['src/**/*.bench.ts'],
      exclude: ['**/node_modules/**', '**/dist/**', '**/.claude/**'],
    },
  },
});

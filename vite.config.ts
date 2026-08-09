import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

// Single source of truth for the version shown in the menu and the HUD.
// It used to be hardcoded in index.html in two places, which had already
// drifted apart (Alpha 1.7.0 vs v0.1.0) and from package.json (1.6.2).
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(version) },
  plugins: [glsl()],
  build: {
    target: 'es2022',
    // three alone is ~541 kB; at 500 the warning fired on every single build and
    // had become pure noise. 600 leaves it meaningful for anything new.
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: {
        // Vite 8 (Rolldown) dropped `output.manualChunks`; `codeSplitting.groups`
        // is the replacement. Keeping three in its own chunk matters for cache
        // hit rate: it is the largest asset and it changes far less often than
        // game code.
        // `test` must be a RegExp: Rolldown documents a string as a plain
        // "id contains this substring" check, and no module id contains a
        // literal `src/(render|ui|audio)/`. It happens to work today only
        // because the binding compiles the string as a regex anyway — a
        // behaviour that contradicts the docs and could go away. Separators
        // are `[\\/]` so the patterns also hold on Windows.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]three[\\/]/ },
            { name: 'simplex', test: /node_modules[\\/]simplex-noise[\\/]/ },
            { name: 'worldgen', test: /src[\\/]world[\\/]generation[\\/]/ },
            // render, ui and audio share a chunk to avoid circular chunk deps.
            { name: 'render', test: /src[\\/](render|ui|audio)[\\/]/ },
            { name: 'network', test: /src[\\/]network[\\/]/ },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
});

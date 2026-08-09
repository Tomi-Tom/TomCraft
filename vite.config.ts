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
    chunkSizeWarningLimit: 500,
    rolldownOptions: {
      output: {
        // Vite 8 (Rolldown) dropped `output.manualChunks`; `codeSplitting.groups`
        // is the replacement. Keeping three in its own chunk matters for cache
        // hit rate: it is the largest asset and it changes far less often than
        // game code.
        codeSplitting: {
          groups: [
            { name: 'three', test: 'node_modules/three' },
            { name: 'simplex', test: 'node_modules/simplex-noise' },
            { name: 'worldgen', test: 'src/world/generation/' },
            // render, ui and audio share a chunk to avoid circular chunk deps.
            { name: 'render', test: 'src/(render|ui|audio)/' },
            { name: 'network', test: 'src/network/' },
          ],
        },
      },
    },
  },
  worker: { format: 'es' },
});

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
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three')) return 'three';
          if (id.includes('node_modules/simplex-noise')) return 'simplex';
          if (id.includes('src/world/generation/')) return 'worldgen';
          // render, ui, and audio are merged to avoid circular chunk deps
          if (id.includes('src/render/')) return 'render';
          if (id.includes('src/ui/')) return 'render';
          if (id.includes('src/audio/')) return 'render';
          if (id.includes('src/network/')) return 'network';
        },
      },
    },
  },
  worker: { format: 'es' },
});

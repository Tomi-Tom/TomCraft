import { defineConfig } from 'vite';
import glsl from 'vite-plugin-glsl';

export default defineConfig({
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

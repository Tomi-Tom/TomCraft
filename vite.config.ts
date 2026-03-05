import { defineConfig } from 'vite';

export default defineConfig({
  // Workers are bundled as separate modules by Vite automatically.
  // We use the `?worker` import syntax in source files.
  worker: {
    format: 'es',
  },
  build: {
    target: 'es2022',
    // Raise the warning threshold — Three.js + game code is expected to be large.
    chunkSizeWarningLimit: 2000,
  },
});

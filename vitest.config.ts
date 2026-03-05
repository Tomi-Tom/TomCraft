import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // jsdom gives us window/document so THREE.js math classes (Box3, Vector3)
    // can be instantiated without crashing.
    environment: 'jsdom',
    globals: true,
    // Resolve bare imports the same way Vite does.
    alias: {
      'three': 'three',
    },
  },
});

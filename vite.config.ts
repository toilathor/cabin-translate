import { defineConfig } from 'vite';

// Chrome loads content scripts as classic single files: one IIFE, everything inlined.
export default defineConfig({
  build: {
    lib: { entry: 'src/content/main.ts', formats: ['iife'], name: 'ytDub', fileName: () => 'main.js' },
    outDir: 'dist',
    emptyOutDir: true,
  },
});

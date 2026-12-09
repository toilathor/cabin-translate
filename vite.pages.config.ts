import { defineConfig } from 'vite';

// Extension pages and the service worker (ES modules). The content script is built by vite.config.ts.
export default defineConfig({
  base: '',
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    rolldownOptions: {
      input: { popup: 'popup.html', options: 'options.html', offscreen: 'offscreen.html', bg: 'src/bg/index.ts' },
      output: { entryFileNames: '[name].js', chunkFileNames: 'chunks/[name]-[hash].js', assetFileNames: 'assets/[name]-[hash][extname]' },
    },
  },
});

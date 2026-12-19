import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    outDir: '../build/web-pixi',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
  },
});

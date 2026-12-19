import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

// Byte sizes of everything under public/assets, so the boot screen can show real download progress.
function assetSizes() {
  const root = path.resolve('public');
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else out[path.relative(root, p).split(path.sep).join('/')] = fs.statSync(p).size;
    }
  };
  walk(path.join(root, 'assets'));
  return out;
}

export default defineConfig({
  base: './',
  define: {
    __ASSET_SIZES__: JSON.stringify(assetSizes()),
  },
  build: {
    outDir: '../build/web-pixi',
    emptyOutDir: true,
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      // one JS file: PixiJS otherwise fetches its renderer modules in two extra round trips at startup
      output: { inlineDynamicImports: true },
    },
  },
});

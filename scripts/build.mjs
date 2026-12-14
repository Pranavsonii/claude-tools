// Builds the extension into dist/.
// - side panel (HTML) + background service worker: ES modules, shared chunks allowed
// - content scripts: one self-contained IIFE each (content scripts can't be ES modules)
import { build } from 'vite';
import { resolve } from 'node:path';

const root = process.cwd();
const outDir = resolve(root, 'dist');
const target = 'chrome116';

await build({
  configFile: false,
  root: resolve(root, 'src'),
  publicDir: resolve(root, 'public'),
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: true,
    target,
    modulePreload: false,
    rollupOptions: {
      input: {
        sidepanel: resolve(root, 'src/sidepanel/index.html'),
        background: resolve(root, 'src/background/index.ts'),
      },
      output: {
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash][extname]',
      },
    },
  },
});

for (const [name, entry] of [
  ['inject', 'src/inject/main-world.ts'],
  ['content', 'src/content/index.ts'],
]) {
  await build({
    configFile: false,
    publicDir: false,
    logLevel: 'warn',
    build: {
      outDir,
      emptyOutDir: false,
      target,
      minify: false,
      lib: {
        entry: resolve(root, entry),
        formats: ['iife'],
        name: `__claudePins_${name}`,
        fileName: () => `${name}.js`,
      },
    },
  });
}

console.log('Built to dist/ — load it via chrome://extensions → Load unpacked.');

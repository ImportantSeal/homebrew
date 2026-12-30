import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { versionLinks, versions } from './legacy.mjs';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const RUNTIME_ASSET_DIRS = ['images', 'sounds'];

function copyRuntimeAssets() {
  return {
    name: 'copy-runtime-assets',
    apply: 'build',
    async closeBundle() {
      await Promise.all([
        ...RUNTIME_ASSET_DIRS.map((dir) =>
          cp(resolve(ROOT, dir), resolve(ROOT, 'dist', dir), { recursive: true })
        ),
        ...versions.map(({ id }) =>
          cp(resolve(ROOT, 'legacy-games', id), resolve(ROOT, 'dist/legacy', id), { recursive: true })
        )
      ]);
    }
  };
}

export default defineConfig({
  base: '/homebrew/',
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsDir: 'assets'
  },
  plugins: [copyRuntimeAssets(), {
    name: 'legacy-version-links',
    transformIndexHtml: (html, context) => html.replace(/<small id="legacy-status"[^>]*>.*?<\/small>/,
      () => versionLinks(context.server ? 'legacy-games' : 'legacy'))
  }]
});

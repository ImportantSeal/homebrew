import { execFileSync } from 'node:child_process';
import { cp, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { legacyPage, legacyScript, versionLinks, versions } from './legacy.mjs';

const output = resolve(import.meta.dirname, 'legacy-games');
// On Windows a file handle can briefly outlive its removal in a nested build directory.
const cleanup = { recursive: true, force: true, maxRetries: 5 };

async function buildVersion(version) {
  const { id, commit } = version;
  const root = await mkdtemp(join(tmpdir(), 'homebrew-'));
  const outDir = join(output, id);
  try {
    // Export only runtime files. Never install packages or run scripts from old commits.
    const assets = execFileSync('git', ['ls-tree', '--name-only', commit, '--', 'images', 'sounds'],
      { encoding: 'utf8' }).split(/\r?\n/).filter(Boolean);
    const files = ['index.html', 'css', 'js', ...assets];
    const archive = execFileSync('git', ['archive', '--format=tar', commit, '--', ...files],
      { maxBuffer: 64 * 1024 * 1024 });
    execFileSync('tar', ['-xf', '-'], { cwd: root, input: archive });

    await build({
      root,
      base: './',
      configFile: false,
      publicDir: false,
      logLevel: 'warn',
      plugins: [{
        name: 'legacy-setup',
        transformIndexHtml: html => legacyPage(html, version),
        transform(code, file) {
          if (!file.endsWith('.js')) return;
          return legacyScript(code, id);
        }
      }]
    });
    await cp(join(root, 'dist'), outDir, { recursive: true });
    for (const dir of assets) {
      await cp(join(root, dir), join(outDir, dir), { recursive: true });
    }
    // Early snapshots predate the site's favicon.
    await cp('images/favicon.svg', join(outDir, 'images/favicon.svg'), { force: false });
    console.log(`Built legacy/${id} (${commit.slice(0, 7)})`);
  } catch (cause) {
    throw new Error(`Cannot build ${id} at ${commit}. Check the Git history and tar installation.`, { cause });
  } finally {
    await rm(root, cleanup);
  }
}

// Reuse local snapshots on dev restarts. Explicit builds and Pages always rebuild.
const inputs = ['legacy-versions.json', 'legacy.mjs', 'build-legacy.mjs', 'package-lock.json'];
const changed = Math.max(...await Promise.all(inputs.map(async file => (await stat(file)).mtimeMs)));
for (const version of versions) {
  if (process.env.npm_lifecycle_event === 'predev') {
    const page = await stat(join(output, version.id, 'index.html')).catch(() => null);
    if (page?.mtimeMs > changed) continue;
  }
  await buildVersion(version);
}
await writeFile(join(output, 'links.html'), versionLinks('legacy-games'));
if (process.env.npm_lifecycle_event === 'prebuild') {
  // Vite empties dist synchronously without retrying transient ENOTEMPTY errors.
  await rm(resolve(import.meta.dirname, 'dist/legacy'), cleanup);
}

import versions from './legacy-versions.json' with { type: 'json' };

const ids = new Set();
for (const { id, commit, date, name, description, stable, main = false } of versions) {
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) || ids.has(id) ||
      !/^[0-9a-f]{40}$/.test(commit) || !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date ||
      typeof stable !== 'boolean' || typeof main !== 'boolean' || (main && !stable) ||
      !name?.trim() || !description?.trim()) {
    throw new Error(`Invalid or duplicate legacy version: ${id}`);
  }
  ids.add(id);
}
export { versions };

function escapeText(text) {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const formatDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
});

export function versionLinks(folder = 'legacy') {
  return versions.map(({ id, name, description, date, stable, main = false, commit }) => `
    <a class="legacy-version" href="${folder}/${id}/index.html"
       data-main="${main}" data-stable="${stable}" data-commit="${commit}" data-date="${date}"${main ? '' : ' hidden'}>
      <span><strong>${escapeText(name)}${stable ? ` <small>${main ? 'Main' : 'Stable'}</small>` : ''}</strong>
        <time datetime="${date}">${formatDate.format(new Date(date))}</time>
      </span>
      <span>${escapeText(description)}</span>
    </a>`).join('');
}

// Keep the latest version's preferences and live news out of archived games.
export function legacyScript(code, id) {
  return code.replaceAll(/(['"])homebrew\./g, `$1homebrew.legacy.${id}.`)
    // The first DiceBox builds used a different CDN for the same pinned package.
    .replaceAll('https://unpkg.com/@3d-dice/dice-box@', 'https://cdn.jsdelivr.net/npm/@3d-dice/dice-box@')
    .replace('initCommitBanner();', '');
}

export function legacyPage(html, { id, name, date, commit }) {
  const heading = '<h1>Player Setup</h1>';
  if (!html.includes(heading)) throw new Error(`Missing setup heading in ${id}`);
  const title = `Legacy · ${escapeText(name)} · ${formatDate.format(new Date(date))}`;
  // These snapshots predate the CSP and some load the original DiceBox runtime.
  const policy = html.includes('Content-Security-Policy') ? '' : `
    <meta http-equiv="Content-Security-Policy" content="
      default-src 'self';
      script-src 'self' 'wasm-unsafe-eval' https://cdn.jsdelivr.net/npm/@3d-dice/dice-box@1.1.4/dist/;
      style-src 'self' 'unsafe-inline' https://fonts.googleapis.com;
      font-src 'self' https://fonts.gstatic.com;
      img-src 'self' data: blob: https://cdn.jsdelivr.net/npm/@3d-dice/dice-box@1.1.4/dist/;
      connect-src 'self' https://cdn.jsdelivr.net/npm/@3d-dice/dice-box@1.1.4/dist/;
      worker-src 'self' blob:;
      object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'self';
    ">`;
  return html
    .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>
      ${policy}
      ${html.includes('rel="icon"') ? '' : '<link rel="icon" href="./images/favicon.svg">'}
      <meta name="legacy-commit" content="${commit}">
      <style>
        .legacy-bar {
          display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between;
          gap:.5rem; padding:.5rem .75rem; margin-bottom:.75rem; border-radius:.75rem;
          background:rgba(0,0,0,.24); font:600 .9rem/1.5 system-ui,sans-serif; color:#fff;
        }
        .legacy-bar a { color:#8ef4ed; padding:.55rem 0; text-underline-offset:.2em }
        @media (max-width:560px) { .legacy-bar { justify-content:center } }
      </style>`)
    .replace(heading, () => `
      <div class="legacy-bar" lang="en" data-legacy-version="${id}">
        <a href="../../">← Back to latest</a>
        <span>${title}</span>
      </div>
      ${heading}`);
}

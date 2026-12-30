import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyPage, legacyScript, versionLinks, versions } from '../legacy.mjs';
import { initLegacyMode } from '../js/ui/legacyMode.js';
import { installDom } from './domHarness.js';

const original = '<title>Homebrew</title><div id="setup-container"><h1>Player Setup</h1></div>';

test('archive lists unique commits newest first and keeps prototypes in Expanded', () => {
  assert.equal(new Set(versions.map(v => v.commit)).size, versions.length);
  const dates = versions.map(v => v.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.ok(versions.some(v => v.stable));
  assert.equal(versions.find(v => v.id === 'first-prototype').stable, false);
  const live = versionLinks('legacy-games');
  for (const { id, stable, commit, date } of versions) {
    assert.ok(live.includes(`href="legacy-games/${id}/index.html"`));
    assert.ok(live.includes(`data-stable="${stable}" data-commit="${commit}" data-date="${date}"${stable ? '' : ' hidden'}>`));
  }
});

test('Stable is the default and switching list keeps the search and order', async t => {
  const dom = installDom();
  t.after(dom.cleanup);
  const add = (name, tag = 'div', parent = document.body) => {
    const element = document.createElement(tag);
    if (name) element.id = 'legacy-' + name;
    parent.appendChild(element);
    return element;
  };
  add('controls');
  add('hint');
  const results = add('results');
  const stable = add('stable', 'button');
  const expanded = add('expanded', 'button');
  add('', 'span', stable);
  add('', 'span', expanded);
  const search = add('search', 'input');
  const order = add('order', 'select');
  const list = add('list', 'nav');
  for (const version of versions) {
    const link = add('', 'a', list);
    link.className = 'legacy-version';
    link.textContent = version.name;
    Object.assign(link.dataset, { date: version.date, commit: version.commit, stable: String(version.stable) });
  }
  await initLegacyMode();
  const visible = () => [...list.children].filter(link => !link.hidden).map(link => link.textContent);
  assert.deepEqual(visible(), versions.filter(v => v.stable).map(v => v.name));
  order.value = 'oldest';
  order.dispatchEvent(new CustomEvent('change'));
  search.value = '42B342B';
  search.dispatchEvent(new CustomEvent('input'));
  assert.deepEqual(visible(), []);
  assert.match(results.textContent, /No matches/);
  dom.click(expanded);
  assert.deepEqual(visible(), ['First Prototype']);
  search.value = '';
  search.dispatchEvent(new CustomEvent('input'));
  assert.deepEqual(visible(), versions.map(v => v.name).reverse());
  dom.click(stable);
  assert.equal(stable.getAttribute('aria-pressed'), 'true');
  assert.ok(!visible().includes('First Prototype'));
});

test('every archive link and its return link resolve under the Pages project path', () => {
  const links = Array.from(versionLinks().matchAll(/href="([^"]+)"/g), match => match[1]);
  assert.ok(versions.length > 0);
  assert.equal(links.length, versions.length);
  const root = 'https://example.org/homebrew/';
  versions.forEach((version, index) => {
    const url = new URL(links[index], root);
    assert.equal(url.href, `${root}legacy/${version.id}/index.html`);
    const page = legacyPage(original, version);
    assert.ok(page.includes(version.commit));
    const back = page.match(/<a href="([^"]+)"/)[1];
    assert.equal(new URL(back, url).href, root);
    assert.equal(new URL(back, new URL('./', url)).href, root);
  });
});

test('archive markup escapes titles and refuses to silently omit the return link', () => {
  const version = { ...versions[0], name: 'Cards & <Dice>' };
  const page = legacyPage(original, version);
  assert.ok(page.includes('Cards &amp; &lt;Dice&gt;'));
  assert.ok(page.includes('Content-Security-Policy'));
  assert.throws(() => legacyPage('<title>Other</title>', version), /Missing setup heading/);
});

test('legacy settings are scoped to a version and the live commit banner stays off', () => {
  const source = `const audio = 'homebrew.audio.volume'; const theme = "homebrew.christmasTheme";
    initSetup(); initCommitBanner();`;
  for (const { id } of versions) {
    const code = legacyScript(source, id);
    assert.ok(code.includes(`'homebrew.legacy.${id}.audio.volume'`));
    assert.ok(code.includes(`"homebrew.legacy.${id}.christmasTheme"`));
    assert.ok(code.includes('initSetup();'));
    assert.ok(!code.includes('initCommitBanner();'));
  }
});

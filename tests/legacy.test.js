import test from 'node:test';
import assert from 'node:assert/strict';
import { legacyPage, legacyScript, versionLinks, versions } from '../legacy.mjs';
import { initLegacyMode } from '../js/ui/legacyMode.js';
import { installDom } from './domHarness.js';

const original = '<title>Homebrew</title><div id="setup-container"><h1>Player Setup</h1></div>';

test('archive lists unique releases newest first and only stable builds appear in Main', () => {
  assert.equal(new Set(versions.map(v => v.commit)).size, versions.length);
  const dates = versions.map(v => v.date);
  assert.deepEqual(dates, [...dates].sort().reverse());
  assert.ok(versions.some(v => v.main));
  assert.ok(versions.some(v => v.stable && !v.main));
  assert.ok(versions.every(v => !v.main || v.stable));
  const live = versionLinks('legacy-games');
  for (const { id, stable, main = false, commit, date } of versions) {
    assert.ok(live.includes(`href="legacy-games/${id}/index.html"`));
    assert.ok(live.includes(`data-main="${main}" data-stable="${stable}" data-commit="${commit}" data-date="${date}"${main ? '' : ' hidden'}>`));
  }
});

async function setupArchive(t) {
  const dom = installDom();
  t.after(dom.cleanup);
  const get = name => document.getElementById('legacy-' + name);
  for (const id of ['controls', 'hint', 'results', 'main', 'archive', 'calendar', 'tools',
    'dates', 'stable', 'oldest', 'newest', 'search', 'list', 'month', 'days', 'prev', 'next', 'whole-month']) {
    const element = document.createElement('div');
    element.id = 'legacy-' + id;
    document.body.appendChild(element);
  }
  for (const { date, name, commit, stable, main = false } of versions) {
    const link = document.createElement('a');
    link.className = 'legacy-version';
    link.textContent = name;
    Object.assign(link.dataset, { date, commit, stable: String(stable), main: String(main) });
    get('list').appendChild(link);
  }
  await initLegacyMode();
  const visible = () => [...get('list').children].filter(link => !link.hidden).map(link => link.textContent);
  return { get, visible, click: name => dom.click(get(name)) };
}

test('Main opens first, and Archive remembers its own search, filter and direction', async t => {
  const { get, visible, click } = await setupArchive(t);
  const milestones = versions.filter(v => v.main).map(v => v.name);
  assert.deepEqual(visible(), milestones);
  click('archive');
  assert.deepEqual(visible(), versions.map(v => v.name));
  click('oldest');
  assert.deepEqual(visible(), versions.map(v => v.name).reverse());
  get('stable').checked = true;
  get('stable').dispatchEvent(new CustomEvent('change'));
  assert.deepEqual(visible(), versions.filter(v => v.stable).map(v => v.name).reverse());
  get('search').value = '42B342B';
  get('search').dispatchEvent(new CustomEvent('input'));
  assert.match(get('results').textContent, /No matches/);
  click('main');
  assert.deepEqual(visible(), milestones);
  click('archive');
  assert.deepEqual(visible(), []);
  get('stable').checked = false;
  get('stable').dispatchEvent(new CustomEvent('change'));
  assert.deepEqual(visible(), ['First Prototype']);
});

test('Calendar skips empty months and offers every version on the selected day', async t => {
  const { get, visible, click } = await setupArchive(t);
  click('calendar');
  assert.ok(get('next').disabled);
  const month = get('month');
  month.value = '2025-03';
  month.dispatchEvent(new CustomEvent('change'));
  assert.ok(get('prev').disabled);
  assert.equal(get('days').children.length, 31);
  assert.equal(get('days').firstElementChild.style.gridColumnStart, '6');
  const buttons = [...get('days').querySelectorAll('button')];
  assert.deepEqual(buttons.map(b => b.dataset.date), ['2025-03-25', '2025-03-27']);
  buttons[0].click();
  assert.deepEqual(visible(), ['First Prototype']);
  click('whole-month');
  assert.equal(visible().length, 2);
  click('next');
  assert.equal(month.value, '2025-04');
  click('next');
  assert.equal(month.value, '2025-10');
  click('prev');
  assert.deepEqual(visible(), ['Smart Card Game']);
  month.value = '2026-11';
  month.dispatchEvent(new CustomEvent('change'));
  const raceDay = [...get('days').querySelectorAll('button')].find(b => b.dataset.date === '2026-11-30');
  raceDay.click();
  assert.deepEqual(visible(), ['Russian Roulette', 'Duck Race']);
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

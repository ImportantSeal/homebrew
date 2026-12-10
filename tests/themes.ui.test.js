import test from 'node:test';
import assert from 'node:assert/strict';

import { initThemes } from '../js/ui/themes.js';
import { installDom } from './domHarness.js';

function installThemeDom(t, preferences = {}) {
  const { document, window, cleanup } = installDom();
  t.after(cleanup);

  const root = document.createElement('html');
  document.documentElement = root;
  root.dataset.theme = 'christmas';

  function addSwitch(theme) {
    const toggle = document.createElement('input');
    toggle.dataset.themeToggle = theme;
    document.body.appendChild(toggle);
    return toggle;
  }

  const christmas = addSwitch('christmas');
  const testi = addSwitch('testi');
  const testiInTools = addSwitch('testi');
  const future = addSwitch('future');

  const storage = new Map(Object.entries(preferences));
  window.localStorage = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value)
  };

  function change(toggle, checked) {
    toggle.checked = checked;
    toggle.dispatchEvent({ type: 'change' });
  }

  return { root, window, storage, christmas, testi, testiInTools, future, change };
}

test('theme switches share one selection across setup and tools', (t) => {
  const { root, storage, christmas, testi, testiInTools, future, change } = installThemeDom(t);
  initThemes();

  assert.equal(root.dataset.theme, 'christmas');
  assert.equal(christmas.checked, true);

  change(testiInTools, true);
  assert.equal(root.dataset.theme, 'testi');
  assert.equal(storage.get('homebrew.theme'), 'testi');
  assert.equal(testi.checked, true);
  assert.equal(christmas.checked, false);

  change(testi, false);
  assert.equal(root.dataset.theme, 'base');
  assert.equal(storage.get('homebrew.theme'), 'base');
  assert.equal(testiInTools.checked, false);

  change(future, true);
  assert.equal(root.dataset.theme, 'future');
  assert.equal(storage.get('homebrew.theme'), 'future');
});

for (const [preferences, expected] of [
  [{ 'homebrew.christmasTheme': 'false' }, 'base'],
  [{ 'homebrew.christmasTheme': 'true', 'homebrew.theme': 'testi' }, 'testi'],
  [{ 'homebrew.theme': 'base' }, 'base'],
  [{ 'homebrew.theme': 'unavailable' }, 'christmas']
]) {
  test(`theme initialization restores "${expected}" from ${JSON.stringify(preferences)}`, (t) => {
    const { root, christmas, testi, testiInTools } = installThemeDom(t, preferences);
    initThemes();
    assert.equal(root.dataset.theme, expected);
    assert.equal(christmas.checked, expected === 'christmas');
    assert.equal(testi.checked, expected === 'testi');
    assert.equal(testiInTools.checked, expected === 'testi');
  });
}

test('themes can be changed when the browser denies access to storage', (t) => {
  const { root, window, testi, change } = installThemeDom(t);
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new Error('Storage denied');
    }
  });

  initThemes();
  assert.equal(root.dataset.theme, 'christmas');
  change(testi, true);
  assert.equal(root.dataset.theme, 'testi');
});

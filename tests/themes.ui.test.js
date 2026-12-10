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
  const preview = addSwitch('chromatic-preview');
  const previewInTools = addSwitch('chromatic-preview');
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

  return { root, window, storage, christmas, preview, previewInTools, future, change };
}

test('theme switches share one selection across setup and tools', (t) => {
  const { root, storage, christmas, preview, previewInTools, future, change } = installThemeDom(t);
  initThemes();

  assert.equal(root.dataset.theme, 'christmas');
  assert.equal(christmas.checked, true);

  change(previewInTools, true);
  assert.equal(root.dataset.theme, 'chromatic-preview');
  assert.equal(storage.get('homebrew.theme'), 'chromatic-preview');
  assert.equal(preview.checked, true);
  assert.equal(christmas.checked, false);

  change(preview, false);
  assert.equal(root.dataset.theme, 'base');
  assert.equal(storage.get('homebrew.theme'), 'base');
  assert.equal(previewInTools.checked, false);

  change(future, true);
  assert.equal(root.dataset.theme, 'future');
  assert.equal(storage.get('homebrew.theme'), 'future');
});

for (const [preferences, expected] of [
  [{ 'homebrew.christmasTheme': 'false' }, 'base'],
  [{ 'homebrew.christmasTheme': 'true', 'homebrew.theme': 'chromatic-preview' }, 'chromatic-preview'],
  [{ 'homebrew.theme': 'testi' }, 'chromatic-preview'],
  [{ 'homebrew.theme': 'base' }, 'base'],
  [{ 'homebrew.theme': 'unavailable' }, 'christmas']
]) {
  test(`theme initialization restores "${expected}" from ${JSON.stringify(preferences)}`, (t) => {
    const { root, christmas, preview, previewInTools } = installThemeDom(t, preferences);
    initThemes();
    assert.equal(root.dataset.theme, expected);
    assert.equal(christmas.checked, expected === 'christmas');
    assert.equal(preview.checked, expected === 'chromatic-preview');
    assert.equal(previewInTools.checked, expected === 'chromatic-preview');
  });
}

test('themes can be changed when the browser denies access to storage', (t) => {
  const { root, window, preview, change } = installThemeDom(t);
  Object.defineProperty(window, 'localStorage', {
    get() {
      throw new Error('Storage denied');
    }
  });

  initThemes();
  assert.equal(root.dataset.theme, 'christmas');
  change(preview, true);
  assert.equal(root.dataset.theme, 'chromatic-preview');
});

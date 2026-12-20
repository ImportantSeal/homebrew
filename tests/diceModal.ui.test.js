import test from 'node:test';
import assert from 'node:assert/strict';

import { gameData } from '../js/gameData.js';
import { getLastHistoryEntry } from '../js/cardHistory.js';
import { importFresh, installDom } from './domHarness.js';

function append(parent, ...children) {
  children.forEach((child) => parent.appendChild(child));
  return parent;
}

function buildHistoryDom(document) {
  const historySection = document.createElement('section');
  historySection.className = 'history-section';
  historySection.scrollHeight = 320;

  const historyContainer = document.createElement('div');
  historyContainer.id = 'card-history';
  historySection.appendChild(historyContainer);
  document.body.appendChild(historySection);

  return { historySection, historyContainer };
}

function buildDiceModalDom(document) {
  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'dice-toggle';
  toggleBtn.setAttribute('aria-expanded', 'false');

  const modal = document.createElement('div');
  modal.id = 'dice-modal';
  modal.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('div');
  panel.className = 'modal__panel';

  const closeBtn = document.createElement('button');
  closeBtn.setAttribute('data-close', '');

  const sidesSelect = document.createElement('select');
  sidesSelect.id = 'dice-sides';
  sidesSelect.value = '20';

  const qtyInput = document.createElement('input');
  qtyInput.id = 'dice-qty';
  qtyInput.value = '1';

  const modInput = document.createElement('input');
  modInput.id = 'dice-mod';
  modInput.value = '0';

  const rollBtn = document.createElement('button');
  rollBtn.id = 'dice-roll';

  const resultEl = document.createElement('div');
  resultEl.id = 'dice-result';
  resultEl.textContent = '-';

  const tray = document.createElement('div');
  tray.id = 'dice-box';
  tray.clientWidth = 340;
  tray.clientHeight = 336;

  const quickBtn = document.createElement('button');
  quickBtn.className = 'dice-chip';
  quickBtn.setAttribute('data-sides', '6');
  quickBtn.setAttribute('data-qty', '2');

  append(panel, closeBtn, sidesSelect, qtyInput, modInput, rollBtn, resultEl, tray, quickBtn);
  modal.appendChild(panel);
  append(document.body, toggleBtn, modal);

  return { toggleBtn, modal, panel, closeBtn, sidesSelect, qtyInput, modInput, rollBtn, resultEl, quickBtn };
}

function createRng(values) {
  const queue = [...values];
  return {
    nextFloat() {
      return queue.length ? queue.shift() : 0;
    }
  };
}

function createState() {
  return {
    players: [{ name: 'Alice' }, { name: 'Bob' }],
    currentPlayerIndex: 0,
    cardHistory: [],
    historyEntryCount: 0,
    rng: { nextFloat: () => assert.fail('Manual rolls must not advance card RNG') }
  };
}

test('dice modal opens and closes while maintaining aria and scroll lock state', async () => {
  const dom = installDom();

  try {
    const { initDiceModal } = await importFresh('../js/ui/diceModal.js', import.meta.url);
    buildHistoryDom(dom.document);
    const refs = buildDiceModalDom(dom.document);
    const state = createState();

    initDiceModal({ state });

    dom.click(refs.toggleBtn);
    await dom.flush(6);

    assert.equal(refs.modal.classList.contains('is-open'), true);
    assert.equal(refs.modal.getAttribute('aria-hidden'), 'false');
    assert.equal(refs.toggleBtn.getAttribute('aria-expanded'), 'true');
    assert.equal(dom.document.body.classList.contains('modal-open'), true);
    assert.equal(dom.document.activeElement, refs.panel);

    dom.keydown(dom.document, 'Escape');

    assert.equal(refs.modal.classList.contains('is-open'), false);
    assert.equal(refs.modal.getAttribute('aria-hidden'), 'true');
    assert.equal(refs.toggleBtn.getAttribute('aria-expanded'), 'false');
    assert.equal(dom.document.body.classList.contains('modal-open'), false);
    assert.equal(dom.document.activeElement, refs.toggleBtn);
    assert.equal(refs.resultEl.textContent, '-');
  } finally {
    dom.cleanup();
  }
});

test('dice modal quick roll falls back to RNG, syncs UI fields, and logs history', async () => {
  const dom = installDom();

  try {
    const { initDiceModal } = await importFresh('../js/ui/diceModal.js', import.meta.url);
    buildHistoryDom(dom.document);
    const refs = buildDiceModalDom(dom.document);
    const state = createState();

    initDiceModal({ state, rng: createRng([0, 0.5]) });
    dom.click(refs.toggleBtn);
    await dom.flush(6);

    refs.modInput.value = '2';
    dom.click(refs.quickBtn);
    await dom.flush(10);

    assert.equal(refs.sidesSelect.value, '6');
    assert.equal(refs.qtyInput.value, '2');
    assert.equal(refs.modInput.value, '2');
    assert.equal(refs.rollBtn.disabled, false);
    assert.match(refs.resultEl.textContent, /2d6\+2 -> 7/);
    assert.ok(refs.resultEl.textContent.includes('[fallback]'));
    assert.equal(state.cardHistory.length, 1);
    assert.match(getLastHistoryEntry(), /Dice: Alice rolled 2d6\+2: 7/);
  } finally {
    dom.cleanup();
  }
});

function installDiceCanvas(dom) {
  // The projected area of each label is proportional to how directly it faces us.
  const results = [];
  let area, upright;
  const ctx = {
    createLinearGradient() { return { addColorStop() {} }; },
    createRadialGradient() { return { addColorStop() {} }; },
    beginPath() {}, closePath() {}, lineTo() {}, moveTo() {}, stroke() {}, fill() {}, fillRect() {},
    clip() {}, rotate() {}, scale() {},
    save() {}, restore() {}, setTransform() {}, translate() {},
    clearRect() { results.length = 0; },
    ellipse() { results.push({ area: 0 }); },
    transform(a, b, c, d) {
      area = a * d - b * c;
      upright = Math.hypot(a - 1, b, c, d - 1) < 1e-8;
    },
    fillText(text) {
      if (area > results.at(-1).area) results[results.length - 1] = { area, text, upright, ink: this.fillStyle };
    }
  };
  const create = dom.document.createElement.bind(dom.document);
  dom.document.createElement = tag => {
    const el = create(tag);
    if (tag === 'canvas') el.getContext = () => ctx;
    return el;
  };
  dom.window.getComputedStyle = element => element.style;
  let nextFrame;
  dom.window.requestAnimationFrame = fn => { nextFrame = fn; return 1; };
  dom.window.cancelAnimationFrame = () => { nextFrame = null; };
  return {
    frame(time) {
      const fn = nextFrame;
      nextFrame = null;
      fn(time);
    },
    values: () => results.map(({ text }) => Number(text)),
    inks: () => results.map(({ ink }) => ink),
    allUpright: () => results.every(result => result.upright)
  };
}

test('changing dice skins during and after a roll only repaints the dice', async () => {
  const dom = installDom();
  try {
    const { initDiceModal } = await importFresh('../js/ui/diceModal.js', import.meta.url);
    const canvas = installDiceCanvas(dom);
    buildHistoryDom(dom.document);
    const refs = buildDiceModalDom(dom.document);
    const state = createState();
    const storage = new Map([['homebrew.diceSkin', 'ruby']]);
    dom.window.localStorage = {
      getItem: key => storage.get(key),
      setItem: (key, value) => storage.set(key, value)
    };
    const styles = [
      ['ruby', '#e33857', '#fffef9'], ['gold', '#ffc440', '#381b04'], ['pearl', '#e7f2ff', '#192743'],
      ['obsidian', '#11121c', '#ffda7c'], ['galaxy', '#201242', '#fffef9'], ['lava', '#401013', '#fff3bf'],
      ['ice', '#83e1ff', '#062747'], ['toxic', '#0c210f', '#acff32'], ['holographic', '#e4e6ff', '#201334']
    ];
    const skins = styles.map(([value, color, ink]) => {
      const option = dom.document.createElement('input');
      option.className = 'dice-skin';
      option.value = value;
      option.style.setProperty('--dice-color', color);
      option.style.setProperty('--dice-ink', ink);
      refs.panel.appendChild(option);
      return option;
    });
    function choose(selected) {
      skins.forEach(option => { option.checked = option === selected; });
      selected.dispatchEvent(new CustomEvent('change'));
    }

    let draws = 0;
    initDiceModal({ state, rng: { nextFloat: () => draws++ / 2 } });
    dom.click(refs.toggleBtn);
    assert.equal(skins[0].checked, true);
    dom.click(refs.quickBtn);
    assert.equal(canvas.values().length, 2, 'dice appear before the first animation frame');
    canvas.frame(0);
    choose(skins[1]);
    assert.equal(refs.rollBtn.disabled, true);
    canvas.frame(1500);
    await dom.flush(1);
    assert.deepEqual(canvas.inks(), ['#381b04', '#381b04']);
    assert.deepEqual(canvas.values(), [1, 4]);
    for (let i = 2; i < skins.length; i++) {
      const [name, , ink] = styles[i];
      choose(skins[i]);
      assert.deepEqual(canvas.inks(), [ink, ink], name);
      assert.deepEqual(canvas.values(), [1, 4], name);
      assert.equal(storage.get('homebrew.diceSkin'), name);
    }
    assert.equal(draws, 2);
    assert.equal(refs.resultEl.textContent, '2d6 -> 5 (1, 4)');
    assert.equal(state.cardHistory.length, 1);
    assert.equal(getLastHistoryEntry(), 'Dice: Alice rolled 2d6: 5 (1, 4)');
  } finally {
    dom.cleanup();
  }
});

test('every die settles on the rolled faces, in order, and logs the same total', async () => {
  const dom = installDom();
  try {
    const { initDiceModal } = await importFresh('../js/ui/diceModal.js', import.meta.url);
    const canvas = installDiceCanvas(dom);
    buildHistoryDom(dom.document);
    const refs = buildDiceModalDom(dom.document);
    const state = createState();
    const types = [4, 6, 8, 10, 12, 20];
    const rolls = types.flatMap(sides => Array.from({ length: sides }, (_, i) => (i + 0.5) / sides));
    initDiceModal({ state, rng: createRng(rolls) });
    dom.click(refs.toggleBtn);
    for (const sides of types) {
      refs.sidesSelect.value = String(sides);
      refs.qtyInput.value = String(sides);
      refs.modInput.value = '-2';
      dom.click(refs.rollBtn);
      assert.equal(refs.rollBtn.disabled, true);
      canvas.frame(0);
      canvas.frame(400);
      canvas.frame(1500);
      await dom.flush(1);
      const values = Array.from({ length: sides }, (_, i) => i + 1);
      const sum = sides * (sides + 1) / 2;
      const detail = `${sum - 2} (${values.join(', ')}) [${sum}-2=${sum - 2}]`;
      assert.deepEqual(canvas.values(), values);
      assert.ok(canvas.allUpright(), `d${sides} results should face straight up with upright numbers`);
      assert.equal(refs.resultEl.textContent, `${sides}d${sides}-2 -> ${detail}`);
      assert.equal(getLastHistoryEntry(), `Dice: Alice rolled ${sides}d${sides}-2: ${detail}`);
      assert.equal(refs.rollBtn.disabled, false);
    }
    assert.equal(state.cardHistory.length, types.length);
  } finally {
    dom.cleanup();
  }
});

test('Snake Eyes opens the dice roller and only completed rolls enter history', async () => {
  const dom = installDom();
  try {
    const { initDiceModal } = await importFresh('../js/ui/diceModal.js', import.meta.url);
    const { showCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
    const canvas = installDiceCanvas(dom);
    const { document } = dom;
    buildHistoryDom(document);
    const refs = buildDiceModalDom(document);
    const state = createState();
    initDiceModal({ state, rng: createRng([0.5, 0.5, 0, 0, 0.9]) });
    const modal = document.createElement('div');
    modal.id = 'card-action-modal';
    const panel = document.createElement('div');
    panel.className = 'modal__panel';
    for (const id of ['message', 'actions', 'tool']) {
      const child = document.createElement(id === 'tool' ? 'button' : 'div');
      child.id = `card-action-${id}`;
      panel.appendChild(child);
    }
    append(document.body, append(modal, panel));
    document.body.matches = () => false;
    const card = gameData.special.subcategories.find(entry => entry.name === 'Snake Eyes');
    showCardActionModal({ card });
    const tool = document.getElementById('card-action-tool');
    assert.equal(tool.textContent, 'Open Dice');
    dom.click(tool);
    assert.equal(modal.classList.contains('is-open'), false);
    assert.equal(refs.modal.classList.contains('is-open'), true);
    refs.sidesSelect.value = '6';
    refs.qtyInput.value = '2';
    dom.click(refs.rollBtn);
    canvas.frame(0);
    dom.click(refs.quickBtn);
    canvas.frame(10);
    canvas.frame(2000);
    await dom.flush(1);
    assert.deepEqual(canvas.values(), [1, 1]);
    assert.equal(getLastHistoryEntry(), 'Dice: Alice rolled 2d6: 2 (1, 1)');
    dom.click(refs.rollBtn);
    canvas.frame(2100);
    dom.keydown(document, 'Escape');
    dom.click(refs.toggleBtn);
    await dom.flush(1);
    assert.equal(state.cardHistory.length, 1);
    assert.equal(refs.resultEl.textContent, '-');
    assert.equal(refs.rollBtn.disabled, false);
    assert.equal(document.querySelectorAll('canvas').length, 1);
  } finally {
    dom.cleanup();
  }
});

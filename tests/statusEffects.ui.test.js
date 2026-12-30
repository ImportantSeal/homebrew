import test from 'node:test';
import assert from 'node:assert/strict';

import { gameData } from '../js/gameData.js';
import { createEffect, tickEffects } from '../js/logic/effects.js';
import { createEffectsPanelController } from '../js/game/controller/effectsPanel.js';
import { initCoinFlipModal } from '../js/ui/coinFlipModal.js';
import { renderStatusEffects } from '../js/ui/statusEffects.js';
import { getCardInstruction } from '../js/utils/cardDisplay.js';
import { installDom } from './domHarness.js';

function numberedAmounts(text) {
  return Array.from(
    text.matchAll(/\b(drink|give)s? (\d+)\b/gi),
    ([, action, amount]) => `${action.toLowerCase()} ${amount}`
  ).sort();
}

test('active cards display their descriptions and keep manual removal available', () => {
  const dom = installDom();

  try {
    const panel = dom.document.createElement('div');
    panel.id = 'status-effects';
    dom.document.body.appendChild(panel);
    const leftHand = createEffect('LEFT_HAND', 3);
    const pot = createEffect('PRESSURE_COOKER', 7);
    const removals = [];

    renderStatusEffects({ players: [{ name: 'Alice', shield: true }], effects: [pot, leftHand] }, {
      onRemoveEffect: (data) => removals.push(data)
    });

    const cards = panel.querySelectorAll('.effect-card');
    assert.deepEqual(Array.from(cards, (card) => card.querySelector('.effect-title').textContent), [
      'Pressure Cooker', 'Left Hand Rule'
    ]);
    assert.equal(panel.querySelector('dialog'), null);
    assert.match(cards[1].querySelector('.effect-desc').textContent, /LEFT hand/);
    dom.click(cards[1].querySelector('.effect-remove'));
    assert.deepEqual(removals, [{ effect: leftHand, label: 'Left Hand Rule' }]);
    assert.match(panel.querySelector('.status-chip').textContent, /Shield/);
  } finally {
    dom.cleanup();
  }
});

test('the fourth effect triggers scrolling and the limit follows the first three card heights', (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const originalObserver = globalThis.ResizeObserver;
  const observedCards = [];
  let resize;
  globalThis.ResizeObserver = class {
    constructor(callback) { resize = callback; }
    observe(card) { observedCards.push(card); }
    disconnect() { observedCards.length = 0; }
  };
  t.after(() => {
    if (originalObserver === undefined) delete globalThis.ResizeObserver;
    else globalThis.ResizeObserver = originalObserver;
  });

  const panel = dom.document.createElement('div');
  panel.id = 'status-effects';
  dom.document.body.appendChild(panel);
  panel.setBoundingClientRect({ top: 90 });
  const effects = ['LEFT_HAND', 'NO_PHONE_TOUCH', 'INFLATION', 'FORMAL_DINNER']
    .map((type) => createEffect(type, 4));
  const state = { players: [{ name: 'Alice', shield: true }], effects: [] };

  for (let count = 1; count <= effects.length; count += 1) {
    state.effects = effects.slice(0, count);
    renderStatusEffects(state);
    const list = panel.querySelector('.effects-list');
    assert.equal(list.childElementCount, count);
    assert.equal(panel.classList.contains('is-scrollable'), count === 4);
    assert.equal(panel.getAttribute('tabindex'), count === 4 ? '0' : null);
    assert.equal(list.getAttribute('tabindex'), null);
  }

  const list = panel.querySelector('.effects-list');
  assert.deepEqual(observedCards, Array.from(list.children).slice(0, 3));
  observedCards[0].setBoundingClientRect({ top: 100, bottom: 145 });
  observedCards[1].setBoundingClientRect({ top: 150, bottom: 205 });
  observedCards[2].setBoundingClientRect({ top: 210, bottom: 270 });
  resize();
  assert.equal(panel.style.getPropertyValue('--effects-visible-bottom'), '180px');
  assert.match(panel.querySelector('.status-chip').textContent, /Shield/);

  panel.scrollTop = 30;
  observedCards[0].setBoundingClientRect({ top: 70, bottom: 115 });
  observedCards[2].setBoundingClientRect({ top: 180, bottom: 255 });
  resize();
  assert.equal(panel.style.getPropertyValue('--effects-visible-bottom'), '195px');

  state.effects[0].remainingTurns -= 1;
  renderStatusEffects(state);
  assert.equal(panel.scrollTop, 30);

  state.effects.pop();
  renderStatusEffects(state);
  assert.equal(observedCards.length, 0);
  assert.equal(panel.style.getPropertyValue('--effects-visible-bottom'), '');
});

test('active effects show the same numbered drink and give amounts as their cards', () => {
  const dom = installDom();

  try {
    const panel = dom.document.createElement('div');
    panel.id = 'status-effects';
    dom.document.body.appendChild(panel);

    const players = [{ name: 'Alice' }, { name: 'Bob' }];
    for (const card of gameData.special.subcategories.filter((entry) => entry.effect)) {
      const { type, turns, needsTarget, untilNextTurn } = card.effect;
      const effect = createEffect(type, turns, {
        sourceIndex: 0,
        targetIndex: needsTarget ? 1 : null,
        untilNextTurn
      });
      renderStatusEffects({ players, effects: [effect] });

      const description = panel.querySelector('.effect-desc').textContent;
      assert.deepEqual(numberedAmounts(description), numberedAmounts(getCardInstruction(card)), card.name);
      if (type === 'NAMELESS') {
        assert.match(description, /Nobody may say the name of Bob/);
        assert.equal(panel.querySelector('.effect-applies').textContent, 'Applies to: Everyone');
        assert.equal(panel.querySelector('.effect-remaining').textContent, '4 turns left');
      }
    }
  } finally {
    dom.cleanup();
  }
});

test('Pressure Cooker grows once per turn and settles once even if closed mid-flip', async (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const add = id => {
    const node = document.createElement('div');
    node.id = id;
    document.body.appendChild(node);
    return node;
  };
  const panel = add('status-effects');
  const modal = add('coin-flip-modal');
  add('coin-flip-toggle');
  const flip = add('coin-flip-button');
  const result = add('coin-flip-result');
  const logs = [];
  const state = { players: [{ name: 'Alice' }], currentPlayerIndex: 0, effects: [] };
  const { renderEffectsPanel } = createEffectsPanelController({
    state, playerName: () => 'Alice', log: line => logs.push(line)
  });
  initCoinFlipModal({ state });
  const button = () => panel.querySelector('.pressure-pot').querySelector('button');
  for (const heads of [true, false]) {
    window.crypto = { getRandomValues: values => values.fill(heads ? 0 : 0xffffffff) };
    state.effects.push(createEffect('PRESSURE_COOKER', 7));
    renderEffectsPanel();
    assert.equal(button().disabled, true);
    for (let amount = 1; amount <= 4; amount++) {
      tickEffects(state);
      renderEffectsPanel();
      assert.equal(button().disabled, false);
      assert.match(panel.querySelector('.pressure-pot').textContent, new RegExp('Pot: ' + amount));
    }
    dom.click(button());
    if (heads) {
      await dom.flush();
      assert.match(result.textContent, /Heads.*Alice: Give 4/);
      dom.click(flip);
      await dom.flush();
    }
    dom.keydown(document, 'Escape');
    await dom.flush();
    assert.equal(modal.getAttribute('aria-hidden'), 'true');
    assert.equal(state.effects.length, 0);
    assert.equal(panel.querySelector('.pressure-pot'), null);
  }
  assert.deepEqual(logs, ['Alice: Give 4 (Pressure Cooker, Heads)', 'Alice: Drink 4 (Pressure Cooker, Tails)']);
});

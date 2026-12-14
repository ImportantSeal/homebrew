import test from 'node:test';
import assert from 'node:assert/strict';

import { gameData } from '../js/gameData.js';
import { BANK_MAX, adjustBankTotal, createEffect, getBankTotal } from '../js/logic/effects.js';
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
    const bank = createEffect('BANK', undefined, { sourceIndex: 0, untilNextTurn: true });
    const removals = [];

    renderStatusEffects({ players: [{ name: 'Alice', shield: true }], effects: [bank, leftHand] }, {
      onRemoveEffect: (data) => removals.push(data)
    });

    const cards = panel.querySelectorAll('.effect-card');
    assert.deepEqual(Array.from(cards, (card) => card.querySelector('.effect-title').textContent), [
      'The Bank', 'Left Hand Rule'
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
      if (untilNextTurn) {
        assert.equal(panel.querySelector('.effect-remaining').textContent, '2 turns left');
        assert.equal(panel.querySelector('.effect-applies').textContent, 'Bank owner: Alice');
        assert.equal(panel.querySelector('.effect-bar'), null);
      }
    }
  } finally {
    dom.cleanup();
  }
});

test('The Bank displays the remaining turns as the turn order changes', () => {
  const dom = installDom();

  try {
    const panel = dom.document.createElement('div');
    panel.id = 'status-effects';
    dom.document.body.appendChild(panel);
    const effect = createEffect('BANK', undefined, { sourceIndex: 0, untilNextTurn: true });
    const state = {
      players: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Cara' }],
      currentPlayerIndex: 1,
      effects: [effect]
    };

    renderStatusEffects(state, { onRemoveEffect: () => assert.fail('Unexpected remove action') });
    assert.equal(panel.querySelector('.effect-remaining').textContent, '2 turns left');
    assert.equal(panel.querySelector('.effect-remove'), null);
    state.currentPlayerIndex = 2;
    renderStatusEffects(state);
    assert.equal(panel.querySelector('.effect-remaining').textContent, '1 turn left');
    state.players[0].skipNextTurn = true;
    renderStatusEffects(state);
    assert.equal(panel.querySelector('.effect-remaining').textContent, '3 turns left');
  } finally {
    dom.cleanup();
  }
});

test('The Bank counter adds and removes drinks within 0 and the maximum', () => {
  const dom = installDom();

  try {
    const panel = dom.document.createElement('div');
    panel.id = 'status-effects';
    dom.document.body.appendChild(panel);
    const effect = createEffect('BANK', undefined, { sourceIndex: 0, untilNextTurn: true });
    const state = { players: [{ name: 'Alice' }, { name: 'Bob' }], currentPlayerIndex: 1, effects: [effect] };
    const render = () => renderStatusEffects(state, {
      onAdjustBank: ({ effect: bank, delta }) => {
        adjustBankTotal(bank, delta);
        render();
      }
    });
    const button = (delta) => panel.querySelectorAll(".bank-counter__button")[delta < 0 ? 0 : 1];
    const total = () => panel.querySelector('.bank-counter__total').textContent;

    render();
    assert.equal(total(), '0');
    assert.equal(button(-1).disabled, true);

    dom.click(button(1));
    dom.click(button(1));
    assert.equal(total(), '2');
    assert.equal(getBankTotal(effect), 2);

    dom.click(button(-1));
    assert.equal(total(), '1');

    for (let i = 0; i < BANK_MAX + 3; i++) {
      if (!button(1).disabled) dom.click(button(1));
    }
    assert.equal(total(), String(BANK_MAX));
    assert.equal(button(1).disabled, true);
    assert.equal(adjustBankTotal(effect, 1), false);
  } finally {
    dom.cleanup();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { gameData } from '../js/gameData.js';
import { createEffect } from '../js/logic/effects.js';
import { renderStatusEffects } from '../js/ui/statusEffects.js';
import { installDom } from './domHarness.js';

function numberedAmounts(text) {
  return Array.from(
    text.matchAll(/\b(drink|give)s? (\d+)\b/gi),
    ([, action, amount]) => `${action.toLowerCase()} ${amount}`
  ).sort();
}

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
      assert.deepEqual(numberedAmounts(description), numberedAmounts(card.instruction), card.name);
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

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
      const { type, turns, needsTarget } = card.effect;
      const effect = createEffect(type, turns, {
        sourceIndex: 0,
        targetIndex: needsTarget ? 1 : null
      });
      renderStatusEffects({ players, effects: [effect] });

      const description = panel.querySelector('.effect-desc').textContent;
      assert.deepEqual(numberedAmounts(description), numberedAmounts(card.instruction), card.name);
    }
  } finally {
    dom.cleanup();
  }
});

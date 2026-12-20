import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../js/state.js';
import { createSeededRng } from '../js/utils/rng.js';
import { dealTurnCards, pickHiddenIndexes } from '../js/logic/deck.js';

function snapshotDeal(state) {
  const cards = state.currentCards.map((card) => {
    if (card && typeof card === 'object') {
      return String(card.name || card.instruction || 'object');
    }
    return String(card);
  });

  return {
    cards,
    hiddenIndexes: state.hiddenIndexes,
    revealed: [...state.revealed]
  };
}

test('dealTurnCards uses state rng for deterministic deals', () => {
  const seed = 4242;
  const stateA = createInitialState();
  const stateB = createInitialState();

  stateA.rng = createSeededRng(seed);
  stateB.rng = createSeededRng(seed);
  stateA.includeItems = true;
  stateB.includeItems = true;

  const dealsA = [];
  const dealsB = [];

  for (let i = 0; i < 5; i += 1) {
    dealTurnCards(stateA);
    dealTurnCards(stateB);
    dealsA.push(snapshotDeal(stateA));
    dealsB.push(snapshotDeal(stateB));
  }

  assert.deepEqual(dealsA, dealsB);
});

test('Lights Out hides one card 5/12, two 4/12 and three 3/12 of the time', () => {
  const counts = Array.from({ length: 12 }, (_, i) => {
    const rolls = [(i + 0.5) / 12];
    const rng = { nextFloat: () => rolls.shift() ?? 0 };
    return pickHiddenIndexes({ lightsOut: true }, rng).length;
  });

  assert.deepEqual(counts, [1, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3]);
});

test('Lights Out hides 1-3 cards per deal and can be switched between deals', () => {
  const state = createInitialState();
  state.rng = createSeededRng(7);
  const hiddenCounts = (deals) => [...new Set(Array.from({ length: deals }, () => {
    dealTurnCards(state);
    const hidden = state.revealed.flatMap((revealed, index) => (revealed ? [] : [index]));
    assert.deepEqual([...state.hiddenIndexes].sort(), hidden);
    return hidden.length;
  }))].sort();

  assert.deepEqual(hiddenCounts(30), [1]);
  state.lightsOut = true;
  assert.deepEqual(hiddenCounts(60), [1, 2, 3]);
  state.lightsOut = false;
  assert.deepEqual(hiddenCounts(30), [1]);
});

import test from 'node:test';
import assert from 'node:assert/strict';

import { createInitialState } from '../js/state.js';
import { dealTestCards, resolveTestCard } from '../js/dev/cardTestMode.js';

test('dealTestCards stays inactive when no test card is configured', () => {
  const state = createInitialState();

  const applied = dealTestCards(state, { testCard: null, testSubcard: null });

  assert.equal(applied, false);
  assert.deepEqual(state.currentCards, []);
});

test('dealTestCards fills all cards with the selected normal deck card', () => {
  const state = createInitialState();

  const applied = dealTestCards(state, { testCard: 'drink_3', testSubcard: null });

  assert.equal(applied, true);
  assert.deepEqual(
    state.currentCards.map((card) => card.id),
    ['drink_3', 'drink_3', 'drink_3']
  );
  assert.deepEqual(state.revealed, [true, true, true]);
  assert.deepEqual(state.hiddenIndexes, []);
  assert.deepEqual(state.dittoActive, [false, false, false]);
});

test('dealTestCards shows three different cards from a list and wraps around', () => {
  const state = createInitialState();
  const testCard = ['Double Down', 'Deal with Devil', 'All-In Tax', 'Mutual Damage', 'Nameless', 'Ditto Magnet', 'Duck Race: Switcheroo', 'Ball Pit Party'];
  for (const names of [testCard.slice(0, 3), testCard.slice(3, 6), [testCard[6], testCard[7], testCard[0]]]) {
    assert.ok(dealTestCards(state, { testCard }));
    assert.deepEqual(state.currentCards.map(card => card.name), names);
    assert.ok(state.currentCards.every(card => card.testCardCategory === 'Special Card'));
  }
});

test('resolveTestCard can force one subcard inside a parent object deck', () => {
  const state = createInitialState();

  const card = resolveTestCard(state, {
    testCard: 'Special Card',
    testSubcard: 'Drink and Draw Again'
  });

  assert.equal(card.name, 'Special Card');
  assert.equal(card.testCardMode, true);
  assert.equal(card.testCardCategory, 'Special Card');
  assert.equal(card.subcategories.length, 1);
  assert.equal(card.subcategories[0].name, 'Drink and Draw Again');
});

test('a directly selected subcard keeps its board title and original category', () => {
  const state = createInitialState();
  const card = resolveTestCard(state, { testSubcard: 'Number Clash' });

  assert.equal(card.name, 'Number Clash');
  assert.equal(card.testCardCategory, 'Challenge');
  assert.deepEqual(card.subcategories.map(subcard => subcard.name), ['Number Clash']);
});

test('resolveTestCard wraps a copied object subcard into a playable test card', () => {
  const state = createInitialState();
  const subcard = {
    name: 'Quick Test',
    instruction: 'Do something specific.'
  };

  const card = resolveTestCard(state, { testCard: subcard, testSubcard: null });

  assert.equal(card.name, 'Quick Test');
  assert.equal(card.testCardMode, true);
  assert.deepEqual(card.subcategories, [subcard]);
});

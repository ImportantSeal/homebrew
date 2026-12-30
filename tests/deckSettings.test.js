import test from 'node:test';
import assert from 'node:assert/strict';
import { gameData } from '../js/gameData.js';
import { createInitialState, resetStateForNewGame } from '../js/state.js';
import { dealTurnCards } from '../js/logic/deck.js';
import { drawObjectSubcard } from '../js/logic/objectCardCycle.js';
import { getDittoEventPool, runDittoEffect } from '../js/logic/ditto.js';
import {
  buildDeck, customCardError, deckError, deckRows, deckSettings, newCustomCard,
  balanceMix, DEFAULT_MIX, readMix
} from '../js/logic/deckSettings.js';
import { randomCard } from '../js/utils/random.js';
import { createSeededRng } from '../js/utils/rng.js';

function onlyCards(...keys) {
  const rows = deckRows();
  for (const row of rows) row.enabled = keys.includes(row.key) || row.group === 'Penalty';
  return rows;
}

test('overview redistributes whole percentages and ignores empty groups', () => {
  const rows = deckRows();
  assert.deepEqual(balanceMix(rows), DEFAULT_MIX);
  for (let share = 0; share <= 100; share++) {
    const mix = balanceMix(rows, DEFAULT_MIX, 'Special', share);
    assert.equal(mix.Special, share);
    assert.equal(Object.values(mix).reduce((a, b) => a + b), 100);
  }
  const only = onlyCards('Normal:drink_1');
  assert.deepEqual(balanceMix(only), { Normal: 100, Challenge: 0, Crowd: 0, Special: 0 });
  assert.equal(readMix({ mix: { ...DEFAULT_MIX, Normal: -1 } }), DEFAULT_MIX);
});

test('saved chances drive deals and zero-share groups stay out across cycles', () => {
  const rows = onlyCards('Normal:drink_1', 'Challenge:Dare', 'Special:Mini King');
  const state = start(rows);
  for (const chance of [100, 75, 0]) {
    const mix = { Normal: 100 - chance, Challenge: chance, Crowd: 0, Special: 0 };
    state.deckSettings = JSON.parse(JSON.stringify(deckSettings(rows, mix)));
    resetStateForNewGame(state);
    let challenges = 0;
    for (let i = 0; i < 200; i++) {
      dealTurnCards(state);
      for (const card of state.currentCards) {
        if (card === state.socialCards[0]) {
          challenges++;
          assert.equal(drawObjectSubcard(state, card).event.name, 'Dare');
        } else assert.equal(card.id, 'drink_1');
      }
    }
    if (chance === 75) assert.ok(Math.abs(challenges - 450) < 40);
    else assert.equal(challenges, chance * 6);
  }
});

function start(rows) {
  const state = createInitialState();
  state.deckSettings = JSON.parse(JSON.stringify(deckSettings(rows)));
  state.players = [{ name: 'A' }, { name: 'B' }];
  state.rng = createSeededRng(42);
  return resetStateForNewGame(state);
}

test('every built-in card has an independent setting and defaults reproduce game data', () => {
  const rows = deckRows();
  assert.equal(new Set(rows.map(row => row.key)).size, rows.length);
  assert.deepEqual(deckSettings(rows), { changes: {}, custom: [] });
  assert.deepEqual(buildDeck(deckSettings(rows)), gameData);
  rows.find(row => row.key === 'Normal:drink_3').enabled = false;
  const state = start(rows);
  assert.ok(!state.normalDeck.some(card => card.name === 'Drink 3'));
  assert.ok(state.penaltyDeck.some(card => card.name === 'Drink 3'));
  assert.ok(gameData.normalDeck.some(card => card.name === 'Drink 3'));
});

test('each copy has its own relative weight and can be dealt in the same hand', () => {
  const rows = onlyCards('Normal:drink_1', 'Normal:drink_2');
  Object.assign(rows.find(row => row.key === 'Normal:drink_1'), { copies: 2, frequency: 2 });
  const state = start(rows);
  assert.equal(state.normalDeck.length, 3);
  assert.equal(randomCard(state.normalDeck, { nextFloat: () => 0.79 }).id, 'drink_1');
  assert.equal(randomCard(state.normalDeck, { nextFloat: () => 0.8 }).id, 'drink_2');
  state.includeItems = true;
  for (let i = 0; i < 10; i++) {
    dealTurnCards(state);
    assert.deepEqual(state.currentCards.map(card => card.id).sort(), ['drink_1', 'drink_1', 'drink_2']);
  }
  resetStateForNewGame(state);
  assert.equal(state.normalDeck.length, 3);
});

test('copies and relative weights survive an entire challenge cycle and a turn snapshot', () => {
  const rows = onlyCards('Challenge:Dare', 'Challenge:Compliment', 'Special:Mini King');
  rows.find(row => row.key === 'Challenge:Dare').frequency = 0.5;
  rows.find(row => row.key === 'Challenge:Compliment').copies = 2;
  rows.find(row => row.key === 'Special:Mini King').frequency = 2;
  const state = start(rows);
  assert.equal(state.socialCards[0].subcategories.length, 3);
  dealTurnCards(state);
  assert.ok(state.currentCards.every(card => [state.socialCards[0], state.special].includes(card)));
  const restored = structuredClone({ ...state, rng: null });
  const draw = () => drawObjectSubcard(restored, restored.socialCards[0], pool => pool[0]).event.name;
  assert.deepEqual(Array.from({ length: 9 }, draw), [
    'Dare', ...Array(4).fill('Compliment'), ...Array(4).fill('Mini King')
  ]);
  assert.equal(draw(), 'Dare');
});

test('custom cards survive a save and start, and a tiny deck still deals all three positions', () => {
  const rows = onlyCards();
  assert.ok(deckError(rows));
  const custom = newCustomCard('custom-story');
  assert.ok(customCardError(custom.card));
  Object.assign(custom.card, { name: 'Story', setup: '  Add a word.  ', tool: 'dice' });
  rows.push(custom);
  assert.equal(deckError(rows), '');
  const state = start(rows);
  dealTurnCards(state);
  assert.equal(state.currentCards.length, 3);
  for (const card of state.currentCards) {
    assert.equal(card.name, 'Story');
    assert.equal(card.setup, 'Add a word.');
    assert.equal(card.tool, 'dice');
  }
  for (const row of rows) if (row.group === 'Penalty') row.enabled = false;
  assert.match(deckError(rows), /Penalty/);
});

test('Ditto challenge and penalty draws respect the edited pools', () => {
  const rows = onlyCards('Challenge:Dare', 'Normal:give_1');
  for (const row of rows) {
    if (row.group === 'Penalty') row.enabled = row.card.id === 'penalty_drink_6';
  }
  const state = start(rows);
  state.dittoPending[0] = { type: 'RANDOM_CHALLENGE' };
  assert.match(runDittoEffect(state, 0).message, /Dare/);
  state.dittoPending[0] = { type: 'PENALTY_ALL' };
  assert.match(runDittoEffect(state, 0).message, /Drink 6/);
  const noChallenges = start(onlyCards('Normal:give_1'));
  assert.ok(!getDittoEventPool(noChallenges).some(event => event.type === 'RANDOM_CHALLENGE'));
});

test('bad stored options cannot inject actions, create unbounded copies or empty a deck', () => {
  const settings = {
    changes: { 'Items:shield': { copies: 1e20, frequency: -1 } },
    custom: [
      { id: 'custom-bad', name: 'Immunity', setup: 'A' },
      { id: 'custom-ok', name: 'My card', setup: 'B', action: 'BAD', tool: 'bad' }
    ]
  };
  const deck = buildDeck(settings);
  assert.deepEqual(deck.itemCards, gameData.itemCards);
  const added = deck.normalDeck.filter(card => card.custom);
  assert.equal(added.length, 1);
  assert.equal(added[0].action, undefined);
  assert.equal(added[0].tool, '');
  assert.equal(buildDeck(deckSettings(onlyCards())), gameData);
});

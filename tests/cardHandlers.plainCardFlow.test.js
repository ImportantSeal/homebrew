import test from 'node:test';
import assert from 'node:assert/strict';

import { createPlainCardFlow } from '../js/game/controller/cardHandlers/plainCardFlow.js';
import { EFFECT_TYPES } from '../js/logic/actionEffectRegistry.js';
import { createEffect } from '../js/logic/effects.js';
import { gameData } from '../js/gameData.js';

function createHarness() {
  const state = {
    currentPlayerIndex: 0,
    players: [{ name: 'A', inventory: [] }],
    includeItems: true,
    itemCards: ['Gadget']
  };

  const logs = [];
  const screens = [];
  const counts = {
    nextPlayer: 0,
    unlockUI: 0,
    renderEffectsPanel: 0,
    renderItems: 0,
    renderTurnOrder: 0,
    flashElement: 0,
    openActionScreen: 0
  };

  const flow = createPlainCardFlow({
    state,
    log: (line) => logs.push(String(line)),
    currentPlayer: () => state.players[state.currentPlayerIndex],
    nextPlayer: () => {
      counts.nextPlayer += 1;
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    },
    unlockUI: () => {
      counts.unlockUI += 1;
    },
    renderEffectsPanel: () => {
      counts.renderEffectsPanel += 1;
    },
    renderItems: () => {
      counts.renderItems += 1;
    },
    renderTurnOrder: () => {
      counts.renderTurnOrder += 1;
    },
    openActionScreen: (title, message, options) => {
      counts.openActionScreen += 1;
      screens.push({ title, options });
    },
    applyDrinkEvent: () => {},
    activateDitto: () => {},
    onDittoActivated: () => {},
    replaceCardSelectionKind: () => {},
    setBaseBackgroundScene: () => {},
    flashElement: () => {
      counts.flashElement += 1;
    },
    syncBackgroundScene: () => {}
  });

  return { state, logs, counts, screens, flow };
}

test('a custom card displays its instructions once and advances without executing its title', () => {
  const { state, counts, screens, flow } = createHarness();
  const card = { type: 'plain', custom: true, name: 'Drink 3', setup: 'Tell a story.', tool: 'dice' };
  state.rng = { nextFloat: () => assert.fail('Unexpected draw twist') };
  flow.handlePlainCard({}, card, 'normal');
  assert.deepEqual(screens, [{ title: 'Drink 3', options: { category: 'Custom', card } }]);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(counts.unlockUI, 1);
  assert.deepEqual(state.players[0].inventory, []);
});

test('plain card flow handles item acquisition', () => {
  const { state, logs, counts, flow } = createHarness();

  const cardEl = {};
  flow.handlePlainCard(cardEl, 'Gadget', 'normal');

  assert.deepEqual(state.players[0].inventory, ['Gadget']);
  assert.ok(logs.some((line) => line.includes('A acquired item: Gadget')));
  assert.equal(counts.flashElement, 1);
  assert.equal(counts.renderTurnOrder, 1);
  assert.equal(counts.renderItems, 1);
  assert.equal(counts.renderEffectsPanel, 1);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(counts.unlockUI, 1);
});

test('structured item cards keep inventory names and show their card details', () => {
  const { state, counts, screens, flow } = createHarness();
  state.itemCards = gameData.itemCards;
  const shield = state.itemCards.find(card => card.name === 'Shield');

  flow.handlePlainCard({}, shield, 'item');

  assert.deepEqual(state.players[0].inventory, ['Shield']);
  assert.deepEqual(screens, [{ title: 'Shield', options: { category: 'Item', card: shield } }]);
  assert.equal(counts.nextPlayer, 1);
});

test('Give logs the active Sidekick reminder and advances the turn without opening a screen', () => {
  const { state, logs, counts, flow } = createHarness();
  state.rng = { nextFloat: () => 0.7 };
  state.players.push({ name: 'B' }, { name: 'C' });
  state.effects = [
    createEffect(EFFECT_TYPES.SIDEKICK, 6, { sourceIndex: 0, targetIndex: 1 }),
    createEffect(EFFECT_TYPES.SIDEKICK, 0, { sourceIndex: 0, targetIndex: 2 }),
    createEffect(EFFECT_TYPES.SIDEKICK, 6, { sourceIndex: 1, targetIndex: 2 })
  ];

  flow.handlePlainCard({}, gameData.normalDeck.find(card => card.id === 'give_2'), 'give');

  assert.deepEqual(logs, ['A gives 2.', 'Sidekick: B may give 1.']);
  assert.deepEqual(state.stats.players.map(({ drinksGiven }) => drinksGiven), [2, 0, 0]);
  assert.equal(counts.openActionScreen, 0);
  assert.equal(counts.nextPlayer, 1);
});

test('Normal penalty calls wait for the Penalty Deck without opening a popup', () => {
  for (const [id, source] of [
    ['penalty_draw_single', 'card_pending'],
    ['penalty_draw_group', 'group_pending']
  ]) {
    const { state, counts, flow } = createHarness();
    state.players.push({ name: 'B' });
    flow.handlePlainCard({}, gameData.normalDeck.find(card => card.id === id), 'penaltycall');

    assert.equal(state.penaltySource, source);
    assert.equal(counts.openActionScreen, 0);
    assert.equal(counts.nextPlayer, 0);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom, importFresh } from './domHarness.js';
import { createInitialState } from '../js/state.js';
import { createEffect } from '../js/logic/effects.js';
import { EFFECT_TYPES } from '../js/logic/actionEffectRegistry.js';
import { renderCards } from '../js/ui/cards.js';
import { _resetUiCacheForDebug } from '../js/ui/uiFacade.js';

test('Redraw, Ditto and Skip Turn preserve pending card actions', async (t) => {
  const dom = installDom();
  t.after(async () => {
    await dom.flush();
    _resetUiCacheForDebug();
    dom.cleanup();
  });
  dom.window.history = { pushState() {} };
  dom.window.location = { href: 'https://example.test/' };
  dom.document.body.dataset.reducedEffects = 'true';

  function add(tag, id) {
    const element = dom.document.createElement(tag);
    element.id = id;
    dom.document.body.appendChild(element);
    return element;
  }

  const cards = [0, 1, 2].map(index => add('button', `card${index}`));
  const redraw = add('button', 'redraw-button');
  const penalty = add('button', 'penalty-deck');
  const items = add('div', 'items-board');
  const order = add('div', 'turn-order');
  add('div', 'turn-status');
  add('div', 'card-history');

  const state = createInitialState();
  state.players = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
  state.includeItems = true;
  const rolls = [];
  state.rng = { nextFloat: () => rolls.shift() ?? 0.6 };
  const { createGameController } = await importFresh('../js/game/controller.js', import.meta.url);
  createGameController({ initialState: state }).startGame();

  function forceHand(...ids) {
    state.currentCards = ids.map(id => [...state.normalDeck, ...state.itemCards].find(card => card.id === id));
    state.revealed = [true, true, true];
    state.hiddenIndexes = [];
    renderCards(state);
  }

  state.penaltyDeck = [state.penaltyDeck[0]];
  state.effects.push(
    createEffect(EFFECT_TYPES.DOUBLE_DRINKS, 5, { sourceIndex: 0, targetIndex: 0 }),
    createEffect(EFFECT_TYPES.DRINK_BUDDY, 5, { sourceIndex: 0, targetIndex: 1 })
  );
  forceHand('penalty_draw_single', 'drink_2', 'drink_1');
  const oldHand = state.currentCards;
  dom.click(redraw);
  assert.equal(state.penaltySource, 'redraw_hold');
  assert.deepEqual(state.stats.players.map(player => player.drinksTaken), [6, 6, 0]);
  dom.click(penalty);
  dom.click(cards[0]);
  assert.equal(state.penaltySource, 'redraw_hold');
  assert.equal(state.stats.players[0].cardsSelected, 0);
  await new Promise(resolve => setTimeout(resolve, 1050));
  assert.notEqual(state.currentCards, oldHand);
  dom.click(penalty);
  assert.equal(state.penaltyShown, false);

  forceHand('drink_3', 'drink_2', 'drink_1');
  rolls.push(0.01, 0.2);
  dom.click(cards[0]);
  assert.equal(state.dittoActive[0], true);
  dom.click(cards[1]);
  dom.click(penalty);
  dom.click(redraw);
  dom.click(order.querySelectorAll('.turn-player-name')[1]);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.penaltyShown, false);
  assert.equal(state.stats.players[0].cardsSelected, 1);
  cards[0].dataset.dittoTime = '0';
  dom.click(cards[0]);
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.dittoActive.some(Boolean), false);

  forceHand('skip_turn', 'drink_2', 'drink_1');
  assert.equal(cards[0].dataset.kind, 'item');
  dom.click(cards[0]);
  assert.equal(state.stats.players[1].kindCounts.item, 1);
  for (const id of ['drink_3', 'drink_4']) {
    forceHand(id, 'drink_2', 'drink_1');
    dom.click(cards[0]);
  }
  assert.equal(state.currentPlayerIndex, 1);
  forceHand('penalty_draw_group', 'drink_2', 'drink_1');
  dom.click(cards[0]);
  dom.click(items.querySelectorAll('button').find(button => button.textContent === 'Skip Turn'));
  assert.equal(state.currentPlayerIndex, 1);
  assert.deepEqual(state.players[1].inventory, ['Skip Turn']);
  assert.equal(state.penaltySource, 'group_pending');
  assert.deepEqual(state.penaltyGroup.queue, [0, 1, 2]);
});

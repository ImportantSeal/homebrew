import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom, importFresh } from './domHarness.js';
import { createInitialState } from '../js/state.js';
import { EFFECT_TYPES } from '../js/logic/actionEffectRegistry.js';
import { addHistoryEntry } from '../js/cardHistory.js';
import { _resetUiCacheForDebug } from '../js/ui/uiFacade.js';

test('Undo turn restores the previous player, hand, effects, stats and history', async (t) => {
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

  const undo = add('button', 'undo-turn-button');
  undo.hidden = true;
  const turnStatus = add('div', 'turn-status');
  const order = add('div', 'turn-order');
  const history = add('div', 'card-history');
  const card = add('button', 'card0');
  const mystery = add('button', 'card2');
  const lightsOut = add('input', 'lights-out-tools');
  const setupLightsOut = add('input', 'lights-out-setup');
  lightsOut.dataset.lightsOutToggle = '';
  setupLightsOut.dataset.lightsOutToggle = '';

  const state = createInitialState();
  state.players = [{ name: 'A' }, { name: 'B' }];
  const rollFor = (id) => (state.normalDeck.findIndex((entry) => entry.id === id) + 0.5) / state.normalDeck.length;
  const deal = (...ids) => [...ids.flatMap((id) => [0.8, rollFor(id), 0.8]), 0.8];
  const rolls = [
    ...deal('drink_3', 'drink_2', 'drink_1'),
    ...deal('drink_1', 'drink_2', 'drink_3'),
    0.5,
    ...deal('drink_2', 'drink_1', 'drink_3')
  ];
  state.rng = { nextFloat: () => rolls.shift() ?? 0.9 };

  const { createGameController } = await importFresh('../js/game/controller.js', import.meta.url);
  const controller = createGameController({ initialState: state });
  // The setup toggle works before the game starts and the choice carries over.
  setupLightsOut.checked = true;
  setupLightsOut.dispatchEvent({ type: 'change' });
  assert.equal(state.lightsOut, true);
  assert.equal(lightsOut.checked, true);
  setupLightsOut.checked = false;
  setupLightsOut.dispatchEvent({ type: 'change' });
  controller.startGame();
  assert.equal(undo.hidden, true);

  state.effects.push({ id: 'test-effect', type: EFFECT_TYPES.FORMAL_DINNER, remainingTurns: 1 });
  addHistoryEntry(state, 'Earlier card', { kind: 'special' });
  dom.click(order.querySelectorAll('.turn-player-name')[1]);
  const previousHand = structuredClone(state.currentCards);
  const previousStats = structuredClone(state.stats);
  const previousHistory = Array.from(history.children);
  const previousEntryCount = state.historyEntryCount;
  assert.equal(state.currentPlayerIndex, 1);
  assert.deepEqual(state.hiddenIndexes, [2]);

  dom.click(card);
  const nextHand = structuredClone(state.currentCards);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(order.querySelector('.turn-player-name--current').dataset.index, '0');
  assert.equal(state.effects.length, 0);
  assert.equal(state.stats.players[1].drinksTaken, 1);
  assert.equal(undo.hidden, false);

  // Switching Lights Out mid-game leaves the dealt cards alone and survives undo.
  const setLightsOut = (enabled) => {
    lightsOut.checked = enabled;
    lightsOut.dispatchEvent({ type: 'change' });
  };
  setLightsOut(true);
  assert.deepEqual(state.currentCards, nextHand);

  dom.click(undo);
  assert.equal(state.lightsOut, true);
  setLightsOut(false);
  assert.equal(state.lightsOut, false);
  assert.equal(state.currentPlayerIndex, 1);
  const currentPlayerButton = order.querySelector('.turn-player-name--current');
  assert.equal(currentPlayerButton.dataset.index, '1');
  assert.equal(currentPlayerButton.getAttribute('aria-current'), 'true');
  assert.equal(turnStatus.textContent, "B's turn");
  assert.equal(dom.document.activeElement, currentPlayerButton);
  assert.deepEqual(state.currentCards, previousHand);
  assert.deepEqual(state.revealed, [true, true, false]);
  assert.equal(state.effects[0].remainingTurns, 1);
  assert.deepEqual(state.stats, previousStats);
  assert.equal(state.historyEntryCount, previousEntryCount);
  assert.deepEqual(Array.from(history.children), previousHistory);
  assert.ok(history.lastElementChild.classList.contains('is-latest'));
  assert.equal(undo.hidden, true);

  dom.click(card);
  assert.deepEqual(state.currentCards, nextHand);
  assert.equal(undo.hidden, false);
  dom.click(mystery);
  assert.equal(state.revealed[2], true);
  assert.equal(undo.hidden, true);
  dom.click(undo);
  assert.equal(state.currentPlayerIndex, 0);
});

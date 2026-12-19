import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom, importFresh } from './domHarness.js';
import { buildEffectEndNotice, buildEffectStartCard } from '../js/game/controller/effectNotices.js';
import { createEffect, onDittoActivated, tickEffects } from '../js/logic/effects.js';
import { EFFECT_TYPES } from '../js/logic/actionEffectRegistry.js';
import { createInitialState } from '../js/state.js';
import { getCardOutcomeLabel } from '../js/utils/cardDisplay.js';
import { _resetUiCacheForDebug } from '../js/ui/uiFacade.js';

const players = () => [{ name: 'Aino' }, { name: 'Bob' }, { name: 'Cid' }];

test('effect start card names the chosen players and shows the duration', () => {
  const state = { players: players() };
  const effect = createEffect(EFFECT_TYPES.DRINK_BUDDY, 5, { sourceIndex: 0, targetIndex: 1 });

  assert.deepEqual(buildEffectStartCard(state, effect), {
    setup: 'Bob drinks whenever Aino drinks.',
    duration: 5
  });
});

test('effect end notice names who the effect applied to', () => {
  const state = { players: players() };
  const effect = createEffect(EFFECT_TYPES.DRINK_BUDDY, 5, { sourceIndex: 0, targetIndex: 1 });

  assert.deepEqual(buildEffectEndNotice(state, effect, 2), {
    title: 'Drink Buddy',
    card: { setup: 'This effect has ended.', note: 'Link: Aino -> Bob' }
  });
  const tableRule = createEffect(EFFECT_TYPES.LEFT_HAND, 6, { sourceIndex: 0 });
  assert.equal(buildEffectEndNotice(state, tableRule, 0).card.note, 'Applied to: Everyone');
});

test('Pressure Cooker end notice names the player on the last turn', () => {
  const state = { players: players() };
  const effect = createEffect(EFFECT_TYPES.PRESSURE_COOKER, 7);

  const { title, card } = buildEffectEndNotice(state, effect, 2);
  assert.equal(title, 'Pressure Cooker');
  assert.equal(card.outcomes[0].condition, 'If the pot is still closed');
  assert.deepEqual(card.outcomes.map(getCardOutcomeLabel), ['Cid · Drink the pot']);
});

test('tickEffects returns the effects that ran out', () => {
  const state = { players: players(), effects: [] };
  const ending = { id: 'a', type: EFFECT_TYPES.LEFT_HAND, remainingTurns: 1 };
  const lasting = { id: 'b', type: EFFECT_TYPES.NO_NAMES, remainingTurns: 2 };
  state.effects.push(ending, lasting);

  assert.deepEqual(tickEffects(state), [ending]);
  assert.deepEqual(state.effects, [lasting]);
  assert.deepEqual(tickEffects({ effects: [] }), []);
});

test('Ditto Bait and Ditto Magnet return named rows for the Ditto popup', () => {
  const state = { players: players(), effects: [], stats: { players: [], updatedAt: 0 } };
  state.effects.push(
    createEffect(EFFECT_TYPES.DITTO_BAIT, 3, { sourceIndex: 1 }),
    createEffect(EFFECT_TYPES.DITTO_MAGNET, 3, { sourceIndex: 2, targetIndex: 0 })
  );

  const rows = onDittoActivated(state, 0, () => {});
  assert.deepEqual(rows.map(getCardOutcomeLabel), [
    'Bob · Give 6 (Ditto Bait)',
    'Aino · Shot (Ditto Magnet)'
  ]);
});

test('an effect that runs out at the end of a turn opens an Effect Ended popup', async (t) => {
  const dom = installDom();
  t.after(async () => {
    await dom.flush();
    _resetUiCacheForDebug();
    dom.cleanup();
  });
  dom.window.history = { pushState() {} };
  dom.window.location = { href: 'https://example.test/' };
  dom.document.body.dataset.reducedEffects = 'true';

  function add(tag, id, parent = dom.document.body) {
    const element = dom.document.createElement(tag);
    element.id = id;
    parent.appendChild(element);
    return element;
  }

  add('div', 'turn-status');
  const order = add('div', 'turn-order');
  add('div', 'card-history');
  const card = add('button', 'card0');
  add('button', 'card2');
  const modal = add('div', 'card-action-modal');
  const panel = dom.document.createElement('div');
  panel.className = 'modal__panel';
  modal.appendChild(panel);
  const badges = add('div', 'card-action-badges', panel);
  const title = add('h2', 'card-action-title', panel);
  const message = add('div', 'card-action-message', panel);
  add('button', 'card-action-tool', panel);
  add('div', 'card-action-actions', panel);
  dom.document.body.matches = () => false;

  const state = createInitialState();
  state.players = [{ name: 'Aino' }, { name: 'Bob' }];
  const rollFor = (id) => (state.normalDeck.findIndex((entry) => entry.id === id) + 0.5) / state.normalDeck.length;
  const deal = (...ids) => [...ids.flatMap((id) => [0.8, rollFor(id), 0.8]), 0.8];
  const rolls = [...deal('drink_3', 'drink_2', 'drink_1'), ...deal('drink_1', 'drink_2', 'drink_3')];
  state.rng = { nextFloat: () => rolls.shift() ?? 0.9 };

  const { createGameController } = await importFresh('../js/game/controller.js', import.meta.url);
  const controller = createGameController({ initialState: state });
  controller.startGame();

  state.effects.push({ id: 'pot', type: EFFECT_TYPES.PRESSURE_COOKER, remainingTurns: 1 });
  dom.click(order.querySelectorAll('.turn-player-name')[1]);
  assert.equal(state.currentPlayerIndex, 1);

  dom.click(card);
  assert.equal(state.effects.length, 0);
  assert.equal(modal.classList.contains('is-open'), true);
  assert.equal(title.textContent, 'Pressure Cooker');
  assert.equal(badges.textContent, 'Effect Ended');
  const rows = [...message.querySelectorAll('.card-action__outcome-chip')].map((row) => row.textContent);
  assert.deepEqual(rows, ['Bob · Drink the pot']);
});

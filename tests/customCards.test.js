import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, resetStateForNewGame } from '../js/state.js';
import { deckSettings, deckRows, newCustomCard, customCardError } from '../js/logic/deckSettings.js';
import { drawTurnHand } from '../js/logic/deck.js';
import { getObjectCardPool } from '../js/logic/objectCardCycle.js';
import { createObjectCardFlow } from '../js/game/controller/cardHandlers/objectCardFlow.js';
import { showCustomCard } from '../js/game/controller/cardHandlers/customCard.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { tickEffects } from '../js/logic/effects.js';
import { setCardKind } from '../js/ui/cards.js';

function setup(options = {}) {
  const row = newCustomCard('custom-story');
  Object.assign(row.card, { name: 'Story', setup: 'Add a word.', ...options });
  const state = createInitialState();
  state.players = [{ name: 'Ada' }, { name: 'Bob' }];
  state.deckSettings = JSON.parse(JSON.stringify(deckSettings([...deckRows(), row])));
  state.rng = { nextFloat: () => 0.999 };
  return resetStateForNewGame(state);
}

test('custom normal cards obey player limits, including duplicate avoidance fallback', () => {
  const state = setup({ minPlayers: 3, maxPlayers: 3, tint: 'mint' });
  const draw = () => drawTurnHand(state).cards;
  assert.ok(draw().every(card => !card.custom));
  state.players.push({ name: 'Cam' });
  assert.equal(draw()[0].tint, 'mint');
  state.players.push({ name: 'Dan' });
  assert.ok(draw().every(card => !card.custom));
  assert.ok(customCardError({ ...state.normalDeck.at(-1), minPlayers: 4 }));
});

test('a custom rule in Special uses the ordinary cycle, countdown and effect lifetime', () => {
  const state = setup({
    category: 'Special', behavior: 'rule', turns: 2, target: 'random',
    countdownSeconds: 30, tool: 'dice', name: 'Secret item', setup: 'Draw a penalty card now.'
  });
  const card = getObjectCardPool(state, state.special).find(entry => entry.custom);
  assert.ok(card);
  assert.ok(!state.normalDeck.some(entry => entry.custom));
  let screen;
  const flow = createObjectCardFlow({
    state, log() {}, createBag: entries => ({ next: () => entries.find(entry => entry.custom) }),
    openActionScreen: (title, text, options) => { screen = options; }
  });
  assert.equal(flow.handleObjectCardDraw({}, state.special), true);
  assert.equal(screen.countdownSeconds, 30);
  assert.equal(screen.duration, 2);
  assert.equal(screen.card.tool, 'dice');
  assert.match(screen.card.note, /Bob/);
  assert.equal(state.penaltyShown, false);
  assert.equal(state.effects[0].targetIndex, 1);
  assert.equal(state.effects[0].instructions, card.setup);
  tickEffects(state);
  assert.equal(state.effects[0].remainingTurns, 2);
  tickEffects(state);
  assert.equal(tickEffects(state)[0].ruleName, 'Secret item');
  assert.deepEqual(state.effects, []);
});

test('bonus turns resume normal play and hidden cards never leak their tint', () => {
  const state = setup({ behavior: 'bonus', target: 'self', tint: 'violet' });
  const card = state.normalDeck.at(-1);
  const el = { dataset: {} };
  setCardKind(state, el, card, false);
  assert.equal(el.dataset.tint, 'violet');
  setCardKind(state, el, card, true);
  assert.equal(el.dataset.tint, undefined);
  showCustomCard(card, { state, log() {}, openActionScreen() {} });
  advanceTurnOrder(state, () => {});
  assert.equal(state.currentPlayerIndex, 0);
  advanceTurnOrder(state, () => {});
  assert.equal(state.currentPlayerIndex, 1);
});

test('legacy cards retain plain behavior and unsupported settings are ignored', () => {
  const data = { id: 'custom-old', name: 'Test', setup: 'Try this.' };
  const read = custom => deckRows({ custom: [custom] }).at(-1).card;
  const legacy = read(data);
  assert.equal(legacy.category, 'Normal');
  assert.equal(legacy.behavior, '');
  assert.deepEqual(read({ ...data, action: 'BAD', category: 'Items', behavior: 'BAD',
    target: 'BAD', tint: 'BAD', turns: -1, countdownSeconds: 9999 }), legacy);
});

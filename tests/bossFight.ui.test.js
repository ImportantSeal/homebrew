import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom, importFresh } from './domHarness.js';
import { createInitialState } from '../js/state.js';
import { closeCardActionModal, isCardActionModalOpen } from '../js/ui/cardActionModal.js';
import { _resetUiCacheForDebug } from '../js/ui/uiFacade.js';

async function setup(t) {
  const dom = installDom();
  t.after(async () => {
    closeCardActionModal();
    await dom.flush();
    _resetUiCacheForDebug();
    dom.cleanup();
  });
  const { document, window, click } = dom;
  window.history = { pushState() {} };
  window.location = { href: 'https://example.test/' };
  document.body.dataset.reducedEffects = 'true';
  document.body.matches = () => false;

  function add(tag, id, parent = document.body) {
    const element = document.createElement(tag);
    element.id = id;
    parent.appendChild(element);
    return element;
  }

  const game = add('div', 'game-container');
  const meter = add('div', 'boss-meter', game);
  for (const id of ['name', 'turn', 'value', 'move', 'modifiers', 'fill', 'last-play']) {
    add('div', 'boss-' + id, meter);
  }
  const switches = ['setup', 'tools'].map(id => add('input', id));
  switches.forEach(input => { input.dataset.bossToggle = ''; });
  const toggle = (checked, index = 0) => {
    switches[index].checked = checked;
    switches[index].dispatchEvent({ type: 'change' });
  };
  const cards = [0, 1, 2].map(index => add('button', 'card' + index, game));
  add('div', 'turn-status', game);
  add('div', 'turn-order', game);
  add('div', 'card-history', game);
  const penalty = add('button', 'penalty-deck', game);
  const undo = add('button', 'undo-turn-button', game);
  const modal = add('div', 'card-action-modal');
  const panel = add('div', 'panel', modal);
  panel.className = 'modal__panel';
  const actions = add('div', 'card-action-actions', panel);
  const title = add('h2', 'card-action-title', panel);
  add('div', 'card-action-message', panel);
  const state = createInitialState();
  state.players = [{ name: 'Aino' }, { name: 'Bob' }, { name: 'Cleo' }];
  const rolls = [];
  state.rng = { nextFloat: () => rolls.shift() ?? 0.8 };
  const { createGameController } = await importFresh('../js/game/controller.js', import.meta.url);
  const controller = createGameController({ initialState: state });
  assert.equal(switches[0].checked, false);
  toggle(true);
  assert.equal(switches[1].checked, true);
  controller.startGame();

  function pick(id) {
    state.currentCards[0] = state.normalDeck.find(card => card.id === id);
    state.revealed[0] = true;
    click(cards[0]);
  }
  return { dom, state, game, switches, toggle, meter, pick, cards, penalty, undo, actions, title, rolls };
}

test('reveal, Ditto confirmation and a pending penalty cannot double-charge or interrupt the summon', async t => {
  const { dom, state, meter, switches, toggle, rolls, cards, pick, penalty, title } = await setup(t);
  const { click } = dom;
  toggle(false, 1);
  assert.equal(switches[0].checked, false);
  assert.equal(meter.hidden, true);
  pick('give_1');
  assert.equal(state.boss.charge, 0);
  toggle(true);
  const hidden = state.hiddenIndexes[0];
  click(cards[hidden]);
  assert.equal(state.boss.charge, 0);
  await new Promise(resolve => setTimeout(resolve, 730));
  rolls.push(0.1, 0.01, 0.2);
  pick('drink_1');
  assert.equal(state.dittoActive[0], true);
  assert.equal(state.boss.charge, 2);
  cards[0].dataset.dittoTime = '0';
  click(cards[0]);
  assert.equal(state.boss.charge, 2);
  closeCardActionModal();

  state.boss.charge = 499;
  pick('penalty_draw_single');
  assert.equal(state.boss.charge, 500);
  assert.equal(state.boss.fight, null);
  click(cards[1]);
  assert.equal(state.boss.fight, null);
  click(penalty);
  assert.equal(state.penaltyShown, true);
  await new Promise(resolve => setTimeout(resolve, 380));
  click(penalty);
  assert.equal(state.boss.fight.turn, 1);
  assert.equal(title.textContent, 'Krapula is here!');
  assert.equal(switches[1].disabled, true);
  click(cards[1]);
  assert.equal(state.boss.fight.turn, 1);
});

test('boss turns deal damage, preserve the normal game and support undo through victory and defeat', async t => {
  const { dom, state, game, pick, cards, penalty, undo, title } = await setup(t);
  const { click } = dom;
  state.boss.charge = 499;
  state.effects.push({ type: 'formal_dinner', remainingTurns: 4 });
  state.players[1].swappedHand = {
    from: 'Aino', hand: { cards: state.normalDeck.slice(2, 5), hiddenIndexes: [2] }
  };
  pick('drink_2');
  assert.ok(game.classList.contains('boss-fight'));
  closeCardActionModal();
  const fight = state.boss.fight;
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.effects[0].remainingTurns, 3);
  assert.ok(state.players[1].swappedHand);
  click(penalty);
  assert.equal(state.penaltyShown, false);

  fight.strikes = [{ turn: 3, target: 'all', drinks: 3 }];
  const give = state.currentCards[1].give.amount;
  click(cards[1]);
  assert.equal(fight.turn, 2);
  assert.equal(fight.hp, 50 - give);
  assert.equal(state.stats.players[1].drinksGiven, give);
  assert.equal(isCardActionModalOpen(), false);

  const hand = structuredClone(state.currentCards);
  const before = structuredClone(state.stats);
  const drink = state.currentCards[0].drink.amount;
  click(cards[0]);
  assert.equal(fight.turn, 3);
  assert.equal(fight.hp, 50 - give - drink);
  assert.equal(state.stats.players[2].drinksTaken, drink);
  click(undo);
  assert.equal(state.boss.fight.turn, 2);
  assert.deepEqual(state.currentCards, hand);
  assert.deepEqual(state.stats, before);
  dom.document.activeElement?.blur();
  assert.equal(state.effects[0].remainingTurns, 3);

  // Turn 2: Power Up. Turn 3: a doubled hit, then Krapula hits everyone.
  assert.equal(state.currentCards[2].powerUp, true);
  assert.match(dom.document.getElementById('boss-move').textContent, /Next turn: Krapula hits everyone – drink 3/);
  click(cards[2]);
  assert.equal(state.boss.fight.powered, true);
  assert.equal(state.boss.fight.hp, 50 - give);
  assert.equal(cards[0].getAttribute('aria-label'), `Drink ${state.currentCards[0].drink.amount}, ${state.currentCards[0].drink.amount * 2} damage (×2)`);
  const taken = state.stats.players.map(p => p.drinksTaken);
  const doubled = state.currentCards[0].drink.amount * 2;
  click(cards[0]);
  assert.equal(title.textContent, 'Krapula hits back!');
  assert.equal(state.boss.fight.hp, 50 - give - doubled);
  assert.equal(state.boss.fight.turn, 4);
  assert.deepEqual(state.stats.players.map(p => p.drinksTaken), taken.map((n, i) => n + 3 + (i === 0 ? doubled / 2 : 0)));
  closeCardActionModal();
  dom.document.activeElement?.blur();

  state.boss.fight.hp = 1;
  click(cards[0]);
  assert.equal(title.textContent, 'Hangover cured!');
  assert.equal(state.boss.wins, 1);
  assert.equal(state.boss.charge, 0);
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.players[1].swappedHand, undefined);
  assert.deepEqual(state.currentCards, state.normalDeck.slice(2, 5));
  assert.deepEqual(state.hiddenIndexes, [2]);
  assert.equal(game.classList.contains('boss-fight'), false);
  closeCardActionModal();
  click(undo);
  assert.equal(state.boss.wins, 0);
  assert.equal(state.boss.fight.turn, 4);
  assert.ok(game.classList.contains('boss-fight'));
  assert.ok(state.players[1].swappedHand);

  dom.document.activeElement?.blur();
  state.boss.fight.turn = 15;
  state.boss.fight.hp = 40;
  click(cards[0]);
  assert.equal(title.textContent, 'Krapula wins!');
  assert.match(dom.document.getElementById('card-action-message').textContent, /Everyone · 2 shots/);
  assert.equal(state.boss.escapes, 1);
  assert.equal(state.boss.fight, null);
});

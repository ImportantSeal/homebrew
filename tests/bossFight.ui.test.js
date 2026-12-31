import test from 'node:test';
import { BOSS_TURNS, SUMMON_TARGET } from '../js/logic/bossFight.js';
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
  add('div', 'next-action-notification', game);
  const meter = add('div', 'boss-meter', game);
  add('p', 'boss-weakness', meter);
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
  const charge = state.boss.charge;
  assert.ok(charge > 0);
  cards[0].dataset.dittoTime = '0';
  click(cards[0]);
  assert.equal(state.boss.charge, charge);
  closeCardActionModal();

  state.boss.charge = SUMMON_TARGET - 1;
  pick('penalty_draw_single');
  assert.equal(state.boss.charge, SUMMON_TARGET);
  assert.equal(state.boss.fight, null);
  click(cards[1]);
  assert.equal(state.boss.fight, null);
  click(penalty);
  assert.equal(state.penaltyShown, true);
  await new Promise(resolve => setTimeout(resolve, 380));
  click(penalty);
  assert.equal(state.boss.fight.turn, 1);
  assert.equal(title.textContent, 'Krapula is here!');
  const intro = dom.document.getElementById('card-action-message').textContent;
  assert.match(intro, /45 damage.*14 turns.*2 shots/);
  assert.doesNotMatch(intro, /combo|Power Up|Coffee/i);
  assert.equal(dom.document.getElementById('boss-last-play').hidden, true);
  assert.equal(switches[1].disabled, true);
  click(cards[1]);
  assert.equal(state.boss.fight.turn, 1);
});

test('Hijacked Turn explains both hands and grants one bonus turn before normal play resumes', async t => {
  const { dom, state, cards, title, pick, toggle } = await setup(t);
  toggle(false);
  const notice = dom.document.getElementById('next-action-notification');
  state.dittoActive[0] = true;
  state.dittoPending[0] = { type: 'HIJACKED_TURN' };
  cards[0].dataset.dittoTime = '0';
  dom.click(cards[0]);
  assert.equal(title.textContent, 'Hijacked Turn');
  assert.equal(dom.document.getElementById('card-action-modal').dataset.variant, 'ditto-hijack');
  const message = dom.document.getElementById('card-action-message').textContent;
  assert.match(message, /Aino.*Bob gets an extra turn/);
  assert.match(message, /Regular turn.*Bonus turn.*fresh hand/);
  closeCardActionModal();
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(notice.hidden, false);
  assert.match(notice.getAttribute('aria-label'), /Bob.*bonus turn/);
  const firstHand = state.currentCards;
  pick('drink_1');
  assert.equal(state.currentPlayerIndex, 1);
  assert.notEqual(state.currentCards, firstHand);
  assert.equal(notice.hidden, true);
  pick('drink_1');
  assert.equal(state.currentPlayerIndex, 2);
});

test('Everybody Drinks doubles only damage and only charges each player once', async t => {
  const { dom, state, pick, cards, rolls } = await setup(t);
  state.boss.charge = SUMMON_TARGET - 1;
  pick('drink_2');
  closeCardActionModal();
  const fight = state.boss.fight;
  rolls.push(0.1, 0.1, 0.1);
  dom.click(cards[2]);
  assert.equal(cards[2].getAttribute('aria-label'), 'Everybody drinks 1, 6 damage (×2)');
  const before = state.stats.players.map(p => p.drinksTaken);
  dom.click(cards[2]);
  assert.equal(fight.hp, fight.maxHP - 6);
  assert.deepEqual(state.stats.players.map(p => p.drinksTaken), before.map(n => n + 1));
  assert.ok(!state.currentCards[2].powerUp);
});

test('Coffee grants two hands, Risk It replays on undo and Water costs no drinks', async t => {
  const { dom, state, pick, cards, rolls, undo } = await setup(t);
  state.boss.charge = SUMMON_TARGET - 1;
  pick('drink_2');
  closeCardActionModal();
  const deal = third => rolls.push(0.1, 0.1, third);
  deal(0.56);
  dom.click(cards[0]);
  const hp = state.boss.fight.hp;
  const before = state.stats.players.map(p => p.drinksTaken);
  assert.equal(cards[2].getAttribute('aria-label'), 'Coffee, Play twice');
  assert.equal(cards[2].dataset.kind, 'special');
  deal(0.35);
  dom.click(cards[2]);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(state.boss.fight.turn, 2);
  assert.equal(cards[2].getAttribute('aria-label'), 'Risk It, 50% · 6 or 0 dmg');
  rolls.push(0.3);
  deal(0.45);
  dom.click(cards[2]);
  assert.equal(state.boss.fight.hp, hp - 6);
  dom.click(undo);
  assert.ok(state.boss.fight.bonusPick);
  dom.document.activeElement?.blur();
  dom.click(cards[2]);
  assert.equal(state.boss.fight.hp, hp - 6);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(state.boss.fight.turn, 2);
  assert.equal(cards[2].getAttribute('aria-label'), 'Water, 2 damage');
  deal(0.56);
  dom.click(cards[2]);
  assert.notEqual(state.currentCards[2].special, 'coffee');
  assert.equal(state.boss.fight.hp, hp - 8);
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(state.boss.fight.turn, 3);
  assert.deepEqual(state.stats.players.map(p => p.drinksTaken), before);
  dom.click(cards[0]);
  const weakness = dom.document.getElementById('boss-weakness');
  assert.equal(weakness.hidden, false);
  assert.match(weakness.textContent, /Misery Loves Company.*Everybody Drinks \+2.*2 turns/);
});

test('combo preview, hit and undo agree without extra drinks', async t => {
  const { dom, state, pick, cards, rolls, undo } = await setup(t);
  state.boss.charge = SUMMON_TARGET - 1;
  pick('drink_2');
  closeCardActionModal();
  dom.click(cards[0]);
  rolls.push(0.1, 0.1, 0.1);
  dom.click(cards[1]);
  const meter = dom.document.getElementById('boss-move');
  assert.match(meter.textContent, /Combo 2\/3/);
  assert.match(meter.textContent, /✓ Drink.*✓ Give.*Everybody.*\+2/);
  assert.equal(dom.document.getElementById('boss-modifiers').textContent, '');
  assert.equal(cards[2].getAttribute('aria-label'), 'Everybody drinks 1, Combo · 5 damage');
  const before = state.stats.players.map(p => p.drinksTaken);
  const hp = state.boss.fight.hp;
  dom.click(cards[2]);
  assert.equal(state.boss.fight.hp, hp - 5);
  assert.deepEqual(state.stats.players.map(p => p.drinksTaken), before.map(n => n + 1));
  assert.match(meter.textContent, /Combo 0\/3/);
  dom.click(undo);
  assert.deepEqual(state.boss.fight.combo, ['Drink', 'Give']);
  assert.equal(state.boss.fight.hp, hp);
  assert.match(meter.textContent, /Combo 2\/3/);
});

test('boss turns deal damage, preserve the normal game and support undo through victory and defeat', async t => {
  const { dom, state, game, pick, cards, penalty, undo, title } = await setup(t);
  const { click } = dom;
  state.boss.charge = SUMMON_TARGET - 1;
  state.effects.push({ type: 'formal_dinner', remainingTurns: 4 });
  state.players[1].swappedHand = {
    from: 'Aino', hand: { cards: state.normalDeck.slice(2, 5), hiddenIndexes: [2] }
  };
  pick('drink_2');
  assert.ok(game.classList.contains('boss-fight'));
  closeCardActionModal();
  const fight = state.boss.fight;
  assert.equal(dom.document.getElementById('boss-fill').style.width, '100%');
  assert.equal(dom.document.getElementById('boss-value').textContent, '45 HP');
  assert.equal(state.currentPlayerIndex, 1);
  assert.equal(state.effects[0].remainingTurns, 3);
  assert.ok(state.players[1].swappedHand);
  click(penalty);
  assert.equal(state.penaltyShown, false);

  const give = state.currentCards[1].give.amount;
  click(cards[1]);
  assert.equal(fight.turn, 2);
  assert.equal(fight.hp, fight.maxHP - give);
  assert.equal(state.stats.players[1].drinksGiven, give);
  assert.equal(isCardActionModalOpen(), false);

  const hand = structuredClone(state.currentCards);
  const before = structuredClone(state.stats);
  const drink = state.currentCards[0].drink.amount;
  click(cards[0]);
  assert.equal(fight.turn, 3);
  assert.equal(fight.hp, fight.maxHP - give - drink);
  assert.equal(state.stats.players[2].drinksTaken, drink);
  click(undo);
  assert.equal(state.boss.fight.turn, 2);
  assert.deepEqual(state.currentCards, hand);
  assert.deepEqual(state.stats, before);
  dom.document.activeElement?.blur();
  assert.equal(state.effects[0].remainingTurns, 3);

  // Turn 2: Power Up. Turn 3: a doubled hit.
  assert.equal(state.currentCards[2].powerUp, true);
  click(cards[2]);
  assert.equal(state.boss.fight.powered, true);
  assert.equal(state.boss.fight.hp, fight.maxHP - give);
  assert.equal(cards[0].getAttribute('aria-label'), `Drink ${state.currentCards[0].drink.amount}, ${state.currentCards[0].drink.amount * 2} damage (×2)`);
  const taken = state.stats.players.map(p => p.drinksTaken);
  const doubled = state.currentCards[0].drink.amount * 2;
  click(cards[0]);
  assert.equal(isCardActionModalOpen(), false);
  assert.equal(state.boss.fight.hp, fight.maxHP - give - doubled);
  assert.equal(state.boss.fight.turn, 4);
  assert.deepEqual(state.stats.players.map(p => p.drinksTaken), taken.map((n, i) => n + (i === 0 ? doubled / 2 : 0)));
  closeCardActionModal();
  dom.document.activeElement?.blur();

  state.boss.fight.hp = 1;
  const damageBefore = state.stats.players.map(p => p.bossDamage);
  click(cards[0]);
  assert.equal(title.textContent, 'Hangover cured!');
  const results = dom.document.getElementById('card-action-message');
  assert.match(results.textContent, /Fight awards.*Damage Dealer.*Aino/);
  assert.match(results.textContent, /The Tank.*Aino/);
  assert.match(results.textContent, /The Bartender.*Bob/);
  assert.match(results.textContent, /Backstage Hero.*Cleo/);
  assert.deepEqual(state.stats.players.map(p => p.bossDamage), damageBefore.map((n, i) => n + (i === 1 ? 1 : 0)));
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
  assert.deepEqual(state.stats.players.map(p => p.bossDamage), damageBefore);
  assert.equal(state.boss.fight.turn, 4);
  assert.ok(game.classList.contains('boss-fight'));
  assert.ok(state.players[1].swappedHand);

  dom.document.activeElement?.blur();
  state.boss.fight.turn = BOSS_TURNS;
  state.boss.fight.hp = fight.maxHP;
  click(cards[0]);
  assert.equal(title.textContent, 'Krapula wins!');
  assert.match(results.textContent, /Fight awards.*Damage Dealer/);
  assert.match(dom.document.getElementById('card-action-message').textContent, /Everyone · 2 shots/);
  assert.equal(state.boss.escapes, 1);
  assert.equal(state.boss.fight, null);
});

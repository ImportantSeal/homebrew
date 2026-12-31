import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, resetStateForNewGame } from '../js/state.js';
import {
  BOSS_HP, BOSS_TURNS, SUMMON_TARGET, beginBossFight, bossCardPlay,
  chargeBoss, endBossFight, playBossCard
} from '../js/logic/bossFight.js';
import { dealTurnCards } from '../js/logic/deck.js';
import { createSeededRng } from '../js/utils/rng.js';

function encounter(seed = 42) {
  const state = createInitialState();
  state.players = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
  state.rng = createSeededRng(seed);
  state.bossEnabled = true;
  state.boss.charge = SUMMON_TARGET;
  assert.equal(beginBossFight(state), true);
  return state;
}

test('Boss Fight is opt-in, rolls 1–10 on picks and caps at 500 without another roll', () => {
  const state = createInitialState();
  const rolls = [0, 0.99999, 0.5];
  state.rng = { nextFloat: () => rolls.shift() };
  assert.equal(state.bossEnabled, false);
  chargeBoss(state);
  assert.equal(state.boss.charge, 0);
  assert.equal(rolls.length, 3);
  state.bossEnabled = true;
  chargeBoss(state);
  assert.equal(state.boss.charge, 1);
  chargeBoss(state);
  assert.equal(state.boss.charge, 11);
  state.boss.charge = 499;
  assert.equal(beginBossFight(state), false);
  chargeBoss(state);
  chargeBoss(state);
  assert.equal(state.boss.charge, 500);
  assert.equal(state.boss.gain, 6);
  assert.equal(rolls.length, 0);
});

test('fight hands only hold visible Drink and Give cards, even with an edited deck', () => {
  const state = encounter();
  state.lightsOut = true;
  state.normalDeck = [];
  assert.equal(beginBossFight(state), false);
  for (let turn = 1; turn <= BOSS_TURNS; turn++) {
    state.boss.fight.turn = turn;
    dealTurnCards(state);
    const [drink, give, any] = state.currentCards;
    assert.ok(drink.drink.amount >= 1 && drink.drink.amount <= 6 && !drink.give);
    assert.ok(give.give.amount >= 1 && give.give.amount <= 3 && !give.drink);
    assert.ok(Boolean(any.drink) !== Boolean(any.give));
    assert.deepEqual(state.revealed, [true, true, true]);
  }
});

test('every drink taken or given is 1 damage', () => {
  const state = encounter();
  const fight = state.boss.fight;
  const drink = state.normalDeck.find(c => c.id === 'drink_3');
  const give = state.normalDeck.find(c => c.id === 'give_2');
  assert.deepEqual(bossCardPlay(drink), { drink: 3, give: 0, damage: 3 });
  assert.deepEqual(bossCardPlay(give), { drink: 0, give: 2, damage: 2 });
  assert.equal(playBossCard(fight, drink, 'A').finished, false);
  playBossCard(fight, give, 'B');
  assert.equal(fight.hp, BOSS_HP - 5);
  assert.equal(fight.lastPlay, 'B hit Varkhos for 2!');
});

test('a kill or the last turn ends the fight, and either result resets the meter', () => {
  for (const [turn, hp] of [[2, 1], [BOSS_TURNS, 1], [BOSS_TURNS, 3]]) {
    const state = encounter();
    const fight = state.boss.fight;
    fight.turn = turn;
    fight.hp = hp;
    state.currentPlayerIndex = 1;
    const card = state.normalDeck.find(c => c.id === 'give_1');
    assert.equal(playBossCard(fight, card, 'B').finished, true);
    endBossFight(state);
    assert.equal(state.boss.charge, 0);
    assert.equal(state.boss.fight, null);
    assert.equal(state.currentPlayerIndex, 0);
    assert.equal(state.boss.wins, hp === 1 ? 1 : 0);
    assert.equal(state.boss.escapes, hp === 3 ? 1 : 0);
    chargeBoss(state);
    assert.ok(state.boss.charge > 0);
    resetStateForNewGame(state);
    assert.equal(state.bossEnabled, true);
    assert.deepEqual(state.boss, createInitialState().boss);
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, resetStateForNewGame } from '../js/state.js';
import {
  BOSS_HP, BOSS_TURNS, SUMMON_TARGET, beginBossFight, bossCardPlay,
  chargeBoss, endBossFight, playBossCard, rollStrikes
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

test('the dev charge multiplier fills the meter faster and ignores invalid values', () => {
  const state = createInitialState();
  state.bossEnabled = true;
  state.rng = { nextFloat: () => 0.5 };
  chargeBoss(state, 20);
  assert.equal(state.boss.gain, 120);
  assert.equal(state.boss.charge, 120);
  for (const bad of [0, -5, NaN, undefined]) chargeBoss(state, bad);
  assert.equal(state.boss.charge, 120 + 6 * 3 + 6);
});

test('fight hands offer Drink, Give and Power Up, even with an edited deck', () => {
  const state = encounter();
  state.lightsOut = true;
  state.normalDeck = [];
  const fight = state.boss.fight;
  assert.equal(beginBossFight(state), false);
  for (let turn = 1; turn <= BOSS_TURNS; turn++) {
    fight.turn = turn;
    fight.powered = turn % 2 === 0;
    dealTurnCards(state);
    const [drink, give, third] = state.currentCards;
    assert.ok(drink.drink.amount >= 1 && drink.drink.amount <= 6 && !drink.give);
    assert.ok(give.give.amount >= 1 && give.give.amount <= 3 && !give.drink);
    assert.deepEqual(state.revealed, [true, true, true]);
    // No Power Up while one is active or on the last turn.
    if (fight.powered || turn === BOSS_TURNS) assert.ok(Boolean(third.drink) !== Boolean(third.give));
    else assert.equal(third.powerUp, true);
  }
});

test('every drink taken or given is 1 damage, and Power Up doubles only the next hit', () => {
  const state = encounter();
  const fight = state.boss.fight;
  const drink = state.normalDeck.find(c => c.id === 'drink_3');
  const give = state.normalDeck.find(c => c.id === 'give_2');
  assert.equal(bossCardPlay(fight, drink).damage, 3);
  assert.equal(bossCardPlay(fight, give).damage, 2);
  playBossCard(fight, drink, 'A');
  assert.equal(fight.hp, BOSS_HP - 3);

  fight.turn = 2;
  dealTurnCards(state);
  const power = playBossCard(fight, state.currentCards[2], 'B');
  assert.equal(power.play.damage, 0);
  assert.equal(fight.hp, BOSS_HP - 3);
  assert.equal(fight.lastPlay, 'B powered up! Next hit ×2.');

  assert.equal(bossCardPlay(fight, give).damage, 4);
  playBossCard(fight, give, 'C');
  assert.equal(fight.hp, BOSS_HP - 7);
  assert.equal(fight.lastPlay, 'C hit Krapula for 4 (×2)!');
  playBossCard(fight, give, 'A');
  assert.equal(fight.hp, BOSS_HP - 9);
});

test('Krapula strikes 1–5 turns apart before the last turn, for 1–4 drinks to one player or everyone', () => {
  // Each strike rolls its gap, target and drinks. Turns 1, 6, 9 and 14, then past the end.
  const rolls = [0, 0.2, 0, 0.99, 0.7, 0.99, 0.5, 0.4, 0.5, 0.9, 0.9, 0.3, 0.99];
  const state = encounter();
  state.boss.fight = null;
  state.rng = { nextFloat: () => rolls.shift() };
  beginBossFight(state);
  const fight = state.boss.fight;
  assert.equal(rolls.length, 0);
  assert.deepEqual(fight.strikes, [
    { turn: 1, target: 'one', drinks: 1 }, { turn: 6, target: 'all', drinks: 4 },
    { turn: 9, target: 'one', drinks: 3 }, { turn: 14, target: 'all', drinks: 2 }
  ]);
  const card = state.normalDeck.find(c => c.id === 'drink_1');
  fight.turn = 6;
  assert.deepEqual(playBossCard(fight, card, 'A').strike, { turn: 6, target: 'all', drinks: 4 });
  fight.turn = 7;
  assert.equal(playBossCard(fight, card, 'A').strike, null);
  fight.turn = 9;
  fight.hp = 1;
  assert.equal(playBossCard(fight, card, 'A').strike, null);

  for (let seed = 1; seed <= 50; seed++) {
    const strikes = rollStrikes(createSeededRng(seed));
    assert.ok(strikes.every(({ drinks }) => drinks >= 1 && drinks <= 4));
    const turns = strikes.map(strike => strike.turn);
    turns.forEach((turn, i) => {
      const gap = turn - (turns[i - 1] ?? 0);
      assert.ok(gap >= 1 && gap <= 5 && turn < BOSS_TURNS);
    });
    assert.ok(BOSS_TURNS - (turns.at(-1) ?? 0) <= 5);
  }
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

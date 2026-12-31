import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, resetStateForNewGame } from '../js/state.js';
import {
  BOSS_TURNS, SUMMON_TARGET, beginBossFight, bossCardPlay,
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

test('Boss Fight is opt-in, rolls 1–10 on picks and caps at the summon target without another roll', () => {
  const state = createInitialState();
  const rolls = [0, 0.99999, 0.5];
  state.rng = { nextFloat: () => rolls.shift() };
  assert.equal(state.bossEnabled, false);
  chargeBoss(state, 1);
  assert.equal(state.boss.charge, 0);
  assert.equal(rolls.length, 3);
  state.bossEnabled = true;
  chargeBoss(state, 1);
  assert.equal(state.boss.charge, 1);
  chargeBoss(state, 1);
  assert.equal(state.boss.charge, 11);
  state.boss.charge = SUMMON_TARGET - 1;
  assert.equal(beginBossFight(state), false);
  chargeBoss(state, 1);
  chargeBoss(state, 1);
  assert.equal(state.boss.charge, SUMMON_TARGET);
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
  for (const bad of [0, -5, NaN, null]) chargeBoss(state, bad);
  assert.equal(state.boss.charge, 120 + 6 * 3 + 6);
});

test('HP and Drink cards scale together and stay fixed after summoning', () => {
  for (const [size, hp, limit] of [[2, 37, 3], [3, 45, 4], [4, 55, 6], [6, 61, 6], [12, 73, 6]]) {
    const state = createInitialState();
    state.players = Array.from({ length: size }, (_, i) => ({ name: String(i) }));
    state.bossEnabled = true;
    state.boss.charge = SUMMON_TARGET;
    state.rng = createSeededRng(42);
    beginBossFight(state);
    const fight = state.boss.fight;
    assert.equal(fight.hp, hp);
    assert.equal(fight.maxHP, hp);
    state.players.push({ name: 'Late arrival' });
    fight.powered = true;
    const amounts = new Set();
    for (let i = 0; i < 100; i++) {
      dealTurnCards(state);
      for (const card of state.currentCards) {
        if (card.drink) amounts.add(card.drink.amount);
      }
    }
    assert.equal(Math.max(...amounts), limit);
  }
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
    if (fight.powered || turn === BOSS_TURNS) assert.ok(!third.powerUp);
    assert.equal(new Set(state.currentCards.map(card => card.id ?? card.name)).size, 3);
  }
});

test('third card varies and Power Up skips two turns after use', () => {
  const state = encounter();
  const fight = state.boss.fight;
  function third(roll) {
    dealTurnCards(state, { nextFloat: () => roll });
    return state.currentCards[2];
  }
  assert.equal(third(0.29).drink.scope, 'all');
  assert.equal(third(0.5).powerUp, undefined);
  const power = third(0.75);
  assert.ok(power.powerUp);
  playBossCard(fight, power, 'A', 3);
  fight.turn++;
  assert.ok(!third(0.9).powerUp);
  playBossCard(fight, third(0.1), 'B', 3);
  fight.turn++;
  assert.ok(!third(0.9).powerUp);
  fight.turn++;
  assert.ok(third(0.9).powerUp);
  fight.turn = BOSS_TURNS;
  assert.ok(!third(0.9).powerUp);
});

test('weakness windows boost only the matching type and never quadruple damage', () => {
  const state = encounter();
  const fight = state.boss.fight;
  fight.firstWeakness = 0;
  const damage = id => bossCardPlay(fight, state.normalDeck.find(c => c.id === id), 3).damage;
  for (let turn = 1; turn <= BOSS_TURNS; turn++) {
    fight.turn = turn;
    assert.equal(damage('drink_3'), [4, 5].includes(turn) ? 6 : 3);
    assert.equal(damage('give_2'), [8, 9].includes(turn) ? 4 : 2);
    assert.equal(damage('everyone_drink_1'), [12, 13].includes(turn) ? 5 : 3);
  }
  fight.turn = 4;
  fight.powered = true;
  assert.equal(damage('drink_3'), 6);
});

test('specials preserve combo and attack bonuses, food lasts two attacks and Risk It is 50/50', () => {
  const state = encounter();
  const fight = state.boss.fight;
  function third(roll) {
    dealTurnCards(state, { nextFloat: () => roll });
    return state.currentCards[2];
  }
  const hit = (card, roll) => playBossCard(fight, card, 'A', 3, { nextFloat: () => roll }).play;
  const drink = state.normalDeck.find(c => c.id === 'drink_1');
  hit(drink);
  hit(third(0.8));
  hit(third(0.7));
  assert.equal(fight.foodHits, 2);
  assert.notEqual(third(0.7).special, 'food');
  assert.equal(hit(third(0.35), 0.499).damage, 6);
  assert.equal(hit(third(0.35), 0.5).damage, 0);
  assert.equal(hit(third(0.45)).damage, 2);
  assert.deepEqual(fight.combo, ['Drink']);
  assert.equal(hit(drink).damage, 3);
  assert.equal(hit(drink).damage, 2);
  assert.equal(hit(drink).damage, 1);
  fight.turn = BOSS_TURNS - 1;
  assert.notEqual(third(0.7).special, 'food');
});

test('all six combo orders pay once, a repeat restarts, and Power Up doubles only base damage', () => {
  const state = encounter();
  const fight = state.boss.fight;
  const cards = ['drink_1', 'give_2', 'everyone_drink_1'].map(id => state.normalDeck.find(c => c.id === id));
  const hit = card => playBossCard(fight, card, 'A', 3).play;
  for (const first of cards) {
    for (const second of cards.filter(c => c !== first)) {
      const last = cards.find(c => c !== first && c !== second);
      fight.hp = fight.maxHP;
      assert.equal(hit(first).bonus, 0);
      assert.equal(hit(second).bonus, 0);
      assert.equal(hit(last).bonus, 2);
      assert.equal(fight.hp, fight.maxHP - 8);
      assert.deepEqual(fight.combo, []);
    }
  }
  hit(cards[0]);
  hit(cards[1]);
  hit(cards[0]);
  assert.deepEqual(fight.combo, ['Drink']);
  hit(cards[2]);
  hit({ powerUp: true });
  assert.deepEqual(fight.combo, ['Drink', 'Everybody Drinks']);
  assert.equal(bossCardPlay(fight, cards[1], 3).damage, 6);
  fight.hp = 6;
  fight.turn = BOSS_TURNS;
  const result = playBossCard(fight, cards[1], 'A', 3);
  assert.equal(result.play.give, 2);
  assert.equal(result.play.damage, 6);
  assert.equal(fight.hp, 0);
  assert.ok(result.finished);
});

test('Krapula blocks one point after bonuses for checked attacks, never the entire hit', () => {
  const state = encounter();
  const fight = state.boss.fight;
  const card = id => state.normalDeck.find(c => c.id === id);
  fight.combo = ['Drink', 'Give'];
  assert.equal(bossCardPlay(fight, card('drink_1'), 3).damage, 1);
  fight.turn = 4;
  fight.firstWeakness = 0;
  const preview = bossCardPlay(fight, card('drink_3'), 3);
  assert.equal(preview.damage, 5);
  assert.equal(preview.resisted, true);
  const { play } = playBossCard(fight, card('drink_3'), 'A', 3);
  assert.deepEqual(play, preview);
  assert.equal(play.drink, 3);
  assert.deepEqual(fight.combo, ['Drink']);
  assert.match(fight.lastPlay, /blocked 1.*sandpaper/);
});

test('every drink taken or given is 1 base damage, and Power Up doubles only the next hit', () => {
  const state = encounter();
  const fight = state.boss.fight;
  const drink = state.normalDeck.find(c => c.id === 'drink_3');
  const give = state.normalDeck.find(c => c.id === 'give_2');
  assert.equal(bossCardPlay(fight, drink).damage, 3);
  assert.equal(bossCardPlay(fight, give).damage, 2);
  playBossCard(fight, drink, 'A');
  assert.equal(fight.hp, fight.maxHP - 3);

  fight.turn = 2;
  dealTurnCards(state, { nextFloat: () => 0.9 });
  const power = playBossCard(fight, state.currentCards[2], 'B');
  assert.equal(power.play.damage, 0);
  assert.equal(fight.hp, fight.maxHP - 3);
  assert.equal(fight.lastPlay, 'B powered up! Next hit ×2.');

  assert.equal(bossCardPlay(fight, give).damage, 4);
  playBossCard(fight, give, 'C');
  assert.equal(fight.hp, fight.maxHP - 7);
  assert.equal(fight.lastPlay, 'C hit Krapula for 4 (×2)!');
  playBossCard(fight, give, 'A');
  assert.equal(fight.hp, fight.maxHP - 8);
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

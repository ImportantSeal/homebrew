import { gameData } from '../gameData.js';
import { randomFromArray } from '../utils/random.js';
import { testBossCharge } from '../dev/testCard.js';

export const SUMMON_TARGET = 500;
export const BOSS_HP = 45;
export const BOSS_TURNS = 15;
export const FAIL_SHOTS = 2;
export const STRIKE_EVERY = 3;
export const STRIKE_DRINKS = 2;

// The fight uses its own hand so attacks are always on offer, even with a
// custom deck or Lights Out. Every drink, taken or given, is 1 damage.
const drinks = gameData.normalDeck.filter(c => c.drink?.scope === 'self' && Number.isFinite(c.drink.amount) && !c.give);
const gives = gameData.normalDeck.filter(c => c.give && !c.drink);
const powerUp = { name: 'Power Up', type: 'plain', powerUp: true };

export function createBossState() {
  return { charge: 0, gain: 0, fight: null, wins: 0, escapes: 0 };
}

export function chargeBoss(state, multiplier = testBossCharge) {
  const boss = state.boss;
  if (!state.bossEnabled || boss.fight || boss.charge >= SUMMON_TARGET) return;
  const speed = Number.isFinite(multiplier) && multiplier > 1 ? multiplier : 1;
  boss.gain = (1 + Math.floor(state.rng.nextFloat() * 10)) * speed;
  boss.charge = Math.min(SUMMON_TARGET, boss.charge + boss.gain);
}

export function beginBossFight(state) {
  const boss = state.boss;
  if (!state.bossEnabled || boss.fight || boss.charge < SUMMON_TARGET) return false;

  // The boss strikes on every third turn before the last one. Each strike hits
  // either the player on that turn or everyone, rolled now so it can be shown in advance.
  const strikeCount = Math.floor((BOSS_TURNS - 1) / STRIKE_EVERY);
  boss.fight = {
    hp: BOSS_HP,
    turn: 1,
    resumePlayer: state.players[state.currentPlayerIndex].name,
    strikes: Array.from({ length: strikeCount }, () => state.rng.nextFloat() < 0.5 ? 'one' : 'all'),
    powered: false,
    lastPlay: ''
  };
  return true;
}

// 'one', 'all' or null for the given turn.
export function strikeOn(fight, turn) {
  return turn % STRIKE_EVERY === 0 ? fight.strikes[turn / STRIKE_EVERY - 1] ?? null : null;
}

export function drawBossHand(fight, rng) {
  // Power Up is pointless on the last turn and does not stack.
  const third = fight.powered || fight.turn >= BOSS_TURNS
    ? randomFromArray([...drinks, ...gives], rng)
    : powerUp;
  return {
    cards: [randomFromArray(drinks, rng), randomFromArray(gives, rng), third],
    hiddenIndexes: []
  };
}

export function bossCardPlay(fight, card) {
  if (card.powerUp) return { powerUp: true, drink: 0, give: 0, damage: 0, doubled: false };
  const drink = card.drink?.amount ?? 0;
  const give = card.give?.amount ?? 0;
  const doubled = Boolean(fight.powered);
  return { powerUp: false, drink, give, damage: (drink + give) * (doubled ? 2 : 1), doubled };
}

export function playBossCard(fight, card, player) {
  const play = bossCardPlay(fight, card);
  if (play.powerUp) {
    fight.powered = true;
    fight.lastPlay = `${player} powered up! Next hit ×2.`;
  } else {
    fight.hp = Math.max(0, fight.hp - play.damage);
    fight.powered = false;
    fight.lastPlay = `${player} hit Varkhos for ${play.damage}${play.doubled ? ' (×2)' : ''}!`;
  }
  const finished = fight.hp === 0 || fight.turn === BOSS_TURNS;
  return { play, finished, strike: finished ? null : strikeOn(fight, fight.turn) };
}

export function endBossFight(state) {
  const { boss, players } = state;
  const { hp, resumePlayer } = boss.fight;
  if (hp === 0) boss.wins++;
  else boss.escapes++;
  boss.charge = 0;
  boss.gain = 0;
  boss.fight = null;
  const index = players.findIndex(player => player.name === resumePlayer);
  if (index >= 0) state.currentPlayerIndex = index;
}

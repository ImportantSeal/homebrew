import { gameData } from '../gameData.js';
import { randomFromArray } from '../utils/random.js';
import { testBossCharge } from '../dev/testCard.js';

export const SUMMON_TARGET = 500;
export const BOSS_HP = 50;
export const BOSS_TURNS = 15;
export const FAIL_SHOTS = 2;
export const STRIKE_GAP_MIN = 1;
export const STRIKE_GAP_MAX = 5;
export const STRIKE_MIN = 1;
export const STRIKE_MAX = 4;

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

  boss.fight = {
    hp: BOSS_HP,
    turn: 1,
    resumePlayer: state.players[state.currentPlayerIndex].name,
    strikes: rollStrikes(state.rng),
    powered: false,
    lastPlay: ''
  };
  return true;
}

// The boss strikes 1–5 turns after its previous strike, never on the last
// turn. Each strike makes either the player on that turn or everyone drink
// 1–4. All are rolled when the fight starts so the top bar can warn a turn ahead.
export function rollStrikes(rng) {
  const strikes = [];
  const gaps = STRIKE_GAP_MAX - STRIKE_GAP_MIN + 1;
  for (let turn = 0; ;) {
    turn += STRIKE_GAP_MIN + Math.floor(rng.nextFloat() * gaps);
    if (turn >= BOSS_TURNS) return strikes;
    const target = rng.nextFloat() < 0.5 ? 'one' : 'all';
    const drinks = STRIKE_MIN + Math.floor(rng.nextFloat() * (STRIKE_MAX - STRIKE_MIN + 1));
    strikes.push({ turn, target, drinks });
  }
}

// The strike ({ turn, target: 'one' | 'all', drinks }) on the given turn, or null.
export function strikeOn(fight, turn) {
  return fight.strikes.find(strike => strike.turn === turn) ?? null;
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
    fight.lastPlay = `${player} hit Krapula for ${play.damage}${play.doubled ? ' (×2)' : ''}!`;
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

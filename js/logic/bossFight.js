import { gameData } from '../gameData.js';
import { randomFromArray } from '../utils/random.js';

export const SUMMON_TARGET = 500;
export const BOSS_HP = 50;
export const BOSS_TURNS = 15;
export const FAIL_SHOTS = 2;

// The fight uses its own hand so attacks are always on offer, even with a
// custom deck or Lights Out. Every drink, taken or given, is 1 damage.
const drinks = gameData.normalDeck.filter(c => c.drink?.scope === 'self' && Number.isFinite(c.drink.amount) && !c.give);
const gives = gameData.normalDeck.filter(c => c.give && !c.drink);

export function createBossState() {
  return { charge: 0, gain: 0, fight: null, wins: 0, escapes: 0 };
}

export function chargeBoss(state) {
  const boss = state.boss;
  if (!state.bossEnabled || boss.fight || boss.charge >= SUMMON_TARGET) return;
  boss.gain = 1 + Math.floor(state.rng.nextFloat() * 10);
  boss.charge = Math.min(SUMMON_TARGET, boss.charge + boss.gain);
}

export function beginBossFight(state) {
  const boss = state.boss;
  if (!state.bossEnabled || boss.fight || boss.charge < SUMMON_TARGET) return false;

  boss.fight = {
    hp: BOSS_HP,
    turn: 1,
    resumePlayer: state.players[state.currentPlayerIndex].name,
    lastPlay: ''
  };
  return true;
}

export function drawBossHand(fight, rng) {
  return {
    cards: [randomFromArray(drinks, rng), randomFromArray(gives, rng), randomFromArray([...drinks, ...gives], rng)],
    hiddenIndexes: []
  };
}

export function bossCardPlay(card) {
  const drink = card.drink?.amount ?? 0;
  const give = card.give?.amount ?? 0;
  return { drink, give, damage: drink + give };
}

export function playBossCard(fight, card, player) {
  const play = bossCardPlay(card);
  fight.hp = Math.max(0, fight.hp - play.damage);
  fight.lastPlay = `${player} hit Varkhos for ${play.damage}!`;
  return { play, finished: fight.hp === 0 || fight.turn === BOSS_TURNS };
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

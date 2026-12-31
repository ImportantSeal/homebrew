import { gameData } from '../gameData.js';
import { randomFromArray } from '../utils/random.js';
import { testBossCharge } from '../dev/testCard.js';

export const SUMMON_TARGET = 300;
export const BOSS_TURNS = 15;
export const FAIL_SHOTS = 2;
export const COMBO_BONUS = 2;
export const COMBO_TYPES = ['Drink', 'Give', 'Everybody Drinks'];

// The fight uses its own hand so attacks are always on offer, even with a
// custom deck or Lights Out. Every drink, taken or given, is 1 damage.
const drinks = gameData.normalDeck.filter(c => c.drink?.scope === 'self' && Number.isFinite(c.drink.amount) && !c.give);
const gives = gameData.normalDeck.filter(c => c.give && !c.drink);
const powerUp = { name: 'Power Up', type: 'plain', powerUp: true };
const everybody = gameData.normalDeck.find(card => card.id === 'everyone_drink_1');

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

  // Scale the hand with HP so smaller tables still get a full rotation.
  // Freeze both at summon time, even if the roster changes mid-fight.
  const size = Math.max(2, state.players.length);
  // Offset roughly one combo per fight, with a smaller adjustment for pairs.
  const maxHP = Math.min(50, 6 + size * 10) + (size === 2 ? 1 : 2);
  boss.fight = {
    maxHP,
    hp: maxHP,
    maxDrink: Math.min(6, Math.floor(size * 1.5)),
    turn: 1,
    resumePlayer: state.players[state.currentPlayerIndex].name,
    powered: false,
    nextPowerTurn: 1,
    combo: [],
    lastPlay: ''
  };
  return true;
}

export function drawBossHand(fight, rng) {
  const attacks = drinks.filter(card => card.drink.amount <= fight.maxDrink);
  const drink = randomFromArray(attacks, rng);
  const give = randomFromArray(gives, rng);
  const roll = rng.nextFloat();
  const canPower = !fight.powered && fight.turn >= fight.nextPowerTurn && fight.turn < BOSS_TURNS;
  let third;
  if (canPower && roll >= 0.75) third = powerUp;
  else if (roll < 0.3) third = everybody;
  else third = randomFromArray([...attacks, ...gives].filter(c => c !== drink && c !== give), rng);
  return { cards: [drink, give, third], hiddenIndexes: [] };
}

export function bossCardPlay(fight, card, playerCount) {
  if (card.powerUp) return { powerUp: true, drink: 0, give: 0, damage: 0, doubled: false };
  const drink = card.drink?.amount ?? 0;
  const give = card.give?.amount ?? 0;
  const all = card.drink?.scope === 'all';
  const baseDamage = drink * (all ? playerCount : 1) + give;
  const doubled = Boolean(fight.powered);
  const type = all ? 'Everybody Drinks' : give ? 'Give' : 'Drink';
  const chain = fight.combo.includes(type) ? [type] : [...fight.combo, type];
  const bonus = chain.length === COMBO_TYPES.length ? COMBO_BONUS : 0;
  const damage = baseDamage * (doubled ? 2 : 1) + bonus;
  return { powerUp: false, drink, give, all, damage, doubled, bonus, nextCombo: bonus ? [] : chain };
}

export function playBossCard(fight, card, player, playerCount) {
  const play = bossCardPlay(fight, card, playerCount);
  if (play.powerUp) {
    fight.powered = true;
    fight.nextPowerTurn = fight.turn + 3;
    fight.lastPlay = `${player} powered up! Next hit ×2.`;
  } else {
    fight.hp = Math.max(0, fight.hp - play.damage);
    fight.combo = play.nextCombo;
    fight.powered = false;
    const attacker = play.all ? `Everybody drinks ${play.drink} · Team` : player;
    const detail = play.bonus ? ` (includes +${play.bonus} combo)` : play.doubled ? ' (×2)' : '';
    fight.lastPlay = `${attacker} hit Krapula for ${play.damage}${detail}!`;
  }
  const finished = fight.hp === 0 || fight.turn === BOSS_TURNS;
  return { play, finished };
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

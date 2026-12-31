import { gameData } from '../gameData.js';
import { randomFromArray } from '../utils/random.js';
import { testBossCharge } from '../dev/testCard.js';

export const SUMMON_TARGET = 300;
export const BOSS_TURNS = 14;
export const FAIL_SHOTS = 2;
export const COMBO_BONUS = 2;
export const COMBO_TYPES = ['Drink', 'Give', 'Everybody Drinks'];

// The fight uses its own hand so attacks are always on offer, even with a
// custom deck or Lights Out. Every drink, taken or given, is 1 damage.
const drinks = gameData.normalDeck.filter(c => c.drink?.scope === 'self' && Number.isFinite(c.drink.amount) && !c.give);
const gives = gameData.normalDeck.filter(c => c.give && !c.drink);
const powerUp = { name: 'Power Up', type: 'plain', powerUp: true };
const everybody = gameData.normalDeck.find(card => card.id === 'everyone_drink_1');
const risk = { type: 'plain', name: 'Risk It', special: 'risk', hint: '50% · 6 or 0 dmg' };
const water = { type: 'plain', name: 'Water', special: 'water', hint: '2 damage' };
const coffee = { type: 'plain', name: 'Coffee', special: 'coffee', hint: 'Play twice' };
const food = { type: 'plain', name: 'Greasy Food', special: 'food', hint: '+2 · next 2 hits' };

const weaknesses = [
  { name: 'Dehydrated', type: 'Drink', effect: '×2', reaction: '“My mouth feels like sandpaper.”' },
  { name: 'Social Anxiety', type: 'Give', effect: '×2', reaction: '“Did I really say that last night?”' },
  { name: 'Misery Loves Company', type: 'Everybody Drinks', effect: '+2', reaction: '“Why is everyone so LOUD?”' }
];

// Each weakness appears once, on turns 4–5, 8–9 and 12–13.
export function bossWeakness(fight) {
  const phase = Math.floor(fight.turn / 4) - 1;
  if (phase < 0 || fight.turn % 4 > 1) return null;
  return weaknesses[(fight.firstWeakness + phase) % weaknesses.length];
}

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
  // Above four players only Everybody Drinks keeps scaling with the group.
  const maxHP = size === 2 ? 37 : size === 3 ? 45 : Math.min(73, 55 + (size - 4) * 3);
  boss.fight = {
    maxHP,
    hp: maxHP,
    maxDrink: Math.min(6, Math.floor(size * 1.5)),
    turn: 1,
    resumePlayer: state.players[state.currentPlayerIndex].name,
    powered: false,
    nextPowerTurn: 1,
    firstWeakness: Math.floor(state.rng.nextFloat() * weaknesses.length),
    foodHits: 0,
    coffeeUsed: false,
    bonusPick: false,
    combo: [],
    scores: [],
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
  else if (roll < 0.42) third = risk;
  else if (roll < 0.54) third = water;
  else if (roll < 0.63 && !fight.coffeeUsed) third = coffee;
  else if (roll >= 0.63 && roll < 0.75 && !fight.foodHits && fight.turn <= BOSS_TURNS - 2) third = food;
  else third = randomFromArray([...attacks, ...gives].filter(c => c !== drink && c !== give), rng);
  return { cards: [drink, give, third], hiddenIndexes: [] };
}

export function bossCardPlay(fight, card, playerCount) {
  if (card.powerUp) return { powerUp: true, drink: 0, give: 0, damage: 0, doubled: false };
  if (card.special) return { special: card.special, drink: 0, give: 0, damage: card.special === 'water' ? 2 : 0 };
  const drink = card.drink?.amount ?? 0;
  const give = card.give?.amount ?? 0;
  const all = card.drink?.scope === 'all';
  const baseDamage = drink * (all ? playerCount : 1) + give;
  const type = all ? 'Everybody Drinks' : give ? 'Give' : 'Drink';
  const weak = bossWeakness(fight)?.type === type;
  const doubled = fight.powered || (weak && !all);
  const repeat = fight.combo.includes(type);
  const chain = repeat ? [type] : [...fight.combo, type];
  const bonus = chain.length === COMBO_TYPES.length ? COMBO_BONUS : 0;
  const total = baseDamage * (doubled ? 2 : 1) + bonus + (weak && all ? 2 : 0) + (fight.foodHits ? 2 : 0);
  const resisted = repeat && total > 1;
  const damage = resisted ? total - 1 : total;
  return { powerUp: false, drink, give, all, damage, doubled, weak, resisted, bonus, nextCombo: bonus ? [] : chain };
}

export function playBossCard(fight, card, player, playerCount, rng) {
  const play = bossCardPlay(fight, card, playerCount);
  // Coffee deals two hands for the same player. Only the second spends the turn.
  const keepTurn = fight.bonusPick || play.special === 'coffee';
  fight.bonusPick = play.special === 'coffee';
  if (play.special === 'coffee') {
    fight.coffeeUsed = true;
    fight.lastPlay = `${player} used Coffee! Play two hands this turn.`;
  } else if (play.special === 'food') {
    fight.foodHits = 2;
    fight.lastPlay = `${player} used Greasy Food! +2 on the next two team attacks.`;
  } else if (play.special) {
    if (play.special === 'risk') play.damage = rng.nextFloat() < 0.5 ? 6 : 0;
    fight.lastPlay = `${player} used ${card.name}: ${play.damage} damage!`;
  } else if (play.powerUp) {
    fight.powered = true;
    fight.nextPowerTurn = fight.turn + 3;
    fight.lastPlay = `${player} powered up! Next hit ×2.`;
  } else {
    if (fight.foodHits) fight.foodHits--;
    fight.combo = play.nextCombo;
    fight.powered = false;
    const attacker = play.all ? `Everybody drinks ${play.drink} · Team` : player;
    const details = [];
    if (play.doubled) details.push('×2');
    if (play.bonus) details.push(`+${play.bonus} combo`);
    if (play.resisted) details.push('Krapula blocked 1');
    const detail = details.length ? ` (${details.join(' · ')})` : '';
    fight.lastPlay = `${attacker} hit Krapula for ${play.damage}${detail}!`;
    if (play.weak) fight.lastPlay += ` ${bossWeakness(fight).reaction}`;
  }
  fight.hp = Math.max(0, fight.hp - play.damage);
  const finished = fight.hp === 0 || (!keepTurn && fight.turn === BOSS_TURNS);
  return { play, finished, keepTurn };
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

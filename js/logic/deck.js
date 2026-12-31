// homebrew/js/logic/deck.js
import { randomCard } from '../utils/random.js';
import { resolveRng } from '../utils/rng.js';
import { dealTestCards } from '../dev/cardTestMode.js';
import { fitsPlayerCount, getAvailableObjectParentCards } from './objectCardCycle.js';
import { DEFAULT_MIX, readMix } from './deckSettings.js';
import { drawBossHand } from './bossFight.js';

// Helps reduce "this feels broken" moments:
// - Avoids dealing exact same "card" twice in the SAME 3-card turn (best-effort).
const ITEM_OVERRIDE_CHANCE = 0.03;

function cardKey(card) {
  if (card && typeof card === 'object') {
    return `obj:${card.id || card.name || card.label || 'unnamed'}:${card.copy ?? 0}`;
  }
  return `str:${String(card)}`;
}

export function dealTurnCards(state, rng = null, hand = null) {
  if (state.boss?.fight) hand = drawBossHand(state.boss.fight, rng ?? state.rng);
  else if (dealTestCards(state)) return;

  const { cards, hiddenIndexes } = hand ?? drawTurnHand(state, rng);
  state.currentCards = cards;
  state.dittoPending = [null, null, null];
  state.hiddenIndexes = hiddenIndexes;
  state.revealed = cards.map((_, index) => !hiddenIndexes.includes(index));
  state.dittoActive = [false, false, false];
}

export function drawTurnHand(state, rng = null) {
  const activeRng = resolveRng(rng ?? state?.rng);
  const cards = [];
  const available = getAvailableObjectParentCards(state);
  const mix = readMix(state.deckSettings);
  const normal = state.normalDeck.filter(card => fitsPlayerCount(card, state.players?.length));
  const pools = [
    { frequency: mix.Challenge, entries: available.filter(card => state.socialCards.includes(card)) },
    { frequency: mix.Crowd, entries: available.filter(card => card === state.crowdChallenge) },
    { frequency: mix.Special, entries: available.filter(card => card === state.special) },
    { frequency: mix.Normal, entries: normal }
  ].filter(pool => pool.frequency && pool.entries.length);

  for (let i = 0; i < 3; i++) {
    let card = null;

    // Try a few times to avoid duplicates inside the same 3-card deal
    for (let attempt = 0; attempt < 10; attempt++) {
      const { entries } = randomCard(pools, activeRng);
      // With a custom mix, reroll within the chosen group to keep its share.
      const unused = mix === DEFAULT_MIX ? entries : entries.filter(entry => !cards.includes(entry));
      card = randomCard(unused.length ? unused : entries, activeRng);

      // Items have their own chance to replace a regular pick.
      const r = activeRng.nextFloat();
      if (state.includeItems && state.itemCards?.length && r < ITEM_OVERRIDE_CHANCE) {
        card = randomCard(state.itemCards, activeRng);
      }

      const k = cardKey(card);
      const already = cards.some(c => cardKey(c) === k);
      if (!already || mix !== DEFAULT_MIX) break;
      if (attempt === 9) {
        // A small edited deck can exhaust a category. Reuse a copy only
        // when there are no other regular cards left to fill the hand.
        const remaining = [...normal, ...available]
          .filter(candidate => !cards.some(c => cardKey(c) === cardKey(candidate)));
        card = randomCard(remaining, activeRng) ?? card;
      }
    }

    cards.push(card);
  }

  return { cards, hiddenIndexes: pickHiddenIndexes(state, activeRng) };
}

// Lights Out odds out of 12: one Mystery card 5, two 4, three 3.
function rollLightsOutCount(rng) {
  const roll = rng.nextFloat() * 12;
  if (roll < 5) return 1;
  return roll < 9 ? 2 : 3;
}

export function pickHiddenIndexes(state, rng) {
  const count = state?.lightsOut ? rollLightsOutCount(rng) : 1;
  const available = [0, 1, 2];
  return Array.from({ length: count }, () =>
    available.splice(Math.floor(rng.nextFloat() * available.length), 1)[0]
  );
}


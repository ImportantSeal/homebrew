// homebrew/js/logic/deck.js
import { randomCard, randomFromArray } from '../utils/random.js';
import { resolveRng } from '../utils/rng.js';
import { dealTestCards } from '../dev/cardTestMode.js';
import { getAvailableObjectParentCards } from './objectCardCycle.js';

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
  if (dealTestCards(state)) return;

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

  for (let i = 0; i < 3; i++) {
    let card = null;

    // Try a few times to avoid duplicates inside the same 3-card deal
    for (let attempt = 0; attempt < 10; attempt++) {
      card = pickBaseCard(state, available, activeRng);

      // Items have their own chance to replace a regular pick.
      const r = activeRng.nextFloat();
      if (state.includeItems && state.itemCards?.length && r < ITEM_OVERRIDE_CHANCE) {
        card = randomCard(state.itemCards, activeRng);
      }

      const k = cardKey(card);
      const already = cards.some(c => cardKey(c) === k);
      if (!already) break;
      if (attempt === 9) {
        // A small edited deck can exhaust a category. Reuse a copy only
        // when there are no other regular cards left to fill the hand.
        const remaining = [...state.normalDeck, ...available]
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

function pickBaseCard(state, available, rng) {
  const cardTypeChance = rng.nextFloat();
  if (!available.length || (cardTypeChance >= 0.6 && state.normalDeck.length)) {
    return randomCard(state.normalDeck, rng);
  }

  const preferred = cardTypeChance < 0.3 ? state.socialCards
    : cardTypeChance < 0.4 ? [state.crowdChallenge]
    : cardTypeChance < 0.6 ? [state.special] : [];
  const matches = available.filter(parent => preferred.includes(parent));
  return randomFromArray(matches.length ? matches : available, rng);
}

// js/ditto/effects.js

import { randomCard, randomFromArray } from '../utils/random.js';
import { resolveRng } from '../utils/rng.js';
import { getPlainCardSpec } from './cardSchema.js';
import { getPenaltyDisplayValue, getPenaltySpec } from './penaltySchema.js';
import { addEffect, applyGiveEvent, createEffect } from './effects.js';
import { EFFECT_TYPES } from './actionEffectRegistry.js';
import { nextRegularPlayerIndex } from './turnOrder.js';
import { revealDittoCard } from '../animations.js';
import { miniKing, truthOrPenalty } from '../gameData.js';
import { drinkOutcome, getCardInstruction, getCardOutcomeLabel } from '../utils/cardDisplay.js';
import { recordPenaltyTaken } from '../stats.js';

const ITEM_DITTO_TYPES = new Set(['LOSE_ONE_ITEM_ALL', 'STEAL_RANDOM_ITEM']);
const TRAP_DITTO_TYPE = 'TRAP_CARD';
const MIRROR_DITTO_TYPE = 'MIRROR_IMAGE';
const CLONE_DITTO_TYPE = 'CLONE';
const HIJACK_DITTO_TYPE = 'HIJACKED_TURN';
const LINK_DITTO_TYPE = 'DITTO_LINK';
const DITTO_LINK_TURNS = 3;
// Ditto types that need the original (pre-Ditto) card to resolve.
const SOURCE_CARD_DITTO_TYPES = new Set([TRAP_DITTO_TYPE, MIRROR_DITTO_TYPE, CLONE_DITTO_TYPE]);

function logDitto(log, message) {
  if (typeof log === 'function') {
    log(message, { kind: 'ditto' });
  }
}

function nameAt(state, index, fallback = 'Someone') {
  return state?.players?.[index]?.name ?? fallback;
}

/** Popup row for a drink, showing the amount actually taken (e.g. doubled by Double Drinks). */
function drinkResultRow(who, amount, result) {
  if (result?.doubled) return { who, kind: 'drink', text: result.label };
  return drinkOutcome(who, amount);
}

function applyDrinkRow(state, playerIndex, amount, reason, log, applyDrinkEvent, opts) {
  const result = applyDrinkEvent?.(state, playerIndex, amount, reason, log, opts);
  return drinkResultRow(nameAt(state, playerIndex), amount, result);
}

function giveRow(who, amount) {
  return typeof amount === 'number'
    ? { who, kind: 'give', amount }
    : { who, kind: 'give', text: `Pick a player to take a ${formatDrinkLabel(amount)}` };
}

function applyPenaltyResult(state, playerIndex, penaltyCard, log, applyDrinkEvent) {
  const penaltySpec = getPenaltySpec(penaltyCard);
  const who = nameAt(state, playerIndex);
  if (!penaltySpec?.drink) return { who, text: penaltySpec?.label || 'Penalty card' };
  if (typeof applyDrinkEvent !== 'function') return drinkOutcome(who, penaltySpec.drink.amount);
  return applyDrinkRow(state, playerIndex, penaltySpec.drink.amount, 'Ditto penalty', log, applyDrinkEvent);
}

function formatDrinkLabel(amount) {
  if (typeof amount === 'number') return `Drink ${amount}`;
  const text = String(amount || '').trim();
  if (/^Shot\+Shotgun$/i.test(text)) return 'Shot + Shotgun';
  if (/^Shotgun$/i.test(text)) return 'Shotgun';
  if (/^Shot$/i.test(text)) return 'Shot';
  return text || 'Drink 1';
}

function formatEveryoneAction(amount) {
  if (typeof amount === 'number') return `drinks ${amount}`;
  const text = String(amount || '').trim();
  if (/^Shot\+Shotgun$/i.test(text)) return 'takes a Shot and a Shotgun';
  if (/^Shotgun$/i.test(text)) return 'takes a Shotgun';
  return 'takes a Shot';
}

function toPositiveNumber(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return parsed;
}

function boostGroupDrinkAmount(amount) {
  if (typeof amount === 'number') return amount + 1;

  const text = String(amount || '').trim();
  if (/^Shot\+Shotgun$/i.test(text)) return 'Shot+Shotgun';
  if (/^Shotgun$/i.test(text)) return 'Shot+Shotgun';
  if (/^Shot$/i.test(text)) return 'Shotgun';
  return amount;
}

/** Applies a drink to every player (optionally skipping one) and returns one popup row per player. */
function applyEveryoneDrink(state, amount, reason, log, applyDrinkEvent, exceptIndex = null) {
  if (!Array.isArray(state?.players)) return [];

  return state.players.flatMap((player, idx) => {
    if (idx === exceptIndex) return [];
    const result = applyDrinkEvent?.(state, idx, amount, reason, log, { suppressSelfLog: true });
    return [drinkResultRow(player?.name ?? 'Someone', amount, result)];
  });
}

function resolveTrapSourceCard(state, cardIndex, ev) {
  if (ev && Object.prototype.hasOwnProperty.call(ev, 'sourceCard')) return ev.sourceCard;
  return state?.currentCards?.[cardIndex];
}

function runDittoTrap(state, cardIndex, ev, log, applyDrinkEvent) {
  const sourceCard = resolveTrapSourceCard(state, cardIndex, ev);
  const spec = getPlainCardSpec(sourceCard);
  const playerIndex = state.currentPlayerIndex;

  if (spec.drink && spec.give && spec.drink.scope === 'self') {
    const drinkAmount = toPositiveNumber(spec.drink.amount);
    const giveAmount = toPositiveNumber(spec.give.amount);

    if (drinkAmount > 0 && giveAmount > 0) {
      const trapAmount = drinkAmount + giveAmount;
      const message = `The Give backfires. ${formatDrinkLabel(trapAmount)}.`;
      logDitto(log, message);
      const row = applyDrinkRow(state, playerIndex, trapAmount, 'Ditto trap', log, applyDrinkEvent);
      return { message, setup: 'The Give backfires.', outcomes: [row] };
    }
  }

  if (spec.give) {
    const trapAmount = toPositiveNumber(spec.give.amount) || 1;
    const message = `The Give backfires. ${formatDrinkLabel(trapAmount)}.`;
    logDitto(log, message);
    const row = applyDrinkRow(state, playerIndex, trapAmount, 'Ditto trap', log, applyDrinkEvent);
    return { message, setup: 'The Give backfires.', outcomes: [row] };
  }

  if (spec.drink) {
    if (spec.drink.scope === 'all') {
      const trapAmount = boostGroupDrinkAmount(spec.drink.amount);
      const message = `The group drink gets worse. Everybody ${formatEveryoneAction(trapAmount)}.`;
      logDitto(log, message);
      const outcomes = applyEveryoneDrink(state, trapAmount, 'Ditto trap', log, applyDrinkEvent);
      return { message, setup: 'The group drink gets worse.', outcomes };
    }

    const message = `The Drink spreads. Everybody ${formatEveryoneAction(spec.drink.amount)}.`;
    logDitto(log, message);
    const outcomes = applyEveryoneDrink(state, spec.drink.amount, 'Ditto trap', log, applyDrinkEvent);
    return { message, setup: 'The Drink spreads to everyone.', outcomes };
  }

  const message = 'The trap misfires. Drink 3.';
  logDitto(log, message);
  const row = applyDrinkRow(state, playerIndex, 3, 'Ditto trap', log, applyDrinkEvent);
  return { message, setup: 'The trap misfires.', outcomes: [row] };
}

// Shot-type amounts as a numeric drink count (for give stats).
function drinkAmountToNumber(amount) {
  if (typeof amount === 'number') return amount;
  const text = String(amount || '').trim();
  if (/^Shot\+Shotgun$/i.test(text)) return 3;
  if (/^Shotgun$/i.test(text)) return 2;
  if (/^Shot$/i.test(text)) return 1;
  return 0;
}

function formatGiveLabel(amount) {
  if (typeof amount === 'number') return `give ${amount}`;
  return `pick a player to take a ${formatDrinkLabel(amount)}`;
}

function nextPlayerIndex(state) {
  const count = state?.players?.length || 0;
  if (count < 2) return null;
  return (state.currentPlayerIndex + 1) % count;
}

/**
 * Mirror Image: the original card flips.
 * Drink X -> Give X, Give X -> Drink X, Drink A + Give B -> Drink B + Give A,
 * Everybody drinks X -> everybody except you drinks X.
 */
function runDittoMirror(state, cardIndex, ev, log, applyDrinkEvent) {
  const sourceCard = resolveTrapSourceCard(state, cardIndex, ev);
  const spec = getPlainCardSpec(sourceCard);
  const playerIndex = state.currentPlayerIndex;
  const playerName = state.players?.[playerIndex]?.name ?? 'You';

  if (spec.drink && spec.drink.scope === 'all') {
    const message = `Mirror Image! The group drink reflects away from you. Everybody except ${playerName} ${formatEveryoneAction(spec.drink.amount)}.`;
    logDitto(log, message);
    const outcomes = applyEveryoneDrink(state, spec.drink.amount, 'Ditto mirror', log, applyDrinkEvent, playerIndex);
    return { message, setup: `Mirror Image! The group drink reflects away from ${playerName}.`, outcomes };
  }

  if (spec.drink && spec.give) {
    const newDrink = spec.give.amount;
    const newGive = spec.drink.amount;
    const message = `Mirror Image! The card flips: ${formatDrinkLabel(newDrink)} and ${formatGiveLabel(newGive)}.`;
    logDitto(log, message);
    const row = applyDrinkRow(state, playerIndex, newDrink, 'Ditto mirror', log, applyDrinkEvent);
    applyGiveEvent(state, playerIndex, drinkAmountToNumber(newGive), log);
    return { message, setup: 'Mirror Image! The card flips.', outcomes: [row, giveRow(playerName, newGive)] };
  }

  if (spec.drink) {
    const message = `Mirror Image! The card flips: instead of drinking, ${formatGiveLabel(spec.drink.amount)}.`;
    logDitto(log, message);
    applyGiveEvent(state, playerIndex, drinkAmountToNumber(spec.drink.amount), log);
    return {
      message,
      setup: 'Mirror Image! The card flips: give instead of drinking.',
      outcomes: [giveRow(playerName, spec.drink.amount)]
    };
  }

  if (spec.give) {
    const message = `Mirror Image! The card flips: instead of giving, ${formatDrinkLabel(spec.give.amount)}.`;
    logDitto(log, message);
    const row = applyDrinkRow(state, playerIndex, spec.give.amount, 'Ditto mirror', log, applyDrinkEvent);
    return { message, setup: 'Mirror Image! The card flips: drink instead of giving.', outcomes: [row] };
  }

  const message = 'The mirror cracks. Drink 2.';
  logDitto(log, message);
  const row = applyDrinkRow(state, playerIndex, 2, 'Ditto mirror', log, applyDrinkEvent);
  return { message, setup: 'The mirror cracks.', outcomes: [row] };
}

/**
 * Clone: the original card hits you AND the next player in turn order.
 * Everybody drinks X -> everybody drinks it twice.
 */
function runDittoClone(state, cardIndex, ev, log, applyDrinkEvent) {
  const sourceCard = resolveTrapSourceCard(state, cardIndex, ev);
  const spec = getPlainCardSpec(sourceCard);
  const playerIndex = state.currentPlayerIndex;
  const playerName = state.players?.[playerIndex]?.name ?? 'You';

  if (spec.drink && spec.drink.scope === 'all') {
    const message = `Clone! The group drink happens twice. Everybody ${formatEveryoneAction(spec.drink.amount)}, two times.`;
    logDitto(log, message);
    const firstRound = applyEveryoneDrink(state, spec.drink.amount, 'Ditto clone', log, applyDrinkEvent);
    applyEveryoneDrink(state, spec.drink.amount, 'Ditto clone', log, applyDrinkEvent);
    const outcomes = firstRound.map(row => ({
      who: row.who,
      kind: row.kind,
      text: `${getCardOutcomeLabel({ ...row, who: '' })} twice`
    }));
    return { message, setup: 'Clone! The group drink happens twice.', outcomes };
  }

  const cloneIndex = nextPlayerIndex(state);
  const targets = cloneIndex == null ? [playerIndex] : [playerIndex, cloneIndex];
  const cloneName = cloneIndex == null ? null : (state.players?.[cloneIndex]?.name ?? 'Next player');

  const parts = [];
  if (spec.drink) parts.push(formatDrinkLabel(spec.drink.amount));
  if (spec.give) parts.push(`Give ${spec.give.amount}`);
  if (parts.length === 0) parts.push('Drink 2');
  const cardText = parts.join(', ');

  const outcomes = [];
  targets.forEach((idx) => {
    const who = nameAt(state, idx);
    if (spec.drink) outcomes.push(applyDrinkRow(state, idx, spec.drink.amount, 'Ditto clone', log, applyDrinkEvent));
    if (spec.give) {
      applyGiveEvent(state, idx, spec.give.amount, log);
      outcomes.push(giveRow(who, spec.give.amount));
    }
    if (!spec.drink && !spec.give) outcomes.push(applyDrinkRow(state, idx, 2, 'Ditto clone', log, applyDrinkEvent));
  });

  const message = cloneName
    ? `Clone! ${cardText} hits both ${playerName} and ${cloneName}.`
    : `Clone! Nobody to clone onto. ${cardText}.`;
  logDitto(log, message);
  const setup = cloneName
    ? `Clone! The card hits both ${playerName} and ${cloneName}.`
    : 'Clone! Nobody to clone onto.';
  return { message, setup, outcomes };
}

/**
 * Hijacked Turn: the next player in turn order gets an extra turn
 * (they keep their turn once when it ends; see controller nextPlayer).
 */
function runDittoHijack(state, log, applyDrinkEvent) {
  const playerIndex = state.currentPlayerIndex;
  const hijackerIndex = state.players.length < 2 ? null : nextRegularPlayerIndex(state);
  if (hijackerIndex == null) {
    const message = 'Ditto tried to hijack your turn, but nobody else is playing. Drink 2.';
    logDitto(log, message);
    const row = applyDrinkRow(state, playerIndex, 2, 'Ditto hijack', log, applyDrinkEvent);
    return { message, setup: 'Ditto tried to hijack the turn, but nobody else is playing.', outcomes: [row] };
  }

  const hijacker = state.players[hijackerIndex];
  hijacker.dittoExtraTurn = true;
  const setup = `Ditto replaced ${nameAt(state, playerIndex)}’s card. ${hijacker.name} gets an extra turn.`;
  const message = `Hijacked Turn! ${setup} Play one card per turn.`;
  logDitto(log, message);
  return {
    message,
    title: 'Hijacked Turn',
    variant: 'ditto-hijack',
    setup,
    outcomes: [
      { condition: 'Regular turn', text: `${hijacker.name} picks one card and follows its instructions.` },
      { condition: 'Bonus turn', text: `${hijacker.name} picks again from a fresh hand.` }
    ]
  };
}

/**
 * Ditto Link: a random other player drinks whenever you drink for the next turns.
 * Reuses the DRINK_BUDDY effect.
 */
function runDittoLink(state, log, applyDrinkEvent, rng) {
  const sourceIndex = state.currentPlayerIndex;
  const candidates = (state.players || [])
    .map((_, idx) => idx)
    .filter(idx => idx !== sourceIndex);
  const targetIndex = randomFromArray(candidates, rng);

  if (targetIndex == null) {
    const message = 'Ditto found nobody to link with. Drink 2.';
    logDitto(log, message);
    const row = applyDrinkRow(state, sourceIndex, 2, 'Ditto link', log, applyDrinkEvent);
    return { message, setup: 'Ditto found nobody to link with.', outcomes: [row] };
  }

  addEffect(state, createEffect(EFFECT_TYPES.DRINK_BUDDY, DITTO_LINK_TURNS, { sourceIndex, targetIndex, rng }));
  const srcName = state.players[sourceIndex]?.name ?? 'You';
  const tgtName = state.players[targetIndex]?.name ?? 'Someone';
  const message = `Ditto Link! For the next ${DITTO_LINK_TURNS} turns, ${tgtName} drinks whenever ${srcName} drinks.`;
  logDitto(log, message);
  return {
    message,
    setup: `Ditto Link! ${tgtName} drinks whenever ${srcName} drinks.`,
    duration: DITTO_LINK_TURNS
  };
}

function dittoChallenges(state) {
  const choices = [
    truthOrPenalty,
    { name: 'Dare', setup: 'Dare someone.' },
    miniKing,
    { name: 'Categories', setup: 'Pick a category and go clockwise naming items; first repeat, pause, or miss drinks.' }
  ];
  if (!state?.deckSettings) return choices;
  const parents = [...state.socialCards, state.crowdChallenge, state.special];
  const cards = parents.flatMap(parent => parent.subcategories);
  return choices.flatMap(choice => cards
    .filter(card => !card.custom && card.name === choice.name)
    .map(card => ({ ...choice, frequency: card.frequency })));
}

export function getDittoEventPool(state) {
  const pool = [
    { type: 'LOSE_ONE_ITEM_ALL' },
    { type: 'STEAL_RANDOM_ITEM' },
    { type: 'DRINK_3' },
    { type: 'WATERFALL' },
    { type: 'SHOT' },
    { type: 'RANDOM_CHALLENGE' },
    { type: 'PENALTY_ALL' },
    { type: TRAP_DITTO_TYPE },
    { type: MIRROR_DITTO_TYPE },
    { type: CLONE_DITTO_TYPE },
    { type: HIJACK_DITTO_TYPE },
    { type: LINK_DITTO_TYPE }
  ];

  return pool.filter(ev => {
    if (ev.type === 'RANDOM_CHALLENGE') return dittoChallenges(state).length > 0;
    return state?.includeItems || !ITEM_DITTO_TYPES.has(ev.type);
  });
}

export function activateDitto(state, cardElement, cardIndex, log, sourceCard = null) {
  const rng = resolveRng(state?.rng);
  const originalCard = sourceCard ?? state?.currentCards?.[cardIndex] ?? cardElement?.dataset?.value ?? null;
  state.dittoActive[cardIndex] = true;
  cardElement.dataset.value = "Ditto";
  revealDittoCard(cardElement);

  logDitto(log, "Ditto effect activated! Click again to confirm.");

  cardElement.dataset.dittoTime = Date.now();
  const dittoPool = getDittoEventPool(state);
  const selectedEvent = randomFromArray(dittoPool, rng) || { type: 'DRINK_3' };
  state.dittoPending[cardIndex] = SOURCE_CARD_DITTO_TYPES.has(selectedEvent.type)
    ? { ...selectedEvent, sourceCard: originalCard }
    : selectedEvent;
}

/** Ditto result: the plain-text message plus the same content as a structured popup card. */
function dittoResult({ message, setup, outcomes, note, duration, title = 'Ditto Effect', variant = 'ditto' }) {
  const card = { setup, outcomes, note, duration };
  Object.keys(card).forEach(key => card[key] == null && delete card[key]);
  return { title, message, card, variant };
}

/**
 * applyDrinkEvent(playerIndex, amount, reason) is injected from controller,
 * so Ditto drink effects can trigger "Drink Buddy" etc.
 */
export function runDittoEffect(state, cardIndex, log, updateTurnOrder, renderItemsBoard, applyDrinkEvent) {
  const rng = resolveRng(state?.rng);
  const ev = state.dittoPending?.[cardIndex];
  const currentPlayer = state.players[state.currentPlayerIndex];
  const currentName = currentPlayer?.name ?? 'You';
  const infoTitle = "Ditto Effect";

  if (!ev) {
    logDitto(log, "Ditto had no stored effect (unexpected).");
    return { title: infoTitle, message: "Ditto had no stored effect." };
  }

  if (!state.includeItems && ITEM_DITTO_TYPES.has(ev.type)) {
    logDitto(log, "Ditto skipped an item-related effect because items are disabled.");
    return {
      title: infoTitle,
      message: "Ditto skipped an item-related effect because items are disabled."
    };
  }

  switch (ev.type) {
    case 'LOSE_ONE_ITEM_ALL': {
      logDitto(log, "Ditto caused chaos! All players lose one item.");
      const outcomes = state.players.map(p => {
        const lost = p.inventory && p.inventory.length > 0 ? p.inventory.pop() : null;
        return { who: p.name, text: lost ? `Loses ${lost}` : 'Has no item to lose' };
      });
      updateTurnOrder();
      renderItemsBoard();
      return dittoResult({ message: "All players lose one item.", setup: "All players lose one item.", outcomes });
    }

    case 'STEAL_RANDOM_ITEM': {
      const others = state.players.filter((_, i) => i !== state.currentPlayerIndex);
      const target = randomFromArray(others);
      if (target && target.inventory && target.inventory.length > 0) {
        const stolen = target.inventory.pop();
        currentPlayer.inventory.push(stolen);
        logDitto(log, `Ditto stole ${stolen} from ${target.name}!`);
        updateTurnOrder();
        renderItemsBoard();
        return dittoResult({
          message: `Stole ${stolen} from ${target.name}.`,
          setup: `Ditto steals an item from ${target.name}.`,
          outcomes: [{ who: currentName, text: `Gets ${stolen}` }]
        });
      } else {
        logDitto(log, "Ditto tried to steal, but the target player had no items.");
        updateTurnOrder();
        renderItemsBoard();
        const setup = target
          ? `Ditto tried to steal an item from ${target.name}, but ${target.name} had no items.`
          : "Tried to steal an item, but the target had no items.";
        return dittoResult({ message: "Tried to steal an item, but the target had no items.", setup });
      }
    }

    case 'DRINK_3': {
      logDitto(log, "Ditto says: Drink 3!");
      const row = applyDrinkRow(state, state.currentPlayerIndex, 3, "Ditto", log, applyDrinkEvent);
      return dittoResult({ message: "Drink 3.", outcomes: [row] });
    }

    case 'WATERFALL': {
      logDitto(log, "Ditto started a Waterfall. Everyone starts drinking in order.");
      return dittoResult({
        message: "Start a Waterfall. Everyone drinks in order.",
        setup: `${currentName} starts a Waterfall. Everyone drinks in order.`
      });
    }

    case 'SHOT': {
      logDitto(log, "Ditto ordered a Shot.");
      const row = applyDrinkRow(state, state.currentPlayerIndex, "Shot", "Ditto", log, applyDrinkEvent);
      return dittoResult({ message: "Shot.", outcomes: [row] });
    }

    case 'RANDOM_CHALLENGE': {
      const selected = randomCard(dittoChallenges(state), rng);
      if (!selected) return dittoResult({ message: 'No Ditto challenges enabled.' });
      const instruction = getCardInstruction(selected);
      const challengeText = `Challenge: ${selected.name} - ${instruction}`;
      logDitto(log, `Ditto challenge: ${selected.name}. ${instruction}`);
      const setup = Array.isArray(selected.setup) ? selected.setup.join(' ') : (selected.setup || selected.instruction);
      return dittoResult({
        message: challengeText,
        setup: `Challenge: ${selected.name}. ${setup}`,
        outcomes: selected.outcomes,
        note: selected.note
      });
    }

    case 'PENALTY_ALL': {
      const penalty = randomCard(state.penaltyDeck, rng) || 'Drink 1';
      const penaltyLabel = getPenaltyDisplayValue(penalty);
      const outcomes = [];
      const affectedNames = [];
      const blockedNames = [];

      state.players.forEach((player, idx) => {
        if (state.includeItems && player?.shield) {
          delete player.shield;
          blockedNames.push(player.name);
          outcomes.push({ who: player.name, text: 'Blocked by Shield' });
          return;
        }

        affectedNames.push(player.name);
        recordPenaltyTaken(state, idx);
        outcomes.push(applyPenaltyResult(state, idx, penalty, log, applyDrinkEvent));
      });

      if (blockedNames.length > 0) {
        updateTurnOrder();
        renderItemsBoard();
      }

      let message = `Penalty for everyone: ${penaltyLabel}. Affected: ${affectedNames.join(', ') || 'nobody'}.`;
      if (blockedNames.length > 0) {
        message += ` Blocked by Shield: ${blockedNames.join(', ')}.`;
      }

      logDitto(log, `Ditto triggered group penalty ${penaltyLabel}. Affected: ${affectedNames.join(', ') || 'nobody'}.`);
      return dittoResult({ message, setup: `Penalty for everyone: ${penaltyLabel}.`, outcomes });
    }

    case TRAP_DITTO_TYPE:
      return dittoResult(runDittoTrap(state, cardIndex, ev, log, applyDrinkEvent));

    case MIRROR_DITTO_TYPE:
      return dittoResult(runDittoMirror(state, cardIndex, ev, log, applyDrinkEvent));

    case CLONE_DITTO_TYPE:
      return dittoResult(runDittoClone(state, cardIndex, ev, log, applyDrinkEvent));

    case HIJACK_DITTO_TYPE: {
      const result = runDittoHijack(state, log, applyDrinkEvent);
      updateTurnOrder();
      return dittoResult(result);
    }

    case LINK_DITTO_TYPE:
      return dittoResult(runDittoLink(state, log, applyDrinkEvent, rng));

    default:
      logDitto(log, "Unknown Ditto effect.");
      return { title: infoTitle, message: "Unknown Ditto effect." };
  }
}

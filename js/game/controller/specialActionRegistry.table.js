import { ACTION_CODES } from '../../logic/actionEffectRegistry.js';
import { drawTurnHand } from '../../logic/deck.js';
import { recordGiveDrinks } from '../../stats.js';
import { resolveRng } from '../../utils/rng.js';
import { createChoiceAction, createTargetPlayerChoiceAction } from './specialActionSupport.js';

function option(id, label, run, variant = 'primary') {
  return { id, label, run, variant };
}

function choose(title, message, options) {
  return { choice: createChoiceAction({ title, message, options }) };
}

function pickPlayer(context, title, message, onPick, isEligible = () => true) {
  return {
    choice: createTargetPlayerChoiceAction({
      state: context.state, title, message, onPick, isEligible, optionVariant: 'primary'
    })
  };
}

function drink({ state, log, applyDrinkEvent }, index, amount, title) {
  if (amount > 0) applyDrinkEvent(state, index, amount, title, log);
}

function give({ state, log }, index, amount, title) {
  if (amount === 0) return;
  recordGiveDrinks(state, index, amount);
  log(`${state.players[index].name} gives ${amount} (${title}).`);
}

function handleFourOrFate() {
  const title = 'Four or Fate';
  return choose(title, 'Drink 4, or roll a d8 and drink the result.', [
    option('drink_4', 'Drink 4', (ctx) => {
      drink(ctx, ctx.currentPlayerIndex, 4, title);
      return { message: 'You drink 4.' };
    }, 'danger'),
    option('roll_d8', 'Roll d8', (ctx) => {
      const amount = Math.floor(resolveRng(ctx.state.rng).nextFloat() * 8) + 1;
      drink(ctx, ctx.currentPlayerIndex, amount, title);
      return { message: `You rolled ${amount}. Drink ${amount}.` };
    })
  ]);
}

function handleSkipTheLine(context) {
  const title = 'Skip the Line';
  const next = (context.currentPlayerIndex + 1) % context.state.players.length;
  const player = context.state.players[next];
  return choose(title, `${player.name} skips their next turn and gives 16 as compensation.`, [
    option('skip', 'Skip the next turn', (ctx) => {
      player.skipNextTurn = true;
      give(ctx, next, 16, title);
      return { endTurn: true };
    })
  ]);
}

function handleCardSwap(context) {
  const title = 'Card Swap';
  const { currentPlayer, currentPlayerIndex, state } = context;
  const canSwap = (index) => index !== currentPlayerIndex && !state.players[index].swappedHand;
  if (currentPlayer.swappedHand || !state.players.some((_, index) => canSwap(index))) {
    return choose(title, 'There are no players available for another swap yet.', [
      option('continue', 'Continue', () => ({ endTurn: true }))
    ]);
  }

  return pickPlayer(context, title, 'Pick a player to swap your next set of cards with. The swap applies when each of you next draws for a new turn.', (ctx, index, name) => {
    const partner = state.players[index];
    const actorHand = drawTurnHand(state);
    const partnerHand = drawTurnHand(state);
    currentPlayer.swappedHand = { from: partner.name, hand: partnerHand };
    partner.swappedHand = { from: currentPlayer.name, hand: actorHand };
    ctx.log(`${currentPlayer.name} and ${name} swap their next sets of cards.`);
    return { message: `Your next cards are swapped with ${name}'s.` };
  }, canSwap);
}

export const tableSpecialActionHandlers = Object.freeze({
  [ACTION_CODES.FOUR_OR_FATE]: handleFourOrFate,
  [ACTION_CODES.SKIP_THE_LINE]: handleSkipTheLine,
  [ACTION_CODES.CARD_SWAP]: handleCardSwap
});

import { ACTION_CODES } from '../../logic/actionEffectRegistry.js';
import { drawTurnHand } from '../../logic/deck.js';
import { applyGiveEvent } from '../../logic/effects.js';
import { nextRegularPlayerIndex } from '../../logic/turnOrder.js';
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
  log(`${state.players[index].name} gives ${amount} (${title}).`);
  applyGiveEvent(state, index, amount, log);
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

function handleSafeOrSpicy() {
  const title = 'Safe or Spicy';
  return choose(title, 'Give 3, or flip a coin. Heads: give 6. Tails: drink 6.', [
    option('give_3', 'Give 3', (ctx) => {
      give(ctx, ctx.currentPlayerIndex, 3, title);
      return { message: 'You give 3.' };
    }),
    option('flip_coin', 'Flip a coin', (ctx) => {
      if (resolveRng(ctx.state.rng).nextFloat() < 0.5) {
        give(ctx, ctx.currentPlayerIndex, 6, title);
        return { message: 'Heads! You give 6.' };
      }

      drink(ctx, ctx.currentPlayerIndex, 6, title);
      return { message: 'Tails! You drink 6.' };
    })
  ]);
}

function handleMobRule() {
  const title = 'Mob Rule';
  return choose(title, 'Everyone votes at the table: you drink 4 or give 4. Pick the majority result. On a tie, pick Drink and drink 2.', [
    option('drink', 'Drink', ({ currentPlayer, log }) => {
      log(`Mob Rule: ${currentPlayer.name} drinks 4 if Drink won or 2 if the vote was tied.`);
      return { endTurn: true };
    }, 'danger'),
    option('give', 'Give', (ctx) => {
      give(ctx, ctx.currentPlayerIndex, 4, title);
      return { endTurn: true };
    })
  ]);
}

function handleSkipTheLine(context) {
  const title = 'Skip the Line';
  const next = nextRegularPlayerIndex(context.state);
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

function handleDrawingStraws(context) {
  return pickPlayer(context, 'Drawing Straws', 'On three, everyone points. Select the player with the most votes to give them an extra turn now.', ({ state }, index) => {
    (state.pendingExtraTurns ??= []).unshift({ playerIndex: index });
    return { endTurn: true };
  });
}

export const tableSpecialActionHandlers = Object.freeze({
  [ACTION_CODES.FOUR_OR_FATE]: handleFourOrFate,
  [ACTION_CODES.SAFE_OR_SPICY]: handleSafeOrSpicy,
  [ACTION_CODES.MOB_RULE]: handleMobRule,
  [ACTION_CODES.SKIP_THE_LINE]: handleSkipTheLine,
  [ACTION_CODES.CARD_SWAP]: handleCardSwap,
  [ACTION_CODES.DRAWING_STRAWS]: handleDrawingStraws
});

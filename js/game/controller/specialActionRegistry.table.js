import { ACTION_CODES } from '../../logic/actionEffectRegistry.js';
import { drawTurnHand } from '../../logic/deck.js';
import { applyGiveEvent } from '../../logic/effects.js';
import { nextRegularPlayerIndex } from '../../logic/turnOrder.js';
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

function give({ state, log }, index, amount, title) {
  if (amount === 0) return;
  log(`${state.players[index].name} gives ${amount} (${title}).`);
  applyGiveEvent(state, index, amount, log);
}

function handleMobRule() {
  const title = 'Mob Rule';
  return choose(title, 'Everyone votes at the table: you drink 4 or give 4. Pick the majority result. On a tie, pick Drink and drink 2.', [
    option('drink', 'Drink', () => choose(title, 'Was the vote tied?', [
      option('drink_won', 'Drink won (Drink 4)', ({ state, currentPlayerIndex, log, applyDrinkEvent }) => {
        applyDrinkEvent(state, currentPlayerIndex, 4, title, log);
        return { endTurn: true };
      }, 'danger'),
      option('tie', 'Tie (Drink 2)', ({ state, currentPlayerIndex, log, applyDrinkEvent }) => {
        applyDrinkEvent(state, currentPlayerIndex, 2, title, log);
        return { endTurn: true };
      }, 'danger')
    ]), 'danger'),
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
  const setup = `${player.name} skips their next turn. As compensation, ${player.name} gets to give 16 drinks now.`;
  return {
    card: { setup, outcomes: [{ who: player.name, kind: 'give', amount: 16 }] },
    ...choose(title, setup, [
      option('skip', `Skip ${player.name}'s turn`, (ctx) => {
        player.skipNextTurn = true;
        give(ctx, next, 16, title);
        return { endTurn: true };
      })
    ])
  };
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

  return pickPlayer(context, title, 'Pick the player who will get the hand you leave behind.', (ctx, index, name) => {
    const partner = state.players[index];
    const hands = [drawTurnHand(state), drawTurnHand(state)];
    const labels = ['Hand A', 'Hand B'];
    const options = hands.map((hand, handIndex) => ({
      ...option(`hand_${handIndex}`, `Take ${labels[handIndex]}`, ({ log }) => {
        const otherIndex = 1 - handIndex;
        currentPlayer.swappedHand = { from: partner.name, hand };
        partner.swappedHand = { from: currentPlayer.name, hand: hands[otherIndex] };
        log(`Card Swap: ${currentPlayer.name} chose ${labels[handIndex]}. ${name} gets ${labels[otherIndex]}.`);
        return {
          message: `${currentPlayer.name} gets ${labels[handIndex]}. ${name} gets ${labels[otherIndex]}. Each hand is dealt on its player's next turn.`,
          card: {
            setup: "Each hand is dealt on its player's next turn.",
            outcomes: [
              { who: currentPlayer.name, text: `Gets ${labels[handIndex]}` },
              { who: name, text: `Gets ${labels[otherIndex]}` }
            ]
          }
        };
      }),
      hand
    }));
    return choose(title, `Choose the hand you want for your next turn. ${name} gets the other hand on their next turn.`, options);
  }, canSwap);
}

function handleDrawingStraws(context) {
  return pickPlayer(context, 'Drawing Straws', 'On three, everyone points. Select the player with the most votes to give them an extra turn now.', ({ state }, index) => {
    (state.pendingExtraTurns ??= []).unshift({ playerIndex: index });
    return { endTurn: true };
  });
}

export const tableSpecialActionHandlers = Object.freeze({
  [ACTION_CODES.MOB_RULE]: handleMobRule,
  [ACTION_CODES.SKIP_THE_LINE]: handleSkipTheLine,
  [ACTION_CODES.CARD_SWAP]: handleCardSwap,
  [ACTION_CODES.DRAWING_STRAWS]: handleDrawingStraws
});

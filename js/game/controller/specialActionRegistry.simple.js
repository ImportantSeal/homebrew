import { ACTION_CODES } from '../../logic/actionEffectRegistry.js';
import { resolveRng } from '../../utils/rng.js';
import { applyEveryoneDrink } from './specialActionSupport.js';
import { actorNameFromContext, createChoiceResult } from './specialActionRegistry.shared.js';

function handleWhoKnowsYou(context) {
  const { state, log } = context;
  const actorName = actorNameFromContext(context);

  if ((state.players?.length || 0) < 2) {
    log("Who Knows You needs at least two players.");
    return;
  }

  log(`${actorName} asks anyone a question about ${actorName}. Wrong answer -> responder drinks 3. Correct answer -> ${actorName} drinks 3.`);
}

function handleEverybodyDrinkClink(context) {
  const { state, log, applyDrinkEvent } = context;

  applyEveryoneDrink(state, 1, "Everybody Drink", log, applyDrinkEvent);
  log("Everybody drinks 1 and clinks glasses.");
}

function handleDoubleOrNothingD6(context) {
  const title = "Double Down";
  return createChoiceResult({
    key: ACTION_CODES.DOUBLE_OR_NOTHING_D6,
    title,
    message: "Choose Drink 4 or roll a d6.",
    variant: "choice",
    options: [
      {
        id: "drink_4",
        label: "Drink 4",
        run: ({ state, currentPlayerIndex, log, applyDrinkEvent }) => {
          applyDrinkEvent(state, currentPlayerIndex, 4, title, log);
          return { endTurn: true };
        }
      },
      {
        id: "roll_d6",
        label: "Roll d6",
        run: ({ state, currentPlayerIndex, log, applyDrinkEvent }) => {
          const roll = 1 + Math.floor(resolveRng(state.rng).nextFloat() * 6);
          const amount = roll <= 3 ? 8 : 0;
          const message = `Rolled ${roll}. Drink ${amount}.`;
          log?.(`${title}: ${message}`);
          const drink = amount > 0 ? applyDrinkEvent(state, currentPlayerIndex, amount, title, log) : null;
          const who = state.players?.[currentPlayerIndex]?.name ?? 'You';
          const card = {
            setup: `Rolled ${roll}.`,
            outcomes: [drink?.doubled ? { who, kind: 'drink', text: drink.label } : { who, kind: 'drink', amount }]
          };
          return { endTurn: true, message, card };
        }
      }
    ]
  }, context.log, "Double Down choice setup failed.");
}

function handleDrinkAndDrawAgain(context) {
  const { state, currentPlayerIndex, log, applyDrinkEvent } = context;
  const actorName = actorNameFromContext(context);

  applyDrinkEvent(state, currentPlayerIndex, 1, "Drink and Draw Again", log);
  log(`${actorName} keeps their turn and draws new cards.`);
  return { endTurn: false, refreshCards: true };
}

function handleRiskyRollD20(context) {
  context.log("Risky Roll: roll a d20 manually now. On 1 you down your drink, on 20 everyone else downs, on 2-19 nothing happens.");
}

export const simpleSpecialActionHandlers = Object.freeze({
  [ACTION_CODES.WHO_KNOWS_YOU]: handleWhoKnowsYou,
  [ACTION_CODES.EVERYBODY_DRINK_CLINK]: handleEverybodyDrinkClink,
  [ACTION_CODES.DOUBLE_OR_NOTHING_D6]: handleDoubleOrNothingD6,
  [ACTION_CODES.DRINK_AND_DRAW_AGAIN]: handleDrinkAndDrawAgain,
  [ACTION_CODES.RISKY_ROLL_D20]: handleRiskyRollD20
});

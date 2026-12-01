import { ACTION_CODES } from '../../logic/actionEffectRegistry.js';
import { drawTurnHand } from '../../logic/deck.js';
import { recordGiveDrinks } from '../../stats.js';
import { resolveRng } from '../../utils/rng.js';
import { createChoiceAction, createTargetPlayerChoiceAction } from './specialActionSupport.js';

function option(id, label, run, variant = 'primary') {
  return { id, label, run, variant };
}

function choose(title, message, options, countdownSeconds = 0) {
  return { choice: createChoiceAction({ title, message, options, countdownSeconds }) };
}

function pickPlayer(context, title, message, onPick, isEligible = () => true) {
  return {
    choice: createTargetPlayerChoiceAction({
      state: context.state, title, message, onPick, isEligible, optionVariant: 'primary'
    })
  };
}

function pickOther(context, title, message, onPick) {
  return pickPlayer(context, title, message, onPick, (index) => index !== context.currentPlayerIndex);
}

function chooseNumber(title, message, min, max, onPick, label = String) {
  const options = Array.from({ length: max - min + 1 }, (_, index) => {
    const number = index + min;
    return option(String(number), label(number), (context) => onPick(context, number));
  });
  return choose(title, message, options);
}

function drink({ state, log, applyDrinkEvent }, index, amount, title) {
  if (amount > 0) applyDrinkEvent(state, index, amount, title, log);
}

function give({ state, log }, index, amount, title, targetIndex = null) {
  if (amount === 0) return;
  const recipient = targetIndex === null ? '' : ` to ${state.players[targetIndex].name}`;
  recordGiveDrinks(state, index, amount);
  log(`${state.players[index].name} gives ${amount}${recipient} (${title}).`);
}

function handleMindMeld(context) {
  const title = 'Mind Meld';
  return pickOther(context, title, 'Pick a player to play Mind Meld with.', (_, partner, name) => {
    const actor = context.currentPlayerIndex;
    function attempt(number) {
      return choose(title, `Attempt ${number} of 3. Count to three and each say a word linking the previous two words.`, [
        option('match', 'We matched', (ctx) => {
          give(ctx, actor, 2, title);
          give(ctx, partner, 2, title);
          return { message: `You and ${name} each give 2.` };
        }),
        option('no_match', 'No match', (ctx) => {
          if (number < 3) return attempt(number + 1);
          drink(ctx, actor, 2, title);
          drink(ctx, partner, 2, title);
          return { message: `You and ${name} each drink 2.` };
        }, 'danger')
      ]);
    }

    return choose(title, `You and ${name} count to three and each say a random word. Then try to match within three attempts.`, [
      option('start', 'We said our first words', () => attempt(1))
    ]);
  });
}

function handleBartender(context) {
  const title = 'Bartender';
  return pickOther(context, title, 'Pick a player to make a drink for.', (_, _target, name) =>
    chooseNumber(title, `Make a drink for ${name}. After tasting it, they rate it from 0 to 5 stars.`, 0, 5,
      (ctx, stars) => {
        give(ctx, ctx.currentPlayerIndex, stars, title);
        return { message: `${name} rated the drink ${stars}/5. You give ${stars}.` };
      }, (stars) => `${stars} ${stars === 1 ? 'star' : 'stars'}`)
  );
}

function handleSpeedPortrait(context) {
  const title = 'Speed Portrait';
  return pickOther(context, title, 'Pick a player to draw.', (_, _target, name) =>
    choose(title, `Get ready to draw ${name} in 30 seconds.`, [
      option('start', 'Start 30-second timer', () =>
        choose(title, `${name}, choose whether to keep the portrait when time is up.`, [
          option('keep', 'Keep it', (ctx) => {
            give(ctx, ctx.currentPlayerIndex, 4, title);
            return { message: `${name} keeps the portrait. You give 4.` };
          }),
          option('reject', 'Reject it', (ctx) => {
            drink(ctx, ctx.currentPlayerIndex, 4, title);
            return { message: `${name} rejects the portrait. You drink 4.` };
          }, 'danger')
        ], 30)
      )
    ])
  );
}

function handleMysteryPrice(context) {
  const title = 'Mystery Price';
  return pickOther(context, title, 'Pick a player to offer the mystery price to.', (_, target, name) =>
    choose(title, `Secretly write down a number from 1 to 6. ${name}, choose before seeing the number.`, [
      option('fixed', 'Drink 3', (ctx) => {
        drink(ctx, target, 3, title);
        return { message: `${name} drinks 3.` };
      }),
      option('hidden', 'Take the hidden number', () =>
        chooseNumber(title, 'Reveal the number you wrote down and enter it here.', 1, 6, (ctx, amount) => {
          drink(ctx, target, amount, title);
          return { message: `${name} drinks ${amount}.` };
        })
      )
    ])
  );
}

function handleTheBill(context) {
  const title = 'The Bill';
  const picks = [];
  function recordPick(index) {
    const name = context.state.players[index].name;
    return chooseNumber(title, `How many fingers did ${name} show?`, 0, 4, (ctx, amount) => {
      picks.push(amount);
      if (picks.length < ctx.state.players.length) return recordPick(index + 1);

      const total = picks.reduce((sum, pick) => sum + pick, 0);
      const lowest = Math.min(...picks);
      const payOwn = total >= 8;
      picks.forEach((pick, playerIndex) =>
        drink(ctx, playerIndex, payOwn ? pick : pick === lowest ? 4 : 0, title)
      );

      return {
        message: payOwn
          ? `Total: ${total}. Everyone drinks their own number.`
          : `Total: ${total}. ${ctx.state.players.filter((_, i) => picks[i] === lowest).map((player) => player.name).join(', ')} drink 4 each.`
      };
    });
  }

  return choose(title, 'Everyone secretly picks 0–4 and reveals with their fingers at the same time. If the total is at least 8, everyone drinks their own number. Otherwise, each player tied for the lowest number drinks 4.', [
    option('revealed', 'Everyone has revealed', () => recordPick(0))
  ]);
}

function handleHitman() {
  return choose('Hitman', 'Secretly write down a target. If someone else makes that player drink before your next turn, give 4. Otherwise, drink 4.', [
    option('ready', 'I wrote down my target', ({ currentPlayer }) => {
      currentPlayer.hitmanPending = true;
      return { endTurn: true };
    })
  ]);
}

export function createHitmanResolution(player) {
  const title = 'Hitman';
  const resolve = (success) => (context) => {
    delete player.hitmanPending;
    if (success) give(context, context.currentPlayerIndex, 4, title);
    else drink(context, context.currentPlayerIndex, 4, title);
    return { endTurn: false, message: success ? 'You give 4.' : 'You drink 4.' };
  };

  return createChoiceAction({
    title,
    message: `${player.name}, reveal the target you wrote down. Did someone else make them drink before this turn?`,
    options: [
      option('hit', 'Yes, give 4', resolve(true)),
      option('miss', 'No, drink 4', resolve(false), 'danger')
    ]
  });
}

function handleLeftOrRight(context) {
  const title = 'Left or Right';
  return pickOther(context, title, 'Secretly split 7 drinks between your hands, then pick a player to choose one.', (_, target, name) => {
    const pickHand = (hand) =>
      chooseNumber(title, `Reveal how many of the 7 drinks were in your ${hand} hand.`, 0, 7, (ctx, amount) => {
        drink(ctx, target, amount, title);
        drink(ctx, ctx.currentPlayerIndex, 7 - amount, title);
        return { message: `${name} drinks ${amount}. You drink ${7 - amount}.` };
      });

    return choose(title, `${name}, choose a hand without seeing the split.`, [
      option('left', 'Left hand', () => pickHand('left')),
      option('right', 'Right hand', () => pickHand('right'))
    ]);
  });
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

function handleTrickleDown(context) {
  const title = 'Trickle Down';
  if (context.state.players.length < 3) {
    return choose(title, 'Trickle Down needs at least three players.', [
      option('continue', 'Continue', () => ({ endTurn: true }))
    ]);
  }

  const actor = context.currentPlayerIndex;
  const picked = [];
  function passFrom(ctx, source, remaining) {
    const name = ctx.state.players[source].name;
    const isEligible = (index) => index !== source && !picked.includes(index);
    return pickPlayer(ctx, title, `${name}, pick a player to give ${remaining} to.`, (nextCtx, target) => {
      picked.push(target);
      give(nextCtx, source, remaining, title, target);
      drink(nextCtx, target, remaining, title);
      if (remaining > 1) return passFrom(nextCtx, target, remaining - 1);
      return { message: `${name} gives the last drink to ${nextCtx.state.players[target].name}.` };
    }, isEligible);
  }
  return passFrom(context, actor, 3);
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
  [ACTION_CODES.MIND_MELD]: handleMindMeld,
  [ACTION_CODES.BARTENDER]: handleBartender,
  [ACTION_CODES.SPEED_PORTRAIT]: handleSpeedPortrait,
  [ACTION_CODES.MYSTERY_PRICE]: handleMysteryPrice,
  [ACTION_CODES.THE_BILL]: handleTheBill,
  [ACTION_CODES.HITMAN]: handleHitman,
  [ACTION_CODES.LEFT_OR_RIGHT]: handleLeftOrRight,
  [ACTION_CODES.FOUR_OR_FATE]: handleFourOrFate,
  [ACTION_CODES.TRICKLE_DOWN]: handleTrickleDown,
  [ACTION_CODES.SKIP_THE_LINE]: handleSkipTheLine,
  [ACTION_CODES.CARD_SWAP]: handleCardSwap
});

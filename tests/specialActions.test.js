import test from 'node:test';
import assert from 'node:assert/strict';

import { runSpecialAction, runSpecialChoiceAction } from '../js/game/controller/specialActions.js';
import { dealTurnCards } from '../js/logic/deck.js';
import { applyDrinkEvent } from '../js/logic/effects.js';
import { getObjectCardPool } from '../js/logic/objectCardCycle.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { gameData } from '../js/gameData.js';
import { ACTION_CODES } from '../js/logic/actionEffectRegistry.js';
import { createInitialState } from '../js/state.js';
import { getStatsSnapshot } from '../js/stats.js';

function createState() {
  return {
    players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    currentPlayerIndex: 0,
    effects: [],
    stats: { players: [], updatedAt: 0 }
  };
}

function createLogCollector() {
  const lines = [];
  return {
    lines,
    log: (line) => lines.push(String(line))
  };
}

function createContext(state, log) {
  return {
    state,
    currentPlayer: state.players[0],
    currentPlayerIndex: 0,
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    log,
    applyDrinkEvent,
    rollPenaltyCard: () => {}
  };
}

function runChoice(choiceAction, optionId, state, log) {
  return runSpecialChoiceAction(
    choiceAction,
    optionId,
    createContext(state, log)
  );
}

test('Pocket Tax counts each inventory and stays out of games with items disabled', () => {
  const state = createState();
  const { log } = createLogCollector();
  state.players[0].inventory = ['Shield', 'Shield'];
  state.players[2].inventory = ['Immunity'];

  runSpecialAction('POCKET_TAX', createContext(state, log));
  assert.deepEqual(getStatsSnapshot(state).map(({ drinksTaken }) => drinksTaken), [2, 0, 1]);

  const special = gameData.special;
  assert.ok(getObjectCardPool({ special, includeItems: true }, special).some(({ name }) => name === 'Pocket Tax'));
  assert.ok(!getObjectCardPool({ special, includeItems: false }, special).some(({ name }) => name === 'Pocket Tax'));
});

test('CHAOS_BUTTON returns reusable choice action payload', () => {
  const state = createState();
  const { log } = createLogCollector();
  const result = runSpecialAction('CHAOS_BUTTON', createContext(state, log));

  assert.equal(result?.endTurn, false);
  assert.equal(result?.choice?.type, 'choice');
  assert.equal(result?.choice?.key, 'CHAOS_BUTTON');
  assert.equal(Array.isArray(result?.choice?.options), true);
  assert.equal(result.choice.options.length, 2);
});

test('CHAOS_BUTTON option everybody drinks 3 affects all players', () => {
  const state = createState();
  const { lines, log } = createLogCollector();
  const actionResult = runSpecialAction('CHAOS_BUTTON', createContext(state, log));

  const choiceResult = runSpecialChoiceAction(
    actionResult.choice,
    'everybody_drinks_3',
    createContext(state, log)
  );

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.equal(state.stats.players[1].drinksTaken, 3);
  assert.equal(state.stats.players[2].drinksTaken, 3);
  assert.ok(lines.some((line) => line.includes('Chaos Button choice: everybody drinks 3 now.')));
  assert.ok(lines.some((line) => line.includes('Everybody drinks 3.')));
});

test('CHAOS_BUTTON option drink and draw again keeps turn and refreshes cards', () => {
  const state = createState();
  const { lines, log } = createLogCollector();
  const actionResult = runSpecialAction('CHAOS_BUTTON', createContext(state, log));

  const choiceResult = runSpecialChoiceAction(
    actionResult.choice,
    'drink_1_draw_again',
    createContext(state, log)
  );

  assert.deepEqual(choiceResult, { endTurn: false, refreshCards: true });
  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(state.stats.players[1].drinksTaken, 0);
  assert.equal(state.stats.players[2].drinksTaken, 0);
  assert.ok(lines.some((line) => line.includes('A keeps their turn and draws one extra card.')));
});

test('WHO_KNOWS_YOU uses Drink 3 wording in history log', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  runSpecialAction('WHO_KNOWS_YOU', createContext(state, log));

  assert.ok(lines.some((line) => line.includes('Wrong answer -> responder drinks 3.')));
  assert.ok(lines.some((line) => line.includes('Correct answer -> A drinks 3.')));
  assert.ok(!lines.some((line) => /Penalty card/i.test(line)));
});

test('CHAOS_REFERENDUM_GROUP penalty choice queues manual group penalties and keeps turn pending', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const actionResult = runSpecialAction('CHAOS_REFERENDUM_GROUP', createContext(state, log));
  const choiceResult = runSpecialChoiceAction(
    actionResult.choice,
    'everybody_penalty_card',
    createContext(state, log)
  );

  assert.deepEqual(choiceResult, { endTurn: false });
  assert.equal(state.penaltySource, 'group_pending');
  assert.equal(state.penaltyGroup?.active, true);
  assert.deepEqual(state.penaltyGroup?.queue, [0, 1, 2]);
  assert.equal(state.penaltyGroup?.cursor, 0);
  assert.ok(lines.some((line) => line.includes('Chaos Referendum: everybody takes a Penalty card.')));
});

test('PENALTY_ALL_MANUAL queues one shared penalty roll for all players', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const result = runSpecialAction('PENALTY_ALL_MANUAL', createContext(state, log));

  assert.deepEqual(result, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.equal(state.penaltyGroup?.active, true);
  assert.equal(state.penaltyGroup?.mode, 'shared');
  assert.deepEqual(state.penaltyGroup?.queue, [0, 1, 2]);
  assert.equal(state.penaltyGroup?.cursor, 0);
  assert.ok(lines.some((line) => line.includes('Fun for Whole Family: roll the Penalty Deck once')));
});

test('SHARE_PENALTY_LOCKED asks for the partner before any Penalty card is queued', () => {
  const state = createState();
  const { log } = createLogCollector();

  const result = runSpecialAction('SHARE_PENALTY_LOCKED', createContext(state, log));

  assert.equal(result.endTurn, false);
  assert.equal(result.choice?.type, 'choice');
  assert.deepEqual(result.choice.options.map((option) => option.id), ['target_1', 'target_2']);
  assert.equal(state.penaltySource, undefined);
  assert.equal(state.penaltyGroup, undefined);
});

test('SHARE_PENALTY_LOCKED queues one shared Penalty roll for you and the picked player', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const result = runSpecialAction('SHARE_PENALTY_LOCKED', createContext(state, log));
  const picked = runChoice(result.choice, 'target_2', state, log);

  assert.deepEqual(picked, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.equal(state.penaltyGroup?.mode, 'shared');
  assert.deepEqual(state.penaltyGroup?.queue, [0, 2]);
  assert.equal(state.penaltyGroup?.targetLabel, 'A and C');
  assert.ok(lines.some((line) => line.includes('Share Penalty: roll the Penalty Deck once. A and C both take it.')));
});

test('SHARE_PENALTY_LOCKED ends the turn when nobody else can share', () => {
  const state = createState();
  state.players = [{ name: 'A' }];
  const { lines, log } = createLogCollector();

  const result = runSpecialAction('SHARE_PENALTY_LOCKED', createContext(state, log));

  assert.deepEqual(result, { endTurn: true });
  assert.ok(lines.some((line) => line.includes('Share Penalty needs at least two players.')));
});

test('MUTUAL_DAMAGE allows self target and applies Drink 3 once', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const actionResult = runSpecialAction('MUTUAL_DAMAGE', createContext(state, log));
  const firstChoice = runSpecialChoiceAction(
    actionResult.choice,
    'you_and_target_drink_3',
    createContext(state, log)
  );
  assert.equal(firstChoice?.endTurn, false);
  assert.equal(firstChoice?.choice?.type, 'choice');

  const targetChoice = runSpecialChoiceAction(
    firstChoice.choice,
    'target_0',
    createContext(state, log)
  );

  assert.deepEqual(targetChoice, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.equal(state.stats.players[1].drinksTaken, 0);
  assert.equal(state.stats.players[2].drinksTaken, 0);
  assert.ok(lines.some((line) => line.includes('picked themselves and drinks 3')));
});

test('all configured action codes execute without throwing', () => {
  const configuredActions = Array.from(new Set([
    ...gameData.socialCards.flatMap((card) => card.subcategories),
    ...(gameData.crowdChallenge?.subcategories || []),
    ...(gameData.special?.subcategories || [])
  ].map((entry) => entry?.action).filter(Boolean)));

  assert.deepEqual(new Set(configuredActions), new Set(Object.values(ACTION_CODES)));

  configuredActions.forEach((actionCode) => {
    const state = createState();
    const { log } = createLogCollector();
    assert.doesNotThrow(() => runSpecialAction(actionCode, createContext(state, log)), actionCode);
  });
});

test('Mob Rule records drink, tie and give outcomes of the table vote', () => {
  const state = createState();
  const { lines, log } = createLogCollector();
  const { choice } = runSpecialAction('MOB_RULE', createContext(state, log));

  assert.deepEqual(choice.options.map(({ label }) => label), ['Drink', 'Give']);
  assert.match(choice.message, /tie, pick Drink and drink 2/i);
  const { choice: drinkChoice } = runChoice(choice, 'drink', state, log);
  assert.equal(getStatsSnapshot(state)[0].drinksTaken, 0);
  assert.deepEqual(runChoice(drinkChoice, 'drink_won', state, log), { endTurn: true });
  assert.deepEqual(runChoice(drinkChoice, 'tie', state, log), { endTurn: true });
  assert.equal(getStatsSnapshot(state)[0].drinksTaken, 6);
  assert.deepEqual(runChoice(choice, 'give', state, log), { endTurn: true });
  assert.equal(getStatsSnapshot(state)[0].drinksGiven, 4);
});

test('Trickle Down enters the draw pool when three players are present', () => {
  const state = createState();
  const parent = gameData.crowdChallenge;
  const hasTrickleDown = () => getObjectCardPool(state, parent).some((card) => card.name === 'Trickle Down');
  assert.equal(hasTrickleDown(), true);
  state.players.pop();
  assert.equal(hasTrickleDown(), false);
});

test('Skip the Line pays compensation and skips exactly one turn', () => {
  const state = createState();
  const { log } = createLogCollector();
  const { choice, card } = runSpecialAction('SKIP_THE_LINE', createContext(state, log));
  const skipped = state.players[1].name;
  assert.ok(card.setup.startsWith(skipped + ' skips'));
  assert.equal(card.outcomes[0].who, skipped);
  assert.equal(choice.options[0].label, `Skip ${skipped}'s turn`);
  assert.equal(runChoice(choice, 'skip', state, log).endTurn, true);
  assert.equal(getStatsSnapshot(state)[1].drinksGiven, 16);
  advanceTurnOrder(state, log);
  assert.equal(state.currentPlayerIndex, 2);
  advanceTurnOrder(state, log);
  advanceTurnOrder(state, log);
  assert.equal(state.currentPlayerIndex, 1);
});

test('Card Swap reserves the chosen hand only after selection and preserves both mystery cards', () => {
  const state = createInitialState();
  state.players = createState().players;
  const originalHand = state.currentCards;
  const { log } = createLogCollector();
  const { choice } = runSpecialAction('CARD_SWAP', createContext(state, log));
  const { choice: handChoice } = runChoice(choice, 'target_1', state, log);
  const [handA, handB] = handChoice.options.map(option => option.hand);

  const [actor, partner] = state.players;
  assert.equal(state.currentCards, originalHand);
  assert.equal(actor.swappedHand, undefined);
  assert.equal(partner.swappedHand, undefined);
  assert.equal(handA.cards.length, 3);
  assert.equal(handB.cards.length, 3);

  runChoice(handChoice, 'hand_1', state, log);

  assert.equal(actor.swappedHand.from, 'B');
  assert.equal(partner.swappedHand.from, 'A');
  assert.equal(actor.swappedHand.hand, handB);
  assert.equal(partner.swappedHand.hand, handA);

  for (const { swappedHand: { hand } } of [partner, actor]) {
    dealTurnCards(state, { nextFloat: () => assert.fail('Unexpected fresh deal') }, hand);
    assert.equal(state.currentCards, hand.cards);
    assert.equal(state.hiddenIndexes, hand.hiddenIndexes);
    assert.ok(hand.hiddenIndexes.every(index => state.revealed[index] === false));
  }
});

test('Drawing Straws inserts an extra turn before the next regular player', () => {
  for (const winner of [0, 1, 2]) {
    const state = createState();
    const { lines, log } = createLogCollector();
    const { choice } = runSpecialAction('DRAWING_STRAWS', createContext(state, log));
    assert.deepEqual(choice.options.map(({ label }) => label), ['A', 'B', 'C']);
    assert.deepEqual(runChoice(choice, `target_${winner}`, state, log), { endTurn: true });

    advanceTurnOrder(state, log);
    assert.equal(state.currentPlayerIndex, winner);
    assert.equal(state.resumeTurnIndex, 1);
    assert.ok(lines.includes(`Drawing Straws: ${state.players[winner].name} takes an extra turn.`));

    advanceTurnOrder(state, log);
    assert.equal(state.currentPlayerIndex, 1);
    assert.equal(state.resumeTurnIndex, null);
    advanceTurnOrder(state, log);
    assert.equal(state.currentPlayerIndex, 2);
  }
});

test('Drawing Straws preserves the regular cursor and pending skips through chained extra turns', () => {
  const state = createState();
  const { log } = createLogCollector();
  const chooseWinner = (winner) => {
    const { choice } = runSpecialAction('DRAWING_STRAWS', createContext(state, log));
    runChoice(choice, `target_${winner}`, state, log);
    advanceTurnOrder(state, log);
    assert.equal(state.currentPlayerIndex, winner);
  };

  state.players[1].skipNextTurn = true;
  chooseWinner(2);
  chooseWinner(1);
  assert.equal(state.players[1].skipNextTurn, true);

  advanceTurnOrder(state, log);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(state.players[1].skipNextTurn, undefined);
  assert.equal(state.resumeTurnIndex, null);
});

test('EVERYBODY_DRINK_CLINK applies Drink 1 to all players', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  runSpecialAction('EVERYBODY_DRINK_CLINK', createContext(state, log));

  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(state.stats.players[1].drinksTaken, 1);
  assert.equal(state.stats.players[2].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('Everybody drinks 1 and clinks glasses.')));
});

test('Double Down records Drink 4 only after the fixed option is chosen', () => {
  const state = createState();
  const { log } = createLogCollector();
  state.rng = { nextFloat: () => assert.fail('The fixed option must not roll') };
  const { choice } = runSpecialAction('DOUBLE_OR_NOTHING_D6', createContext(state, log));

  assert.equal(getStatsSnapshot(state)[0].drinksTaken, 0);
  assert.deepEqual(runChoice(choice, 'drink_4', state, log), { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 4);
});

for (const [random, roll, amount] of [[0, 1, 8], [0.49, 3, 8], [0.5, 4, 0], [0.99, 6, 0]]) {
  test(`Double Down records only Drink ${amount} on a roll of ${roll}`, () => {
    const state = createState();
    const { log } = createLogCollector();
    state.rng = { nextFloat: () => random };
    const { choice } = runSpecialAction('DOUBLE_OR_NOTHING_D6', createContext(state, log));

    assert.deepEqual(runChoice(choice, 'roll_d6', state, log), {
      endTurn: true,
      message: `Rolled ${roll}. Drink ${amount}.`,
      card: {
        setup: `Rolled ${roll}.`,
        outcomes: [{ who: 'A', kind: 'drink', amount }]
      }
    });
    assert.equal(getStatsSnapshot(state)[0].drinksTaken, amount);
    assert.equal(getStatsSnapshot(state)[0].drinksGiven, 0);
  });
}

test('DRINK_AND_DRAW_AGAIN keeps turn and refreshes cards', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const result = runSpecialAction('DRINK_AND_DRAW_AGAIN', createContext(state, log));

  assert.deepEqual(result, { endTurn: false, refreshCards: true });
  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('keeps their turn and draws new cards')));
});

test('SELFISH_SWITCH option give_6 records give stats', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('SELFISH_SWITCH', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'give_6', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksGiven, 6);
  assert.ok(lines.some((line) => line.includes('gives 6 drinks total')));
});

test('MERCY_OR_MAYHEM target flow applies Drink 4 to selected player', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('MERCY_OR_MAYHEM', createContext(state, log));
  const firstChoice = runChoice(action.choice, 'pick_player_drinks_4', state, log);
  assert.equal(firstChoice?.endTurn, false);
  assert.equal(firstChoice?.choice?.type, 'choice');

  const targetChoice = runChoice(firstChoice.choice, 'target_2', state, log);
  assert.deepEqual(targetChoice, { endTurn: true });
  assert.equal(state.stats.players[2].drinksTaken, 4);
  assert.ok(lines.some((line) => line.includes('C drinks 4 (Mercy or Mayhem).')));
});

test('MERCY_OR_MAYHEM everyone option applies Drink 1 to all', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('MERCY_OR_MAYHEM', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'everybody_drinks_1', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(state.stats.players[1].drinksTaken, 1);
  assert.equal(state.stats.players[2].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('Everybody drinks 1.')));
});

test('LAST_CALL_INSURANCE take_shot option applies Shot to current player', () => {
  const state = createState();
  const { log } = createLogCollector();

  const action = runSpecialAction('LAST_CALL_INSURANCE', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'take_shot', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 1);
});

test('CHAOS_REFERENDUM_GROUP everybody_drinks_5 option applies Drink 5 to all', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('CHAOS_REFERENDUM_GROUP', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'everybody_drinks_5', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 5);
  assert.equal(state.stats.players[1].drinksTaken, 5);
  assert.equal(state.stats.players[2].drinksTaken, 5);
  assert.ok(lines.some((line) => line.includes('Chaos Referendum result: everybody drinks 5.')));
});

test('PENALTY_INSURANCE draw_penalty option queues penalty roll', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('PENALTY_INSURANCE', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'draw_penalty', state, log);

  assert.deepEqual(choiceResult, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.ok(lines.some((line) => line.includes('Penalty Insurance: click the Penalty Deck to roll and continue.')));
});

test('Deal with Devil records Give 6 before queueing the penalty', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('DEAL_WITH_DEVIL', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'give_6_then_penalty', state, log);

  assert.deepEqual(choiceResult, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.equal(state.stats.players[0].drinksGiven, 6);
  const giveIndex = lines.indexOf('A gives 6.');
  const promptIndex = lines.indexOf('Deal with Devil: click the Penalty Deck to roll and continue.');
  assert.ok(giveIndex >= 0 && promptIndex > giveIndex);
});

test('IMMUNITY_OR_SUFFER gain_immunity_drink_5 grants item when items are enabled', () => {
  const state = createState();
  state.includeItems = true;
  state.players[0].inventory = [];
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('IMMUNITY_OR_SUFFER', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'gain_immunity_drink_5', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.deepEqual(state.players[0].inventory, ['Immunity']);
  assert.equal(state.stats.players[0].drinksTaken, 5);
  assert.ok(lines.some((line) => line.includes('gained item: Immunity')));
});

test('ITEM_BUYOUT discard option falls back to Drink 3 when player has no items', () => {
  const state = createState();
  state.includeItems = true;
  state.players[0].inventory = [];
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('ITEM_BUYOUT', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'discard_1_give_8', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.equal(state.stats.players[0].drinksGiven, 0);
  assert.ok(lines.some((line) => line.includes('You have no item to discard. Drink 3 instead.')));
});

test('FINAL_OFFER drink_5_draw_again keeps turn and refreshes cards', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('FINAL_OFFER', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'drink_5_draw_again', state, log);

  assert.deepEqual(choiceResult, { endTurn: false, refreshCards: true });
  assert.equal(state.stats.players[0].drinksTaken, 5);
  assert.ok(lines.some((line) => line.includes('keeps their turn and draws one extra card')));
});

test('COLD_EXIT give_2_redraw records give and refreshes cards', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('COLD_EXIT', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'give_2_redraw', state, log);

  assert.deepEqual(choiceResult, { endTurn: false, refreshCards: true });
  assert.equal(state.stats.players[0].drinksGiven, 2);
  assert.ok(lines.some((line) => line.includes('gives 2 and redraws cards')));
});

test('ALL_IN_TAX give_3_draw_penalty queues penalty and records give', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('ALL_IN_TAX', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'give_3_draw_penalty', state, log);

  assert.deepEqual(choiceResult, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.equal(state.stats.players[0].drinksGiven, 3);
  assert.ok(lines.some((line) => line.includes('All-In Tax: click the Penalty Deck to roll and continue.')));
});

test('IF_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3 triggers only when timed effect is active', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  runSpecialAction('IF_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3', createContext(state, log));
  assert.ok(lines.some((line) => line.includes('no active timed effects')));
  assert.equal(state.stats.players[0], undefined);

  state.effects.push({ type: 'LEFT_HAND', remainingTurns: 2 });
  runSpecialAction('IF_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3', createContext(state, log));
  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.equal(state.stats.players[1].drinksTaken, 3);
  assert.equal(state.stats.players[2].drinksTaken, 3);
});

test('IF_NO_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3 triggers only when no timed effect is active', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push({ type: 'LEFT_HAND', remainingTurns: 1 });
  runSpecialAction('IF_NO_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3', createContext(state, log));
  assert.ok(lines.some((line) => line.includes('active timed effects found, so nothing happens')));
  assert.equal(state.stats.players[0], undefined);

  state.effects = [];
  runSpecialAction('IF_NO_ACTIVE_EFFECTS_EVERYBODY_DRINKS_3', createContext(state, log));
  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.equal(state.stats.players[1].drinksTaken, 3);
  assert.equal(state.stats.players[2].drinksTaken, 3);
});

test('COLLECTOR drinks item count when current player has most items', () => {
  const state = createState();
  state.players[0].inventory = ['Shield', 'Mirror'];
  state.players[1].inventory = ['Immunity'];
  state.players[2].inventory = [];
  const { lines, log } = createLogCollector();

  runSpecialAction('COLLECTOR', createContext(state, log));

  assert.equal(state.stats.players[0].drinksTaken, 2);
  assert.ok(lines.some((line) => line.includes('you have the most items (2). Drink 2.')));
});

test('MINIMALIST gives drinks equal to total items held by others when self has none', () => {
  const state = createState();
  state.players[0].inventory = [];
  state.players[1].inventory = ['Shield', 'Mirror'];
  state.players[2].inventory = ['Immunity'];
  const { lines, log } = createLogCollector();

  runSpecialAction('MINIMALIST', createContext(state, log));

  assert.equal(state.stats.players[0].drinksGiven, 3);
  assert.ok(lines.some((line) => line.includes('you have 0 items -> GIVE 3 drinks')));
});

test('RISKY_ROLL_D20 logs manual d20 rule text', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  runSpecialAction('RISKY_ROLL_D20', createContext(state, log));

  assert.ok(lines.some((line) => line.includes('Risky Roll: roll a d20 manually now.')));
});

test('MUTUAL_DAMAGE everybody_else_drinks_1 applies only to other players', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('MUTUAL_DAMAGE', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'everybody_else_drinks_1', state, log);

  assert.deepEqual(choiceResult, { endTurn: true });
  assert.equal(state.stats.players[0].drinksTaken, 0);
  assert.equal(state.stats.players[1].drinksTaken, 1);
  assert.equal(state.stats.players[2].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('Everybody else drinks 1.')));
});

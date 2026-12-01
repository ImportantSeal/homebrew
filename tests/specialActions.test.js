import test from 'node:test';
import assert from 'node:assert/strict';

import { runSpecialAction, runSpecialChoiceAction } from '../js/game/controller/specialActions.js';
import { createHitmanResolution } from '../js/game/controller/specialActionRegistry.table.js';
import { dealTurnCards } from '../js/logic/deck.js';
import { applyDrinkEvent } from '../js/logic/effects.js';
import { getObjectCardPool } from '../js/logic/objectCardCycle.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { gameData } from '../js/gameData.js';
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
  assert.ok(lines.some((line) => line.includes('Fun for whole family: roll the Penalty Deck once')));
});

test('SHARE_PENALTY_LOCKED arms share flow and keeps turn pending', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const result = runSpecialAction('SHARE_PENALTY_LOCKED', createContext(state, log));

  assert.deepEqual(result, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.deepEqual(state.sharePenalty, {
    active: true,
    sourcePlayerIndex: 0,
    penalty: null
  });
  assert.ok(lines.some((line) => line.includes('Share Penalty active: roll the Penalty Deck')));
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

  assert.equal(configuredActions.length, 36);

  configuredActions.forEach((actionCode) => {
    const state = createState();
    const { log } = createLogCollector();
    assert.doesNotThrow(() => runSpecialAction(actionCode, createContext(state, log)), actionCode);
  });
});

test('table card choices resolve their announced drink and give outcomes', () => {
  const cases = [
    { action: 'MIND_MELD', picks: ['target_1', 'start', 'no_match', 'no_match', 'match'], given: [2, 2, 0] },
    { action: 'MIND_MELD', picks: ['target_1', 'start', 'no_match', 'no_match', 'no_match'], taken: [2, 2, 0] },
    { action: 'BARTENDER', picks: ['target_1', '0'], given: [0, 0, 0] },
    { action: 'BARTENDER', picks: ['target_1', '5'], given: [5, 0, 0] },
    { action: 'SPEED_PORTRAIT', picks: ['target_1', 'start', 'keep'], given: [4, 0, 0] },
    { action: 'SPEED_PORTRAIT', picks: ['target_1', 'start', 'reject'], taken: [4, 0, 0] },
    { action: 'MYSTERY_PRICE', picks: ['target_1', 'fixed'], taken: [0, 3, 0] },
    { action: 'MYSTERY_PRICE', picks: ['target_1', 'hidden', '6'], taken: [0, 6, 0] },
    { action: 'THE_BILL', picks: ['revealed', '4', '4', '0'], taken: [4, 4, 0] },
    { action: 'THE_BILL', picks: ['revealed', '1', '3', '1'], taken: [4, 0, 4] },
    { action: 'LEFT_OR_RIGHT', picks: ['target_1', 'right', '5'], taken: [2, 5, 0] },
    { action: 'LEFT_OR_RIGHT', picks: ['target_1', 'left', '0'], taken: [7, 0, 0] },
    { action: 'FOUR_OR_FATE', picks: ['drink_4'], taken: [4, 0, 0] },
    { action: 'FOUR_OR_FATE', picks: ['roll_d8'], taken: [8, 0, 0] },
    { action: 'TRICKLE_DOWN', picks: ['target_1', 'target_2', 'target_0'], taken: [1, 3, 2], given: [3, 2, 1] }
  ];

  for (const { action, picks, taken = [0, 0, 0], given = [0, 0, 0] } of cases) {
    const state = createState();
    state.rng = { nextFloat: () => 0.99 };
    const { log } = createLogCollector();
    const result = picks.reduce((step, id) => {
      assert.ok(step.choice, `${action} is waiting for ${id}`);
      return runChoice(step.choice, id, state, log);
    }, runSpecialAction(action, createContext(state, log)));
    assert.ok(result?.message, action);
    assert.equal(result.choice, undefined, action);
    const stats = getStatsSnapshot(state);
    assert.deepEqual(stats.map((player) => player.drinksTaken), taken, action);
    assert.deepEqual(stats.map((player) => player.drinksGiven), given, action);
  }
});

test('Hitman settles once while keeping the next turn active', () => {
  for (const success of [true, false]) {
    const state = createState();
    const { log } = createLogCollector();
    const { choice } = runSpecialAction('HITMAN', createContext(state, log));
    assert.equal(runChoice(choice, 'ready', state, log).endTurn, true);
    assert.equal(state.players[0].hitmanPending, true);

    const resolution = createHitmanResolution(state.players[0]);
    assert.equal(runChoice(resolution, success ? 'hit' : 'miss', state, log).endTurn, false);
    assert.equal(state.players[0].hitmanPending, undefined);
    const [stats] = getStatsSnapshot(state);
    assert.equal(stats.drinksGiven, success ? 4 : 0);
    assert.equal(stats.drinksTaken, success ? 0 : 4);
  }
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
  const { choice } = runSpecialAction('SKIP_THE_LINE', createContext(state, log));
  assert.equal(runChoice(choice, 'skip', state, log).endTurn, true);
  assert.equal(getStatsSnapshot(state)[1].drinksGiven, 16);
  advanceTurnOrder(state, log);
  assert.equal(state.currentPlayerIndex, 2);
  advanceTurnOrder(state, log);
  advanceTurnOrder(state, log);
  assert.equal(state.currentPlayerIndex, 1);
});

test('Card Swap deals the reserved hand and preserves the mystery card', () => {
  const state = createInitialState();
  state.players = createState().players;
  const originalHand = state.currentCards;
  const { log } = createLogCollector();
  const { choice } = runSpecialAction('CARD_SWAP', createContext(state, log));
  runChoice(choice, 'target_1', state, log);

  const [actor, partner] = state.players;
  assert.equal(state.currentCards, originalHand);
  assert.equal(actor.swappedHand.from, 'B');
  assert.equal(partner.swappedHand.from, 'A');
  assert.notEqual(actor.swappedHand.hand, partner.swappedHand.hand);
  dealTurnCards(state, { nextFloat: () => assert.fail('Unexpected fresh deal') }, partner.swappedHand.hand);
  assert.equal(state.currentCards, partner.swappedHand.hand.cards);
  assert.equal(state.hiddenIndex, partner.swappedHand.hand.hiddenIndex);
  assert.equal(state.revealed[state.hiddenIndex], false);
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

test('DOUBLE_OR_NOTHING_D6 applies initial Drink 4 to self', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  runSpecialAction('DOUBLE_OR_NOTHING_D6', createContext(state, log));

  assert.equal(state.stats.players[0].drinksTaken, 4);
  assert.ok(lines.some((line) => line.includes('Roll a d6 manually')));
});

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

test('MERCY_CLAUSE everybody option applies Drink 1 to all', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('MERCY_CLAUSE', createContext(state, log));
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

test('DEAL_WITH_DEVIL penalty_then_give_6 queues penalty and records give', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  const action = runSpecialAction('DEAL_WITH_DEVIL', createContext(state, log));
  const choiceResult = runChoice(action.choice, 'penalty_then_give_6', state, log);

  assert.deepEqual(choiceResult, { endTurn: false });
  assert.equal(state.penaltySource, 'card_pending');
  assert.equal(state.stats.players[0].drinksGiven, 6);
  assert.ok(lines.some((line) => line.includes('Deal with Devil: click the Penalty Deck to roll and continue.')));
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

  assert.ok(lines.some((line) => line.includes('Risky Roll (d20): roll manually now.')));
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

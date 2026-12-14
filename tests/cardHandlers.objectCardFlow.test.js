import test from 'node:test';
import assert from 'node:assert/strict';

import { createObjectCardFlow } from '../js/game/controller/cardHandlers/objectCardFlow.js';
import { gameData } from '../js/gameData.js';
import { addEffect, createEffect, expireEffectsAtTurnStart, tickEffects } from '../js/logic/effects.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { getCardInstruction } from '../js/utils/cardDisplay.js';

function createHarness(event, overrides = {}) {
  const state = {
    currentPlayerIndex: 0,
    players: [{ name: 'A', inventory: [] }],
    includeItems: true,
    penaltyDeck: ['Drink 1'],
    bags: {}
  };

  const logs = [];
  const logEntries = [];
  const actionScreens = [];
  const calls = {
    flipCardAnimation: [],
    renderEffectsPanel: 0,
    resetCards: 0,
    flashToolsButton: 0
  };

  const flow = createObjectCardFlow({
    state,
    createBag: () => ({ next: () => event }),
    log: (line, options) => {
      const message = String(line);
      logs.push(message);
      logEntries.push({ message, options });
    },
    currentPlayer: () => state.players[state.currentPlayerIndex],
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    nextPlayer: () => {},
    renderEffectsPanel: () => {
      calls.renderEffectsPanel += 1;
    },
    resetCards: () => {
      calls.resetCards += 1;
    },
    openActionScreen: (title, message, options = {}) => {
      actionScreens.push({ title, message, options });
    },
    applyDrinkEvent: () => {},
    rollPenaltyCard: () => {},
    showPenaltyPreview: () => {},
    beginTargetedEffectSelection: () => {},
    addEffect,
    createEffect,
    startChoiceSelection: () => assert.fail('Unexpected card choice'),
    syncBackgroundScene: () => {},
    flashToolsButton: () => {
      calls.flashToolsButton += 1;
    },
    flipCardAnimation: (cardEl, text) => {
      calls.flipCardAnimation.push({ cardEl, text });
    },
    ...overrides
  });

  return { state, logs, logEntries, actionScreens, calls, flow };
}

test('object card flow logs and opens action screen for simple subcard', () => {
  const event = { name: 'Quick Test', instruction: 'Do something fun' };
  const { logs, actionScreens, calls, flow } = createHarness(event);

  const parentCard = { name: 'Special', subcategories: [event] };
  const cardEl = {};

  const endsTurn = flow.handleObjectCardDraw(cardEl, parentCard);

  assert.equal(endsTurn, true);
  assert.equal(actionScreens.length, 1);
  assert.equal(actionScreens[0].title, 'Quick Test');
  assert.equal(actionScreens[0].message, 'Do something fun');
  assert.equal(actionScreens[0].options.variant, 'normal');
  assert.equal(calls.flipCardAnimation.length, 1);
  assert.equal(calls.flipCardAnimation[0].text, 'Do something fun');
  assert.ok(logs.some((line) => line.includes('Quick Test - Do something fun')));
});

test('table cards show instructions without a choice menu or countdown', () => {
  const decks = [...gameData.socialCards, gameData.crowdChallenge, gameData.special];
  const names = [
    'Mind Meld', 'Left or Right', 'Bartender', 'Speed Portrait', 'Mystery Price', 'Truth or Penalty',
    'The Bill', 'Trickle Down', 'Hitman', 'Mutual Friend', 'Final Girl', 'Birth Order',
    'Witching Hour', 'Weekly Lowlights', 'Dare Back', "Who's Who"
  ];
  for (const name of names) {
    const parentCard = decks.find((card) => card.subcategories.some((entry) => entry?.name === name));
    const event = parentCard.subcategories.find((entry) => entry?.name === name);
    const { state, logs, actionScreens, flow } = createHarness(event);
    state.players.push({ name: 'B', inventory: [] }, { name: 'C', inventory: [] });

    assert.equal(flow.handleObjectCardDraw({}, parentCard), true, name);
    assert.equal(actionScreens.length, 1, name);
    assert.equal(actionScreens[0].title, name);
    assert.equal(actionScreens[0].message, getCardInstruction(event), name);
    assert.equal(actionScreens[0].options.variant, 'normal', name);
    assert.equal(actionScreens[0].options.actions, undefined, name);
    assert.equal(actionScreens[0].options.countdownSeconds, 0, name);
    const toolHints = logs.filter((line) => line.includes('Open Tools'));
    assert.deepEqual(toolHints, [], name);
  }
});

test('Two-Horse Race keeps its Card History leaderboard without a Stats shortcut hint', () => {
  const parentCard = gameData.socialCards.find((card) => card.subcategories.some(({ name }) => name === 'Two-Horse Race'));
  const event = parentCard.subcategories.find(({ name }) => name === 'Two-Horse Race');
  const { state, logs, logEntries, actionScreens, flow } = createHarness(event);
  state.players.push({ name: 'B', inventory: [] });

  assert.equal(flow.handleObjectCardDraw({}, parentCard), true);
  assert.equal(actionScreens[0].message, getCardInstruction(event));
  assert.equal(logEntries[0].options.leaderboardTopic, 'drinks_taken_top_two');
  assert.ok(!logs.some((line) => /Open Tools.*Stats/.test(line)));
});

for (const [cardName, tool] of [['Safe or Spicy', 'coin-flip'], ['Four or Fate', 'dice']]) {
  test(`${cardName} shows its instructions and tool button and flashes Tools when closed`, () => {
    const parentCard = gameData.special;
    const event = parentCard.subcategories.find(({ name }) => name === cardName);
    const { state, logs, actionScreens, calls, flow } = createHarness(event);
    state.rng = { nextFloat: () => assert.fail('Unexpected automatic roll') };

    assert.equal(flow.handleObjectCardDraw({}, parentCard), true);
    assert.equal(actionScreens.length, 1);
    const [screen] = actionScreens;
    assert.equal(screen.title, cardName);
    assert.equal(screen.message, getCardInstruction(event));
    assert.equal(screen.options.actions, undefined);
    assert.equal(screen.options.card.tool, tool);
    assert.deepEqual(logs.filter((line) => line.includes('Open Tools')), []);
    assert.equal(calls.flashToolsButton, 0);
    screen.options.onClose();
    assert.equal(calls.flashToolsButton, 1);
  });
}

test('a targeted effect shows who it links once the target is picked', () => {
  const parentCard = gameData.special;
  const event = parentCard.subcategories.find(({ name }) => name === 'Drink Buddy');
  let finishPick = null;
  let turnsEnded = 0;
  const { state, actionScreens, flow } = createHarness(event, {
    beginTargetedEffectSelection: (innerState, def, sourceIndex, log, onDone) => {
      finishPick = () => {
        const effect = createEffect(def.type, def.turns, { sourceIndex, targetIndex: 1 });
        addEffect(innerState, effect);
        onDone(1, effect);
      };
    },
    nextPlayer: () => { turnsEnded += 1; }
  });
  state.players.push({ name: 'B', inventory: [] });

  assert.equal(flow.handleObjectCardDraw({}, parentCard), false);
  assert.deepEqual(actionScreens, []);
  finishPick();

  assert.equal(turnsEnded, 1);
  assert.equal(actionScreens.length, 1);
  const [screen] = actionScreens;
  assert.equal(screen.title, 'Drink Buddy');
  assert.equal(screen.options.category, 'Special');
  assert.deepEqual(screen.options.card, { setup: 'B drinks whenever A drinks.', duration: event.effect.turns });
});

test('a legacy card that only mentions a tool still gets a Tools hint', () => {
  const event = { name: 'Old Coin Card', instruction: 'Flip a coin. Heads: give 2. Tails: drink 2.' };
  const { logs, actionScreens, calls, flow } = createHarness(event);

  assert.equal(flow.handleObjectCardDraw({}, { name: 'Special', subcategories: [event] }), true);
  assert.ok(logs.includes('Open Tools → Coin Flip.'));
  actionScreens[0].options.onClose();
  assert.equal(calls.flashToolsButton, 1);
});

test('wheel cards open the Spin Wheel from their popup button', () => {
  const wheelCards = [
    [gameData.crowdChallenge, 'Wheel Party'],
    [gameData.special, 'Second Opinion'],
    [gameData.special, 'Wheel Veto']
  ];
  for (const [parentCard, cardName] of wheelCards) {
    const event = parentCard.subcategories.find(({ name }) => name === cardName);
    const { state, logs, actionScreens, flow } = createHarness(event);
    state.players.push({ name: 'B', inventory: [] });

    assert.equal(flow.handleObjectCardDraw({}, parentCard), true);
    assert.equal(actionScreens[0].message, getCardInstruction(event));
    assert.equal(actionScreens[0].options.card.tool, 'spin-wheel');
    assert.ok(!logs.some((line) => /Open Tools/.test(line)));
  }
});

test('Formal Dinner activates a table-wide effect for four full turns', () => {
  const parentCard = gameData.special;
  const event = parentCard.subcategories.find(({ name }) => name === 'Formal Dinner');
  const { state, logs, flow } = createHarness(event);

  assert.equal(flow.handleObjectCardDraw({}, parentCard), true);
  const [effect] = state.effects;
  assert.equal(effect.sourceIndex, null);
  tickEffects(state);
  assert.equal(effect.remainingTurns, 4);
  for (let turn = 0; turn < 3; turn++) tickEffects(state);
  assert.equal(effect.remainingTurns, 1);
  tickEffects(state, (line) => logs.push(line));
  assert.deepEqual(state.effects, []);
  assert.ok(logs.includes('Effect ended: Formal Dinner'));
});

test('The Bank stays active until its owner actually starts their next turn', () => {
  const parentCard = gameData.special;
  const event = parentCard.subcategories.find(({ name }) => name === 'The Bank');
  const { state, logs, actionScreens, flow } = createHarness(event);
  const log = (line) => logs.push(line);
  state.players.push({ name: 'B', inventory: [] });
  state.players[0].skipNextTurn = true;

  assert.equal(flow.handleObjectCardDraw({}, parentCard), true);
  assert.deepEqual(actionScreens, []);
  assert.deepEqual(logs, []);
  const [effect] = state.effects;
  assert.equal(effect.sourceIndex, 0);
  assert.equal(effect.remainingTurns, undefined);
  assert.equal(effect.untilNextTurn, true);

  for (let turn = 0; turn < 2; turn++) {
    tickEffects(state, log);
    advanceTurnOrder(state, log);
    expireEffectsAtTurnStart(state, log);
    assert.equal(state.currentPlayerIndex, 1);
    assert.deepEqual(state.effects, [effect]);
  }

  advanceTurnOrder(state, log);
  expireEffectsAtTurnStart(state, log);
  assert.equal(state.currentPlayerIndex, 0);
  assert.deepEqual(state.effects, []);
  assert.match(logs.at(-1), /The Bank: collected 0\. A, pick heads or tails/);
});

test('object card flow prefers explicit leaderboard topic metadata', () => {
  const event = { name: 'Most Drinks Guess', instruction: 'Check Stats.', leaderboardTopic: 'drinks_taken_max' };
  const { logEntries, flow } = createHarness(event);

  const parentCard = { name: 'Crowd Challenge', subcategories: [event] };
  const cardEl = {};
  flow.handleObjectCardDraw(cardEl, parentCard);

  const entry = logEntries.find((item) => item.message.includes('Most Drinks Guess'));
  assert.equal(entry?.options?.leaderboardTopic, 'drinks_taken_max');
});

test('object card flow logs drawer index for player-specific stats cards', () => {
  const cases = [
    {
      name: 'Give Count Guess',
      instruction: 'Guess how many drinks you have given so far.',
      topic: 'player_drinks_given'
    },
    {
      name: 'Untouched Tank',
      instruction: 'Check the Stats page. If your Drinks taken is 0, drink 9.',
      topic: 'player_drinks_taken'
    },
    {
      name: 'Clean Sheet Punishment',
      instruction: 'If your Penalties are 0, draw a Penalty Card.',
      topic: 'player_penalties'
    }
  ];

  cases.forEach((event) => {
    const { state, logEntries, flow } = createHarness(event);
    state.players = [{ name: 'A', inventory: [] }, { name: 'B', inventory: [] }];
    state.currentPlayerIndex = 1;

    const parentCard = { name: 'Challenge', subcategories: [event] };
    const cardEl = {};
    flow.handleObjectCardDraw(cardEl, parentCard);

    const entry = logEntries.find((item) => item.message.includes(event.name));
    assert.equal(entry?.options?.leaderboardTopic, event.topic);
    assert.equal(entry?.options?.leaderboardPlayerIndex, 1);
  });
});

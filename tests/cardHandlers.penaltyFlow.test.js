import test from 'node:test';
import assert from 'node:assert/strict';

import { createPenaltyFlow } from '../js/game/controller/cardHandlers/penaltyFlow.js';
import { gameData } from '../js/gameData.js';

function createHarness(stateOverrides = {}, dependencyOverrides = {}) {
  const state = {
    penaltyShown: false,
    penaltyConfirmArmed: false,
    penaltySource: null,
    penaltyHintShown: false,
    uiLocked: false,
    currentPlayerIndex: 0,
    players: [{ name: 'A' }],
    ...stateOverrides
  };

  const logs = [];
  const counts = {
    lockUI: 0,
    unlockUI: 0,
    unlockAfter: 0,
    nextPlayer: 0,
    renderEffectsPanel: 0,
    hidePenaltyCard: 0
  };
  const calls = {
    rollPenaltyCard: []
  };

  const flow = createPenaltyFlow({
    state,
    timing: {
      PENALTY_UNLOCK_MS: 0,
      REDRAW_REFRESH_MS: 0
    },
    log: (line) => logs.push(String(line)),
    currentPlayer: () => state.players[state.currentPlayerIndex],
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    nextPlayer: () => {
      counts.nextPlayer += 1;
    },
    lockUI: () => {
      counts.lockUI += 1;
      state.uiLocked = true;
    },
    unlockUI: () => {
      counts.unlockUI += 1;
      state.uiLocked = false;
    },
    unlockAfter: () => {
      counts.unlockAfter += 1;
      state.uiLocked = false;
    },
    renderEffectsPanel: () => {
      counts.renderEffectsPanel += 1;
    },
    renderItems: () => {},
    resetCards: dependencyOverrides.resetCards ?? (() => {}),
    openActionScreen: dependencyOverrides.openActionScreen ?? (() => {}),
    applyDrinkEvent: () => {},
    rollPenaltyCard: dependencyOverrides.rollPenaltyCard ?? ((...args) => {
      calls.rollPenaltyCard.push(args);
    }),
    hidePenaltyCard: () => {
      counts.hidePenaltyCard += 1;
    },
    syncBackgroundScene: () => {}
  });

  return { state, logs, counts, calls, flow };
}

test('penalty flow confirms redraw penalties without ending turn', () => {
  const { counts, flow } = createHarness({
    penaltyShown: true,
    penaltyConfirmArmed: true,
    penaltySource: 'redraw'
  });

  flow.onPenaltyDeckClick();

  assert.equal(counts.lockUI, 1);
  assert.equal(counts.hidePenaltyCard, 1);
  assert.equal(counts.nextPlayer, 0);
  assert.equal(counts.unlockUI, 1);
  assert.equal(counts.renderEffectsPanel, 1);
  assert.equal(counts.unlockAfter, 0);
});

test('structured penalties are revealed and confirmed on the deck without a popup', () => {
  const screens = [];
  const penalty = gameData.penaltyDeck[0];
  const { state, counts, flow } = createHarness({}, {
    rollPenaltyCard: (innerState) => {
      innerState.penaltyShown = true;
      innerState.penaltyConfirmArmed = true;
      innerState.penaltySource = 'deck';
      innerState.penaltyRollPlayerIndex = 0;
      innerState.penaltyCard = penalty;
    },
    openActionScreen: (title, message, options) => screens.push({ title, options })
  });

  flow.onPenaltyDeckClick();
  assert.equal(counts.nextPlayer, 0);
  assert.equal(state.penaltyCard, penalty);
  assert.deepEqual(screens, []);

  flow.onPenaltyDeckClick();
  assert.equal(counts.hidePenaltyCard, 1);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(state.penaltyCard, penalty);
});

test('Redraw keeps its penalty on the deck after dealing a new hand', async () => {
  const resets = [];
  const { state, counts, flow } = createHarness({}, {
    rollPenaltyCard: (innerState, log, source) => {
      innerState.penaltyShown = true;
      innerState.penaltyConfirmArmed = true;
      innerState.penaltySource = source;
    },
    resetCards: options => resets.push(options),
    openActionScreen: () => assert.fail('Redraw should not open a popup')
  });

  flow.onRedrawClick();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(state.penaltySource, 'redraw_hold');
  assert.deepEqual(resets, [{ keepPenaltyOpen: true }]);

  flow.onPenaltyDeckClick();
  assert.equal(counts.hidePenaltyCard, 1);
  assert.equal(counts.nextPlayer, 0);
});

test('group penalty rolls the next queued player and waits for confirmation', () => {
  const rollCalls = [];
  const { state, counts, flow } = createHarness({
    rng: { nextFloat: () => 0.5 }, // Never a Savior roll.
    penaltyShown: false,
    penaltyConfirmArmed: false,
    penaltySource: 'group_pending',
    penaltyGroup: { active: true, queue: [0, 1], cursor: 0, originPlayerIndex: 0 },
    players: [{ name: 'A' }, { name: 'B' }],
    currentPlayerIndex: 0
  }, {
    rollPenaltyCard: (innerState, log, source, applyDrinkEvent, options = {}) => {
      rollCalls.push({ source, options });
      innerState.penaltyShown = true;
      innerState.penaltyConfirmArmed = true;
      innerState.penaltySource = 'group';
    }
  });

  flow.onPenaltyDeckClick();

  assert.equal(counts.lockUI, 1);
  assert.equal(rollCalls.length, 1);
  assert.equal(rollCalls[0].source, 'group');
  assert.equal(rollCalls[0].options.targetPlayerIndex, 0);
  assert.equal(counts.unlockAfter, 1);
  assert.equal(counts.nextPlayer, 0);
});

test('shared penalty roll reveals one card and targets all queued players', () => {
  const rollCalls = [];
  const { state, counts, flow } = createHarness({
    penaltyShown: false,
    penaltyConfirmArmed: false,
    penaltySource: 'card_pending',
    penaltyRollPlayerIndex: 0,
    penaltyGroup: { active: true, mode: 'shared', queue: [0, 1], cursor: 0, originPlayerIndex: 0 },
    players: [{ name: 'A' }, { name: 'B' }],
    currentPlayerIndex: 0
  }, {
    rollPenaltyCard: (innerState, log, source, applyDrinkEvent, options = {}) => {
      rollCalls.push({ source, options });
      innerState.penaltyShown = true;
      innerState.penaltyConfirmArmed = true;
      innerState.penaltySource = 'card';
    }
  });

  flow.onPenaltyDeckClick();

  assert.equal(counts.lockUI, 1);
  assert.equal(rollCalls.length, 1);
  assert.equal(rollCalls[0].source, 'card');
  assert.deepEqual(rollCalls[0].options.targetPlayerIndexes, [0, 1]);
  assert.equal(rollCalls[0].options.targetLabel, 'everyone');
  assert.equal(state.penaltyGroup, null);
  assert.equal(counts.unlockAfter, 1);
  assert.equal(counts.nextPlayer, 0);
});

test('group penalty confirmation ends turn after last queued penalty', () => {
  const { counts, flow } = createHarness({
    penaltyShown: true,
    penaltyConfirmArmed: true,
    penaltySource: 'group',
    penaltyGroup: { active: true, queue: [0], cursor: 0, originPlayerIndex: 0 },
    players: [{ name: 'A' }, { name: 'B' }],
    currentPlayerIndex: 0
  });

  flow.onPenaltyDeckClick();

  assert.equal(counts.hidePenaltyCard, 1);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(counts.unlockUI, 1);
  assert.equal(counts.renderEffectsPanel, 1);
});

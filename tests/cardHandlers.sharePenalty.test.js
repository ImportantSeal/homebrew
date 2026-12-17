import test from 'node:test';
import assert from 'node:assert/strict';

import { createCardHandlers } from '../js/game/controller/cardHandlers.js';
import { createInitialState } from '../js/state.js';
import { runSpecialAction, runSpecialChoiceAction } from '../js/game/controller/specialActions.js';
import { applyDrinkEvent } from '../js/logic/effects.js';

function createClassList() {
  const classes = new Set();
  return {
    add: (...tokens) => tokens.forEach((token) => classes.add(token)),
    remove: (...tokens) => tokens.forEach((token) => classes.delete(token)),
    contains: (token) => classes.has(token)
  };
}

function withMockDom(fn) {
  const previousDocument = globalThis.document;
  const previousCustomEvent = globalThis.CustomEvent;

  globalThis.document = {
    body: {
      dataset: {},
      classList: createClassList(),
      offsetWidth: 0
    },
    getElementById: () => null,
    dispatchEvent: () => {}
  };

  if (typeof globalThis.CustomEvent === 'undefined') {
    globalThis.CustomEvent = class CustomEvent {
      constructor(type, detail) {
        this.type = type;
        this.detail = detail;
      }
    };
  }

  try {
    return fn();
  } finally {
    if (previousDocument === undefined) {
      delete globalThis.document;
    } else {
      globalThis.document = previousDocument;
    }

    if (previousCustomEvent === undefined) {
      delete globalThis.CustomEvent;
    } else {
      globalThis.CustomEvent = previousCustomEvent;
    }
  }
}

function createHarness(stateOverrides = {}) {
  const state = createInitialState();
  state.players = [
    { name: 'A', inventory: [] },
    { name: 'B', inventory: [] },
    { name: 'C', inventory: [] }
  ];
  state.currentPlayerIndex = 0;
  state.penaltyDeck = [
    { type: 'penalty', name: 'Drink 3', drink: { amount: 3 } }
  ];
  state.stats = { players: [], updatedAt: 0 };

  Object.assign(state, stateOverrides);

  const logs = [];
  const actionScreens = [];
  const counts = {
    lockUI: 0,
    unlockUI: 0,
    unlockAfter: 0,
    nextPlayer: 0,
    renderEffectsPanel: 0,
    renderItems: 0,
    renderTurnOrder: 0,
    resetCards: 0
  };

  const handlers = createCardHandlers({
    state,
    timing: {
      MYSTERY_REVEAL_UNLOCK_MS: 0,
      DITTO_DOUBLECLICK_GUARD_MS: 0,
      PENALTY_UNLOCK_MS: 0,
      REDRAW_REFRESH_MS: 0
    },
    createBag: () => ({ next: () => null }),
    log: (line) => logs.push(String(line)),
    currentPlayer: () => state.players[state.currentPlayerIndex],
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    nextPlayer: () => {
      counts.nextPlayer += 1;
      if (state.players.length > 0) {
        state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
      }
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
    renderItems: () => {
      counts.renderItems += 1;
    },
    renderTurnOrder: () => {
      counts.renderTurnOrder += 1;
    },
    resetCards: () => {
      counts.resetCards += 1;
    },
    openActionScreen: (title, message, options = {}) => {
      actionScreens.push({ title, message, options });
    }
  });

  return { state, handlers, logs, actionScreens, counts };
}

function pickSharePartner(state, logs, targetId) {
  const context = {
    state,
    currentPlayer: state.players[state.currentPlayerIndex],
    currentPlayerIndex: state.currentPlayerIndex,
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    log: (line) => logs.push(String(line)),
    applyDrinkEvent
  };
  const action = runSpecialAction('SHARE_PENALTY_LOCKED', context);
  return runSpecialChoiceAction(action.choice, targetId, context);
}

test('Share Penalty reveals one Penalty card after the partner is picked and applies it to both', () => {
  withMockDom(() => {
    const { state, handlers, logs, counts } = createHarness();

    assert.deepEqual(pickSharePartner(state, logs, 'target_2'), { endTurn: false });
    assert.equal(state.penaltyShown, false);

    handlers.onPenaltyDeckClick();

    assert.equal(state.penaltyShown, true);
    assert.equal(state.penaltyGroup, null);
    assert.equal(state.stats.players[0].drinksTaken, 3);
    assert.equal(state.stats.players[1]?.drinksTaken || 0, 0);
    assert.equal(state.stats.players[2].drinksTaken, 3);
    assert.equal(counts.nextPlayer, 0);
    assert.ok(logs.some((line) => line.includes('rolled penalty card for A and C: Drink 3')));
    assert.ok(logs.some((line) => line.includes('Shared penalty applied to 2 players.')));
  });
});

test('Share Penalty lets a Shield protect only the player who holds it', () => {
  withMockDom(() => {
    const { state, handlers, logs } = createHarness();
    state.players[1].shield = true;

    pickSharePartner(state, logs, 'target_1');
    handlers.onPenaltyDeckClick();

    assert.equal(state.players[1].shield, undefined);
    assert.equal(state.stats.players[0].drinksTaken, 3);
    assert.equal(state.stats.players[1]?.drinksTaken || 0, 0);
    assert.ok(logs.some((line) => line.includes("B's Shield protected against the penalty!")));
    assert.ok(logs.some((line) => line.includes('Shared penalty applied to 1 player.')));
  });
});

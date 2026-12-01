import test from 'node:test';
import assert from 'node:assert/strict';

import { createChoiceFlow } from '../js/game/controller/cardHandlers/choiceFlow.js';
import { importFresh, installDom } from './domHarness.js';

function createHarness() {
  const state = {
    choiceSelection: { active: false, pending: null },
    currentPlayerIndex: 0,
    players: [{ name: 'A' }]
  };

  const logs = [];
  const actionScreens = [];
  const counts = {
    nextPlayer: 0,
    unlockUI: 0,
    renderEffectsPanel: 0,
    resetCards: 0,
    syncBackgroundScene: 0
  };

  const flow = createChoiceFlow({
    state,
    currentPlayer: () => state.players[state.currentPlayerIndex],
    playerName: (index) => state.players[index]?.name || `Player ${index + 1}`,
    log: (line) => logs.push(String(line)),
    applyDrinkEvent: () => {},
    rollPenaltyCard: () => {},
    openActionScreen: (title, message, options = {}) => {
      actionScreens.push({ title, message, options });
    },
    resetCards: () => {
      counts.resetCards += 1;
    },
    nextPlayer: () => {
      counts.nextPlayer += 1;
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    },
    unlockUI: () => {
      counts.unlockUI += 1;
    },
    renderEffectsPanel: () => {
      counts.renderEffectsPanel += 1;
    },
    syncBackgroundScene: () => {
      counts.syncBackgroundScene += 1;
    }
  });

  return { state, logs, actionScreens, counts, flow };
}

test('choice flow runs selection and advances turn', () => {
  const { state, actionScreens, counts, flow } = createHarness();

  const choice = {
    type: 'choice',
    title: 'Pick One',
    message: 'Choose',
    variant: 'choice',
    options: [
      {
        id: 'opt_a',
        label: 'Do it',
        variant: 'primary',
        run: () => ({ endTurn: true })
      }
    ]
  };

  const started = flow.startChoiceSelection(choice);
  assert.equal(started, true);
  assert.equal(state.choiceSelection.active, true);
  assert.equal(actionScreens.length, 1);

  const success = actionScreens[0].options.onAction({ id: 'opt_a' });
  assert.equal(success, true);
  assert.equal(state.choiceSelection.active, false);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(counts.unlockUI, 1);
  assert.equal(counts.renderEffectsPanel, 1);
  assert.equal(counts.syncBackgroundScene, 1);
});

test('choice flow keeps a result message open after advancing the turn', () => {
  const { actionScreens, counts, flow } = createHarness();
  flow.startChoiceSelection({
    type: 'choice',
    title: 'Four or Fate',
    options: [{ id: 'roll', label: 'Roll d8', run: () => ({ message: 'You rolled 8.' }) }]
  });

  assert.equal(actionScreens[0].options.onAction({ id: 'roll' }), false);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(actionScreens[1].title, 'Four or Fate');
  assert.equal(actionScreens[1].message, 'You rolled 8.');
});

test('card action countdown reveals the portrait options after 30 seconds', async (t) => {
  const dom = installDom();
  try {
    const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 0 });

    const modal = dom.document.createElement('div');
    modal.id = 'card-action-modal';
    const panel = dom.document.createElement('div');
    panel.className = 'modal__panel';
    const message = dom.document.createElement('div');
    message.id = 'card-action-message';
    const actions = dom.document.createElement('div');
    actions.id = 'card-action-actions';
    panel.append(message, actions);
    modal.appendChild(panel);
    dom.document.body.appendChild(modal);
    dom.document.activeElement = null;

    showCardActionModal({
      title: 'Speed Portrait',
      message: 'Choose whether to keep the portrait.',
      countdownSeconds: 30,
      actions: [{ id: 'keep', label: 'Keep it' }]
    });

    assert.match(message.textContent, /30s remaining/);
    assert.equal(actions.hidden, true);
    t.mock.timers.tick(29_000);
    assert.match(message.textContent, /1s remaining/);
    assert.equal(actions.hidden, true);
    t.mock.timers.tick(1_000);
    assert.match(message.textContent, /Time's up/);
    assert.equal(actions.hidden, false);
    closeCardActionModal();
  } finally {
    dom.cleanup();
  }
});

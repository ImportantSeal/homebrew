import test from 'node:test';
import assert from 'node:assert/strict';

import { createChoiceFlow } from '../js/game/controller/cardHandlers/choiceFlow.js';
import { runSpecialAction } from '../js/game/controller/specialActions.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { importFresh, installDom } from './domHarness.js';

function createHarness({
  showAction = () => {},
  advanceTurn = (state) => {
    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
  }
} = {}) {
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
      showAction({ title, message, ...options });
    },
    resetCards: () => {
      counts.resetCards += 1;
    },
    nextPlayer: () => {
      counts.nextPlayer += 1;
      advanceTurn(state, (line) => logs.push(String(line)));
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

function addCardActionModal(document) {
  const modal = document.createElement('div');
  modal.id = 'card-action-modal';
  const panel = document.createElement('div');
  panel.className = 'modal__panel';
  const title = document.createElement('h2');
  title.id = 'card-action-title';
  const message = document.createElement('div');
  message.id = 'card-action-message';
  const actions = document.createElement('div');
  actions.id = 'card-action-actions';
  panel.append(title, message, actions);
  modal.appendChild(panel);
  document.body.appendChild(modal);
  document.body.matches = () => false;
  return { modal, title, message, actions };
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

    const { message, actions } = addCardActionModal(dom.document);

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

test('Bombur waits for Drawing Straws to give the selected player an extra turn', async (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
  const { modal, title, actions } = addCardActionModal(dom.document);
  const { state, counts, flow } = createHarness({
    showAction: showCardActionModal,
    advanceTurn: advanceTurnOrder
  });
  state.players.push({ name: 'B' }, { name: 'C' });
  const { choice } = runSpecialAction('DRAWING_STRAWS', { state });
  assert.equal(flow.startChoiceSelection(choice), true);

  showCardActionModal({
    title: 'Corner Hit',
    message: 'Everyone takes 1 shot.',
    variant: 'penalty',
    deferIfOpen: true
  });

  assert.equal(title.textContent, 'Drawing Straws');
  assert.equal(state.choiceSelection.active, true);
  const playerButton = actions.querySelectorAll('button')[2];
  assert.equal(playerButton.textContent, 'C');
  dom.click(playerButton);
  await dom.flush();

  assert.equal(state.choiceSelection.active, false);
  assert.equal(state.currentPlayerIndex, 2);
  assert.equal(state.resumeTurnIndex, 1);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(title.textContent, 'Corner Hit');
  assert.equal(modal.classList.contains('is-open'), true);

  closeCardActionModal();
  assert.equal(modal.classList.contains('is-open'), false);
});

test('a deferred Bombur dialog waits for a follow-up choice and its result', async (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
  const { title, actions } = addCardActionModal(dom.document);

  showCardActionModal({
    title: 'Choose an action',
    dismissible: false,
    actions: [{ id: 'target', label: 'Pick a target' }],
    onAction: () => {
      showCardActionModal({
        title: 'Pick a target',
        dismissible: false,
        actions: [{ id: 'target_b', label: 'B' }],
        onAction: () => {
          showCardActionModal({ title: 'Result' });
          return false;
        }
      });
      return false;
    }
  });
  showCardActionModal({ title: 'Corner Hit', deferIfOpen: true });

  dom.click(actions.querySelector('button'));
  await dom.flush();
  assert.equal(title.textContent, 'Pick a target');
  dom.click(actions.querySelector('button'));
  await dom.flush();
  assert.equal(title.textContent, 'Result');

  closeCardActionModal();
  assert.equal(title.textContent, 'Corner Hit');
  closeCardActionModal();
});

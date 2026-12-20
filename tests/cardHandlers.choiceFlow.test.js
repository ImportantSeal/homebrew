import test from 'node:test';
import assert from 'node:assert/strict';

import { createChoiceFlow } from '../js/game/controller/cardHandlers/choiceFlow.js';
import { runSpecialAction } from '../js/game/controller/specialActions.js';
import { advanceTurnOrder } from '../js/logic/turnOrder.js';
import { createInitialState } from '../js/state.js';
import { createSeededRng } from '../js/utils/rng.js';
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
  const badges = document.createElement('div');
  badges.id = 'card-action-badges';
  const message = document.createElement('div');
  message.id = 'card-action-message';
  const tool = document.createElement('button');
  tool.id = 'card-action-tool';
  const actions = document.createElement('div');
  actions.id = 'card-action-actions';
  panel.append(badges, title, message, tool, actions);
  modal.appendChild(panel);
  document.body.appendChild(modal);
  document.body.matches = () => false;
  return { modal, title, badges, message, tool, actions };
}

test('structured card dialog renders rules, launches its tool, and clears fields for a legacy card', async () => {
  const dom = installDom();
  try {
    const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
    const { modal, badges, message, tool } = addCardActionModal(dom.document);
    const toggle = dom.document.createElement('button');
    toggle.id = 'dice-toggle';
    const label = dom.document.createElement('span');
    label.className = 'settings-tool-button__label';
    label.textContent = 'Dice';
    toggle.appendChild(label);
    dom.document.body.appendChild(toggle);
    let opens = 0;
    toggle.addEventListener('click', () => {
      assert.equal(modal.classList.contains('is-open'), false);
      opens += 1;
    });

    showCardActionModal({
      category: 'Crowd',
      card: {
        duration: 2,
        setup: ['Make a pot.', 'Roll a die.'],
        outcomes: [{ condition: 'Lowest roll', who: 'Loser', kind: 'drink', amount: 'the pot' }],
        note: 'Reroll ties.',
        tool: 'dice'
      }
    });

    assert.deepEqual(Array.from(badges.children, badge => badge.textContent), ['Crowd', '2 Turns']);
    assert.equal(message.querySelectorAll('li').length, 2);
    const chip = message.querySelector('dd');
    assert.equal(chip.textContent, 'Loser · Drink the pot');
    assert.equal(chip.dataset.kind, 'drink');
    const note = message.querySelector('.card-action__note');
    assert.equal(note.textContent, 'Reroll ties.');
    assert.equal(message.querySelector('dl').contains(note), false);
    assert.equal(tool.hidden, false);
    assert.equal(tool.textContent, 'Open Dice');
    tool.click();
    assert.equal(opens, 1);

    for (const toolId of ['timer', 'stats']) {
      toggle.id = `${toolId}-toggle`;
      showCardActionModal({ card: { setup: 'Check the card rules.', tool: toolId } });
      assert.equal(tool.hidden, true, toolId);
      closeCardActionModal();
    }

    showCardActionModal({ message: 'A legacy instruction.' });
    assert.equal(badges.childElementCount, 0);
    assert.equal(message.textContent, 'A legacy instruction.');
    assert.equal(message.querySelector('dd'), null);
    assert.equal(tool.hidden, true);
    closeCardActionModal();
  } finally {
    dom.cleanup();
  }
});

test('card dialog hides outcome rows that repeat a choice button', async () => {
  const dom = installDom();
  try {
    const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
    const { message, actions } = addCardActionModal(dom.document);
    const card = {
      setup: 'Choose Drink 4 or roll a d6.',
      outcomes: [
        { condition: 'Choose Drink 4', who: 'You', kind: 'drink', amount: 4, choice: true },
        { condition: 'The card rolls 1–3', who: 'You', kind: 'drink', amount: 8 }
      ]
    };
    const rows = () => [...message.querySelectorAll('dt')].map(row => row.textContent);

    showCardActionModal({
      card,
      dismissible: false,
      actions: [{ id: 'drink', label: 'Drink 4' }, { id: 'roll', label: 'Roll d6' }],
      onAction: () => true
    });
    assert.equal(actions.querySelectorAll('button').length, 2);
    assert.deepEqual(rows(), ['The card rolls 1–3']);
    closeCardActionModal();

    showCardActionModal({ card });
    assert.deepEqual(rows(), ['Choose Drink 4', 'The card rolls 1–3']);
    closeCardActionModal();
  } finally {
    dom.cleanup();
  }
});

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
  const card = { setup: 'Roll a d8.' };
  flow.startChoiceSelection({
    type: 'choice',
    title: 'Four or Fate',
    options: [{ id: 'roll', label: 'Roll d8', run: () => ({ message: 'You rolled 8.' }) }]
  }, undefined, undefined, { category: 'Crowd', card });

  assert.equal(actionScreens[0].options.card, card);
  assert.equal(actionScreens[0].options.onAction({ id: 'roll' }), false);
  assert.equal(counts.nextPlayer, 1);
  assert.equal(actionScreens[1].title, 'Four or Fate');
  assert.equal(actionScreens[1].message, 'You rolled 8.');
  assert.equal(actionScreens[1].options.category, 'Crowd');
  assert.equal(actionScreens[1].options.card, undefined);
});

test('Card Swap previews only visible cards and lets the player choose either hand', async (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
  const { actions, message } = addCardActionModal(dom.document);
  const { state, counts, flow } = createHarness({ showAction: showCardActionModal });
  Object.assign(state, createInitialState(), {
    players: [{ name: 'A' }, { name: 'B' }],
    rng: createSeededRng(42)
  });
  const { choice } = runSpecialAction('CARD_SWAP', {
    state,
    currentPlayer: state.players[0],
    currentPlayerIndex: 0
  });
  assert.equal(flow.startChoiceSelection(choice), true);

  dom.click(actions.querySelector('button'));
  await dom.flush();
  assert.equal(counts.nextPlayer, 0);
  assert.match(message.textContent, /B gets the other hand/);

  const options = state.choiceSelection.pending.options;
  const buttons = actions.querySelectorAll('button');
  assert.equal(buttons.length, 2);
  buttons.forEach((button, index) => {
    const { hand } = options[index];
    const previews = button.querySelectorAll('.card-action__hand-card');
    assert.equal(previews.length, 3);
    previews.forEach((preview, position) => {
      if (hand.hiddenIndexes.includes(position)) {
        assert.equal(preview.textContent, 'Mystery');
        assert.equal(preview.dataset.kind, 'mystery');
      } else {
        assert.equal(preview.textContent, hand.cards[position].name ?? hand.cards[position]);
      }
    });
  });

  dom.click(buttons[0]);
  await dom.flush();
  assert.equal(counts.nextPlayer, 1);
  assert.equal(state.players[0].swappedHand.hand, options[0].hand);
  assert.equal(state.players[1].swappedHand.hand, options[1].hand);
  const rows = [...message.querySelectorAll('.card-action__outcome')].map(row => row.textContent);
  assert.deepEqual(rows, ['A · Gets Hand A', 'B · Gets Hand B']);
  closeCardActionModal();
});

test('card action countdown reveals the options after 30 seconds', async (t) => {
  const dom = installDom();
  try {
    const { showCardActionModal, closeCardActionModal } = await importFresh('../js/ui/cardActionModal.js', import.meta.url);
    t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 0 });

    const { message, actions } = addCardActionModal(dom.document);

    showCardActionModal({
      title: 'Timed Choice',
      message: 'Choose an option after the countdown.',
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

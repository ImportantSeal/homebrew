import {
  isChoiceSelectionActive,
  clearSharePenaltyState,
  isGroupPenaltyPending,
  guardPendingPlinko
} from './guards.js';
import { isRedrawLockedPenaltyOpen } from '../helpers.js';
import {
  PENALTY_SOURCES,
  isCardPenaltyPending,
  isEffectSelectionActive,
  isPenaltyConfirmRequired,
  isPenaltySource
} from '../../../logic/flowMachine.js';
import { getPenaltyDisplayValue } from '../../../logic/penaltySchema.js';
import { createSharePenaltyFlow } from './penaltyFlowShare.js';
import { createPenaltyGroupQueueFlow } from './penaltyFlowGroupQueue.js';

export function createPenaltyFlow({
  state,
  timing,
  log,
  currentPlayer,
  playerName,
  nextPlayer,
  lockUI,
  unlockUI,
  unlockAfter,
  renderEffectsPanel,
  renderItems,
  resetCards,
  openActionScreen,
  applyDrinkEvent,
  rollPenaltyCard,
  hidePenaltyCard,
  syncBackgroundScene,
  onPenaltyDeckAction = null,
  onSaviorTriggered = null
}) {
  const sharePenaltyFlow = createSharePenaltyFlow({
    state,
    log,
    playerName,
    nextPlayer,
    unlockUI,
    renderEffectsPanel,
    renderItems,
    openActionScreen,
    applyDrinkEvent,
    syncBackgroundScene
  });

  const penaltyGroupQueueFlow = createPenaltyGroupQueueFlow({
    state,
    log,
    playerName,
    syncBackgroundScene,
    rollPenaltyCard,
    applyDrinkEvent,
    openActionScreen,
    onSaviorTriggered
  });

  function blockIfSelectionInProgress() {
    if (guardPendingPlinko(state, log)) return true;

    if (isChoiceSelectionActive(state)) {
      log('Resolve the current card choice first.');
      return true;
    }

    if (isEffectSelectionActive(state)) {
      log('Pick a target player from the player menu first.');
      return true;
    }

    return false;
  }

  function getSharedPenaltyTargetIndexes() {
    const group = state.penaltyGroup;
    if (!group?.active || group.mode !== 'shared' || !Array.isArray(group.queue)) return null;

    const playerCount = Array.isArray(state.players) ? state.players.length : 0;
    const indexes = group.queue.filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < playerCount);
    return indexes.length > 0 ? indexes : null;
  }

  function clearSharedPenaltyTargets() {
    if (state.penaltyGroup?.mode === 'shared') {
      state.penaltyGroup = null;
    }
  }

  function showPenaltyCardDetails({ shared = false, onClose } = {}) {
    const penalty = state.penaltyCard;
    if (!penalty?.outcomes?.length) return false;

    const recipient = shared
      ? 'Each affected player'
      : playerName(state.penaltyRollPlayerIndex ?? state.currentPlayerIndex);
    openActionScreen(getPenaltyDisplayValue(penalty), '', {
      variant: 'penalty',
      deferIfOpen: true,
      card: {
        ...penalty,
        outcomes: penalty.outcomes.map(outcome => ({ ...outcome, who: recipient }))
      },
      onClose,
      ...(!onClose && state.penaltyConfirmArmed ? {
        actions: [{ id: 'confirm_penalty', label: 'Confirm Penalty' }],
        onAction: () => {
          if (state.uiLocked) return false;
          onPenaltyDeckClick();
        }
      } : {})
    });
    return true;
  }

  function redrawGame() {
    rollPenaltyCard(state, log, PENALTY_SOURCES.REDRAW_HOLD);

    if (isRedrawLockedPenaltyOpen(state)) {
      const onClose = () => {
        if (isRedrawLockedPenaltyOpen(state)) {
          hidePenaltyCard(state);
          renderEffectsPanel();
        }
      };
      if (!showPenaltyCardDetails({ onClose })) {
        const penaltyText = getPenaltyDisplayValue(state.penaltyCard);
        const message = penaltyText ? `Penalty: ${penaltyText}.` : 'Penalty rolled from Redraw.';
        openActionScreen('Redraw Penalty', message, {
          variant: 'penalty',
          fallbackMessage: '',
          onClose
        });
      }
    }

    const hand = state.currentCards;
    setTimeout(() => {
      if (state.currentCards !== hand) return;
      resetCards({ keepPenaltyOpen: isRedrawLockedPenaltyOpen(state) });
    }, timing.REDRAW_REFRESH_MS);
  }

  function onRedrawClick() {
    if (blockIfSelectionInProgress()) return;

    if (state.penaltyShown) {
      if (isRedrawLockedPenaltyOpen(state)) {
        log('Close the Redraw penalty window first.');
      } else {
        log('Resolve the current penalty first.');
      }
      return;
    }

    const cardPending = isCardPenaltyPending(state);
    if (cardPending || isGroupPenaltyPending(state)) {
      if (!state.penaltyHintShown) {
        log(cardPending
          ? 'Roll the Penalty Deck to continue.'
          : 'Group penalty is active. Roll the Penalty Deck to continue.');
        state.penaltyHintShown = true;
      }
      return;
    }

    onPenaltyDeckAction?.();
    redrawGame();
    const p = currentPlayer();
    log(`${p.name} used Redraw to reveal penalty card and refresh cards.`);
    renderEffectsPanel();
  }

  function onPenaltyDeckClick() {
    if (blockIfSelectionInProgress()) return;
    if (state.uiLocked) return;

    if (isRedrawLockedPenaltyOpen(state)) {
      if (!state.penaltyHintShown) {
        log('Close the Redraw penalty window first.');
        state.penaltyHintShown = true;
      }
      return;
    }

    if (!state.penaltyShown && isCardPenaltyPending(state)) {
      lockUI();
      const sharedTargetIndexes = getSharedPenaltyTargetIndexes();
      const penaltyOptions = sharedTargetIndexes
        ? { targetPlayerIndexes: sharedTargetIndexes, targetLabel: 'everyone' }
        : {};
      rollPenaltyCard(state, log, PENALTY_SOURCES.CARD, applyDrinkEvent, penaltyOptions);
      if (sharedTargetIndexes) {
        clearSharedPenaltyTargets();
      }

      if (!state.penaltyShown) {
        if (state.sharePenalty?.active) {
          clearSharePenaltyState(state);
          log('Share Penalty ended because no penalty card was revealed.');
        }
        nextPlayer();
        unlockUI();
        renderEffectsPanel();
        return;
      }

      showPenaltyCardDetails({ shared: Boolean(sharedTargetIndexes) });
      unlockAfter(timing.PENALTY_UNLOCK_MS);
      renderEffectsPanel();
      return;
    }

    if (!state.penaltyShown && isGroupPenaltyPending(state)) {
      lockUI();
      const groupStep = penaltyGroupQueueFlow.rollNextGroupPenaltyInQueue();
      if (groupStep.done) {
        nextPlayer();
        unlockUI();
        renderEffectsPanel();
        return;
      }

      if (groupStep.shown) {
        showPenaltyCardDetails();
        unlockAfter(timing.PENALTY_UNLOCK_MS);
      } else {
        unlockUI();
      }
      renderEffectsPanel();
      return;
    }

    if (state.penaltyShown && state.penaltyConfirmArmed) {
      lockUI();

      const sourceIsCard = isPenaltySource(state, PENALTY_SOURCES.CARD);
      const sourceIsGroup = isPenaltySource(state, PENALTY_SOURCES.GROUP);
      const sourceIsRedraw = isPenaltySource(state, PENALTY_SOURCES.REDRAW);
      const sharePenaltyActive = sourceIsCard && state.sharePenalty?.active;
      const sharePenaltyCard = sharePenaltyActive
        ? (state.sharePenalty?.penalty ?? state.penaltyCard)
        : null;
      hidePenaltyCard(state);

      if (sourceIsGroup) {
        const done = penaltyGroupQueueFlow.advanceGroupPenaltyQueue({ announceNext: false });
        if (done) {
          nextPlayer();
          unlockUI();
          renderEffectsPanel();
          return;
        }

        const groupStep = penaltyGroupQueueFlow.rollNextGroupPenaltyInQueue();
        if (groupStep.done) {
          nextPlayer();
          unlockUI();
          renderEffectsPanel();
          return;
        }

        if (groupStep.shown) {
          showPenaltyCardDetails();
          unlockAfter(timing.PENALTY_UNLOCK_MS);
        } else {
          unlockUI();
        }
        renderEffectsPanel();
        return;
      }

      if (sharePenaltyActive) {
        const selectionStarted = sharePenaltyFlow.startSharePenaltyTargetSelection(sharePenaltyCard);
        if (selectionStarted) {
          renderEffectsPanel();
          return;
        }
        clearSharePenaltyState(state);
      }

      if (!sourceIsRedraw) {
        nextPlayer();
      }

      unlockUI();
      renderEffectsPanel();
      return;
    }

    if (!state.penaltyShown) {
      onPenaltyDeckAction?.();
      lockUI();
      rollPenaltyCard(state, log, PENALTY_SOURCES.DECK, applyDrinkEvent);
      if (state.penaltyShown) showPenaltyCardDetails();

      unlockAfter(timing.PENALTY_UNLOCK_MS);
      renderEffectsPanel();
      return;
    }

    hidePenaltyCard(state);
    renderEffectsPanel();
  }

  function onPenaltyRefreshClick() {
    if (blockIfSelectionInProgress()) return;
    if (state.uiLocked || !state.penaltyShown) return;

    if (isRedrawLockedPenaltyOpen(state)) {
      if (!state.penaltyHintShown) {
        log('Close the Redraw penalty window first.');
        state.penaltyHintShown = true;
      }
      return;
    }

    if (isPenaltyConfirmRequired(state)) {
      if (!state.penaltyHintShown) {
        log('Penalty is waiting: click the Penalty Deck to confirm.');
        state.penaltyHintShown = true;
      }
      return;
    }

    hidePenaltyCard(state);
    renderEffectsPanel();
  }

  return {
    onRedrawClick,
    onPenaltyDeckClick,
    onPenaltyRefreshClick
  };
}

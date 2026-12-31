import { flipCardAnimation, flashElement } from '../../animations.js';

import { getCardDisplayValue, getCardOutcomeLabel } from '../../utils/cardDisplay.js';
import { systemRng } from '../../utils/rng.js';

import { rollPenaltyCard, hidePenaltyCard, showPenaltyPreview } from '../../logic/penalty.js';
import { activateDitto, runDittoEffect } from '../../logic/ditto.js';

import {
  addEffect,
  createEffect,
  beginTargetedEffectSelection,
  applyDrinkEvent,
  onDittoActivated
} from '../../logic/effects.js';

import { computeKind, getCardElements, setCardKind } from '../../ui/cards.js';
import { effectSelectionUi } from '../../ui/effectSelectionUi.js';
import { flashToolsButton } from '../../ui/uiFacade.js';

import {
  recordCardSelection,
  replaceCardSelectionKind
} from '../../stats.js';
import {
  setBaseBackgroundScene,
  syncBackgroundScene
} from '../../ui/backgroundScene.js';

import { createChoiceFlow } from './cardHandlers/choiceFlow.js';
import { createPenaltyFlow } from './cardHandlers/penaltyFlow.js';
import { createObjectCardFlow } from './cardHandlers/objectCardFlow.js';
import { createPlainCardFlow } from './cardHandlers/plainCardFlow.js';
import { guardPendingDitto, isChoiceSelectionActive, isGroupPenaltyPending } from './cardHandlers/guards.js';
import {
  isCardPenaltyPending,
  isEffectSelectionActive,
  isPenaltyConfirmRequired,
  isRedrawHoldPenaltyOpen
} from '../../logic/flowMachine.js';

function baseSceneForKind(kind) {
  return kind === 'ditto' ? 'ditto' : 'normal';
}

export function createCardHandlers({
  state,
  timing,
  createBag,
  log,
  currentPlayer,
  playerName,
  nextPlayer,
  lockUI,
  unlockUI,
  unlockAfter,
  renderEffectsPanel,
  renderItems,
  renderTurnOrder,
  resetCards,
  openActionScreen,
  onBossCard,
  onCardSelected = null,
  onPenaltyDeckAction = null,
  onDittoTriggered = null,
  onSaviorTriggered = null,
  rng = systemRng,
  effectUi = effectSelectionUi
}) {
  const { startChoiceSelection } = createChoiceFlow({
    state,
    currentPlayer,
    playerName,
    log,
    applyDrinkEvent,
    rollPenaltyCard,
    openActionScreen,
    resetCards,
    nextPlayer,
    unlockUI,
    renderEffectsPanel,
    syncBackgroundScene
  });

  const createBagWithRng = (items) => createBag(items, rng);
  const createEffectWithRng = (type, turns, opts = {}) => createEffect(type, turns, { ...opts, rng });
  const beginTargetedEffectSelectionWithRng = (stateArg, def, sourceIndex, logFn, onDone) =>
    beginTargetedEffectSelection(stateArg, def, sourceIndex, logFn, onDone, rng, effectUi);

  const { onRedrawClick, onPenaltyRefreshClick, onPenaltyDeckClick } = createPenaltyFlow({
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
    onPenaltyDeckAction,
    onSaviorTriggered
  });

  const { handleObjectCardDraw } = createObjectCardFlow({
    state,
    createBag: createBagWithRng,
    log,
    currentPlayer,
    playerName,
    nextPlayer,
    unlockUI,
    renderEffectsPanel,
    resetCards,
    openActionScreen,
    applyDrinkEvent,
    rollPenaltyCard,
    showPenaltyPreview,
    beginTargetedEffectSelection: beginTargetedEffectSelectionWithRng,
    addEffect,
    createEffect: createEffectWithRng,
    startChoiceSelection,
    syncBackgroundScene,
    flipCardAnimation,
    flashToolsButton
  });

  const { handlePlainCard } = createPlainCardFlow({
    state,
    rng,
    log,
    currentPlayer,
    nextPlayer,
    unlockUI,
    renderEffectsPanel,
    renderItems,
    renderTurnOrder,
    openActionScreen,
    applyDrinkEvent,
    activateDitto,
    onDittoActivated,
    onDittoTriggered,
    onSaviorTriggered,
    replaceCardSelectionKind,
    setBaseBackgroundScene,
    flashElement,
    syncBackgroundScene
  });

  function onCardClick(index, triggerEvent = null) {
    if (state.uiLocked) return;
    if (guardPendingDitto(state, log, index)) return;

    if (isChoiceSelectionActive(state)) {
      log("Resolve the current card choice first.");
      return;
    }

    // Block card clicks while an effect is waiting for target pick.
    if (isEffectSelectionActive(state)) {
      log("Pick the target player from the player menu first.");
      return;
    }

    const cardPenaltyPending = isCardPenaltyPending(state);
    if (cardPenaltyPending || isGroupPenaltyPending(state)) {
      if (!state.penaltyHintShown) {
        log(cardPenaltyPending
          ? "Roll the Penalty Deck to continue."
          : "Group penalty is active. Roll the Penalty Deck to continue.");
        state.penaltyHintShown = true;
      }
      return;
    }

    lockUI();

    // If penalty is open, handle it first.
    if (state.penaltyShown) {
      // If penalty came from selecting the penalty card, confirm via penalty deck click.
      if (isPenaltyConfirmRequired(state)) {
        if (!state.penaltyHintShown) {
          log("Penalty is waiting: click the Penalty Deck to confirm.");
          state.penaltyHintShown = true;
        }
        unlockUI();
        return;
      }

      if (isRedrawHoldPenaltyOpen(state)) {
        if (!state.penaltyHintShown) {
          log("Penalty is waiting: click the Penalty Deck to confirm.");
          state.penaltyHintShown = true;
        }
        unlockUI();
        return;
      }

      // Otherwise, clicking cards hides preview/deck penalty (no turn advance).
      hidePenaltyCard(state);
    }

    const cards = getCardElements();
    const cardEl = cards[index];

    // 1) Mystery reveal: first click only reveals.
    if (!state.revealed[index]) {
      if (typeof onCardSelected === 'function') {
        onCardSelected({ index, cardEl, phase: 'reveal', triggerEvent });
      }

      state.revealed[index] = true;

      setCardKind(state, cardEl, state.currentCards[index], false);
      flipCardAnimation(cardEl, getCardDisplayValue(state.currentCards[index]));

      unlockAfter(timing.MYSTERY_REVEAL_UNLOCK_MS);
      return;
    }

    const cardData = state.currentCards[index];
    const selectedKind = state.dittoActive[index]
      ? "ditto"
      : computeKind(state, cardData);
    const selectedScene = baseSceneForKind(selectedKind);
    setBaseBackgroundScene(state, selectedScene);
    const previousHistoryLogKind = state.historyLogKind ?? null;
    state.historyLogKind = selectedKind;

    try {
      // 2) Ditto confirm flow.
      if (state.dittoActive[index]) {
        const activationTime = parseInt(cardEl.dataset.dittoTime || "0", 10);
        if (Date.now() - activationTime < timing.DITTO_DOUBLECLICK_GUARD_MS) {
          unlockUI();
          return;
        }

        if (typeof onCardSelected === 'function') {
          onCardSelected({ index, cardEl, phase: 'ditto-confirm', triggerEvent });
        }

        const p = currentPlayer();
        log(`${p.name} confirmed Ditto card.`);

        // Notes from Ditto triggers (Ditto Bait / Ditto Magnet) shown with the result.
        const dittoNotes = Array.isArray(state.dittoPending?.[index]?.notes)
          ? state.dittoPending[index].notes
          : [];

        // Pass applyDrinkEvent so Ditto drink outcomes can trigger Drink Buddy too.
        const dittoInfo = runDittoEffect(
          state,
          index,
          log,
          () => renderTurnOrder(state),
          renderItems,
          applyDrinkEvent
        );
        if (dittoInfo?.message) {
          const dittoMessage = [dittoInfo.message, ...dittoNotes.map(getCardOutcomeLabel)].join(" ");
          const card = dittoInfo.card && {
            ...dittoInfo.card,
            outcomes: [...(dittoInfo.card.outcomes || []), ...dittoNotes]
          };
          openActionScreen(dittoInfo.title || "Ditto", dittoMessage, { variant: dittoInfo.variant || "ditto", card });
        }

        state.dittoActive[index] = false;
        state.dittoPending[index] = null;

        nextPlayer();
        unlockUI();
        renderEffectsPanel();
        return;
      }

      recordCardSelection(state, state.currentPlayerIndex, {
        kind: selectedKind,
        mystery: state.hiddenIndexes.includes(index)
      });

      if (state.boss?.fight) {
        onCardSelected?.({ index, cardEl, phase: 'boss', triggerEvent });
        onBossCard(cardData);
        return;
      }

      // 3) Object card (Special/Crowd/Social) draw.
      if (typeof cardData === "object" && cardData.subcategories) {
        if (typeof onCardSelected === 'function') {
          onCardSelected({ index, cardEl, phase: 'object-draw', triggerEvent });
        }

        const endsTurnNow = handleObjectCardDraw(cardEl, cardData);

        // If we started a target-pick effect, do not end turn yet.
        if (endsTurnNow) {
          nextPlayer();
        }

        if (!state.plinkoPending) {
          unlockUI();
        }
        renderEffectsPanel();
        return;
      }

      // 4) Plain cards / items / drink/give.
      if (typeof onCardSelected === 'function') {
        onCardSelected({ index, cardEl, phase: 'plain', triggerEvent });
      }

      handlePlainCard(cardEl, cardData, selectedKind, triggerEvent);
    } finally {
      state.historyLogKind = previousHistoryLogKind;
    }
  }

  return {
    startChoiceSelection,
    onRedrawClick,
    onPenaltyRefreshClick,
    onPenaltyDeckClick,
    onCardClick
  };
}

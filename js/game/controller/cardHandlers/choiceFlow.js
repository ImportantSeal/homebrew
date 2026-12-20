import { runSpecialChoiceAction } from '../specialActions.js';
import { isChoiceSelectionActive, clearChoiceSelection } from './guards.js';
import { FLOW_TRANSITIONS, transitionFlow } from '../../../logic/flowMachine.js';
import { getCardDisplayValue } from '../../../utils/cardDisplay.js';
import { computeKind } from '../../../ui/cards.js';

export function createChoiceFlow({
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
}) {
  function startChoiceSelection(choice, fallbackTitle = "Choose One", fallbackMessage = "", cardMeta = {}) {
    if (!choice || choice.type !== "choice" || !Array.isArray(choice.options) || choice.options.length === 0) {
      log("Card choice setup failed.");
      return false;
    }

    const transition = transitionFlow(state, FLOW_TRANSITIONS.START_CHOICE, {
      pendingChoice: choice
    });
    if (!transition.ok) {
      log("Card choice setup failed.");
      return false;
    }

    const { card, ...presentation } = cardMeta;
    const title = String(choice.title || fallbackTitle || "Choose One").trim() || "Choose One";
    const message = String(choice.message || fallbackMessage || "Choose one option to continue.").trim()
      || "Choose one option to continue.";
    const variant = String(choice.variant || "choice").trim() || "choice";

    openActionScreen(title, message, {
      ...presentation,
      card,
      variant,
      dismissible: false,
      countdownSeconds: choice.countdownSeconds,
      actions: choice.options.map((option) => ({
        id: option.id,
        label: option.label,
        variant: option.variant || "primary",
        playerColor: option.playerColor || '',
        handPreview: option.hand?.cards.map((entry, index) => (
          option.hand.hiddenIndexes.includes(index)
            ? { label: 'Mystery', kind: 'mystery' }
            : { label: getCardDisplayValue(entry), kind: computeKind(state, entry) }
        ))
      })),
      onAction: (selectedAction) => {
        if (!isChoiceSelectionActive(state)) return false;

        const pendingChoice = state.choiceSelection?.pending;
        const result = runSpecialChoiceAction(pendingChoice, selectedAction?.id, {
          state,
          currentPlayer: currentPlayer(),
          currentPlayerIndex: state.currentPlayerIndex,
          playerName,
          log,
          applyDrinkEvent,
          rollPenaltyCard
        });

        if (!result) {
          log("Invalid choice. Pick one of the listed options.");
          return false;
        }

        clearChoiceSelection(state);
        syncBackgroundScene(state);

        if (result.choice) {
          const chained = startChoiceSelection(
            result.choice,
            title,
            message,
            presentation
          );

          if (chained) {
            unlockUI();
            renderEffectsPanel();
            // Keep modal open because we immediately rendered the follow-up choice.
            return false;
          }

          log("Follow-up choice setup failed.");
        }

        if (result.refreshCards) {
          resetCards();
        }

        if (result.endTurn ?? true) {
          nextPlayer();
        }

        unlockUI();
        renderEffectsPanel();
        if (result.message) {
          openActionScreen(title, result.message, { ...presentation, card: result.card });
          return false;
        }
        return true;
      }
    });

    return true;
  }

  return {
    startChoiceSelection
  };
}

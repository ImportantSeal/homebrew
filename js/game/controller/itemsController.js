import { flipCardAnimation } from '../../animations.js';
import { useItem } from '../../logic/items.js';
import { getCardDisplayValue } from '../../utils/cardDisplay.js';
import { getCardElements, setCardKind } from '../../ui/cards.js';
import { renderItemsBoard } from '../../ui/itemsBoard.js';
import {
  isChoiceSelectionActive,
  isEffectSelectionActive,
  isPenaltyFlowActive
} from '../../logic/flowMachine.js';
import { guardPendingDitto, guardPendingPlinko } from './cardHandlers/guards.js';

function revealHiddenCard(state, index) {
  const cards = getCardElements();
  const cardEl = cards[index];
  if (!cardEl) return;

  setCardKind(state, cardEl, state.currentCards[index], false);
  flipCardAnimation(cardEl, getCardDisplayValue(state.currentCards[index]));
}

export function createItemsController({
  state,
  log,
  renderTurnHeader,
  renderEffectsPanel,
  updateTurn,
  onItemUsed = null
}) {
  function renderItems() {
    if (!state.includeItems) return;

    renderItemsBoard(state, (playerIndex, itemIndex, itemName) => {
      const isImmunity = String(itemName || '').trim() === 'Immunity';
      if (!isImmunity && guardPendingPlinko(state, log)) return;
      if (!isImmunity && guardPendingDitto(state, log)) return;
      if (!isImmunity && state.uiLocked) return;
      if (itemName === 'Skip Turn' && isPenaltyFlowActive(state)) {
        log("Resolve the current penalty before skipping your turn.");
        return;
      }

      if (isChoiceSelectionActive(state)) {
        log("Resolve the current card choice first.");
        return;
      }

      if (isEffectSelectionActive(state)) {
        log("Pick a target player from the player menu first.");
        return;
      }

      const isCurrentPlayersItem = playerIndex === state.currentPlayerIndex;

      if (!isCurrentPlayersItem && !isImmunity) {
        log("Only the active player can use items. Immunity can be used anytime.");
        return;
      }

      if (!state.players[playerIndex]?.inventory?.[itemIndex]) return;
      onItemUsed?.();
      useItem(
        state,
        playerIndex,
        itemIndex,
        log,
        renderTurnHeader,
        renderItems,
        updateTurn,
        { revealHiddenCard }
      );

      renderEffectsPanel();
    });
  }

  return {
    renderItems
  };
}

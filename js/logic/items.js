import { resetMirrorState } from './mirror.js';
import { advanceTurnOrder } from './turnOrder.js';
import { tickEffects } from './effects.js';
import { isPenaltyFlowActive } from './flowMachine.js';

export function useItem(
  state,
  playerIndex,
  itemIndex,
  log,
  updateTurnOrder,
  renderItemsBoard,
  updateTurn,
  ui = {}
) {
  const player = state?.players?.[playerIndex];
  const inventory = Array.isArray(player?.inventory) ? player.inventory : null;
  if (!player || !inventory) return;

  const item = inventory[itemIndex];
  if (!item) return;
  if (item === "Skip Turn" && playerIndex !== state.currentPlayerIndex) {
    log("Skip Turn can only be used on your own turn.");
    return;
  }
  if (item === "Skip Turn" && isPenaltyFlowActive(state)) {
    log("Resolve the current penalty before skipping your turn.");
    return;
  }

  // Poista käytetty item (sama kuin ennen)
  inventory.splice(itemIndex, 1);
  updateTurnOrder();
  renderItemsBoard();

  switch (item) {
    case "Shield":
      player.shield = true;
      log(`${player.name} activated Shield! Your next penalty will be blocked.`);
      return;

    case "Immunity":
      log(`${player.name} used Immunity. No automatic effect; resolve it manually.`);
      return;

    case "Reveal Free": {
      const hidden = state.hiddenIndexes.filter(index => !state.revealed[index]);
      hidden.forEach((index) => {
        state.revealed[index] = true;

        if (typeof ui.revealHiddenCard === 'function') {
          ui.revealHiddenCard(state, index);
        }
      });

      if (hidden.length > 0) {
        log(`${player.name} used Reveal Free! Mystery ${hidden.length === 1 ? 'card' : 'cards'} revealed.`);
      } else {
        log("No mystery card to reveal.");
      }
      return;
    }

    case "Mirror":
      resetMirrorState(state);
      log(`${player.name} used Mirror. No automatic target selection in this version.`);
      return;

    case "Skip Turn": {
      const expiredEffects = tickEffects(state, log);
      advanceTurnOrder(state, log);
      const nextName = state.players[state.currentPlayerIndex].name;
      log(`${player.name} used Skip Turn and passes their turn to ${nextName}.`);
      updateTurn(expiredEffects, playerIndex);
      return;
    }

    default:
      log(`${player.name} used ${item}. (No effect)`);
      return;
  }
}

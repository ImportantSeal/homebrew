import { removePlayerStats } from '../../stats.js';
import { cancelTargetedEffectSelection } from '../../logic/effects.js';
import { resetMirrorState } from '../../logic/mirror.js';
import { ensurePlayerColors } from '../../utils/playerColors.js';
import { advanceTurnOrder } from '../../logic/turnOrder.js';
import {
  FLOW_TRANSITIONS,
  transitionFlow,
  isChoiceSelectionActive,
  isEffectSelectionActive,
  isGroupPenaltyPending
} from '../../logic/flowMachine.js';
import { guardPendingDitto, guardPendingPlinko } from './cardHandlers/guards.js';

function remapPlayerIndexAfterRemoval(index, removedIndex) {
  if (!Number.isInteger(index)) return index;
  if (index === removedIndex) return null;
  return index > removedIndex ? index - 1 : index;
}

function normalizeStateAfterPlayerRemoval(state, removedIndex) {
  let removedEffects = 0;

  if (Array.isArray(state.effects)) {
    state.effects = state.effects
      .map((effect) => {
        if (!effect || typeof effect !== 'object') return null;

        const hasSource = Number.isInteger(effect.sourceIndex);
        const hasTarget = Number.isInteger(effect.targetIndex);
        const nextSource = remapPlayerIndexAfterRemoval(effect.sourceIndex, removedIndex);
        const nextTarget = remapPlayerIndexAfterRemoval(effect.targetIndex, removedIndex);

        if ((hasSource && nextSource === null) || (hasTarget && nextTarget === null)) {
          removedEffects += 1;
          return null;
        }

        if (hasSource) effect.sourceIndex = nextSource;
        if (hasTarget) effect.targetIndex = nextTarget;
        return effect;
      })
      .filter(Boolean);
  }

  if (isEffectSelectionActive(state)) {
    cancelTargetedEffectSelection(state);
  } else if (state.effectSelection?.pending) {
    const nextSource = remapPlayerIndexAfterRemoval(state.effectSelection.pending.sourceIndex, removedIndex);
    if (nextSource === null) {
      const clearEffect = transitionFlow(state, FLOW_TRANSITIONS.CLEAR_EFFECT);
      if (!clearEffect.ok) {
        state.effectSelection = { active: false, pending: null, cleanup: null, ui: null };
      }
    } else {
      state.effectSelection.pending.sourceIndex = nextSource;
    }
  }

  if (state.mirror && typeof state.mirror === 'object') {
    const nextSource = remapPlayerIndexAfterRemoval(state.mirror.sourceIndex, removedIndex);
    if (nextSource === null) {
      resetMirrorState(state);
    } else {
      state.mirror.sourceIndex = nextSource;
    }
  }

  const nextPenaltyRollPlayerIndex = remapPlayerIndexAfterRemoval(state.penaltyRollPlayerIndex, removedIndex);
  state.penaltyRollPlayerIndex = Number.isInteger(nextPenaltyRollPlayerIndex)
    ? nextPenaltyRollPlayerIndex
    : null;

  if (state.penaltyGroup && typeof state.penaltyGroup === 'object') {
    const group = state.penaltyGroup;

    if (Array.isArray(group.queue)) {
      const playerCount = state.players?.length || 0;
      const rawCursor = Number.isInteger(group.cursor) && group.cursor >= 0 ? group.cursor : 0;
      let remappedCursor = rawCursor;
      const remappedQueue = [];

      group.queue.forEach((queueIndex, position) => {
        const remappedIndex = remapPlayerIndexAfterRemoval(queueIndex, removedIndex);
        if (remappedIndex === null) {
          if (position < rawCursor) remappedCursor -= 1;
          return;
        }

        if (Number.isInteger(remappedIndex) && remappedIndex >= 0 && remappedIndex < playerCount) {
          remappedQueue.push(remappedIndex);
        }
      });

      group.queue = remappedQueue;
      group.cursor = Math.max(0, Math.min(remappedCursor, remappedQueue.length));
    }

    const remappedOrigin = remapPlayerIndexAfterRemoval(group.originPlayerIndex, removedIndex);
    group.originPlayerIndex = Number.isInteger(remappedOrigin)
      ? remappedOrigin
      : state.currentPlayerIndex;

    if (!Array.isArray(group.queue) || group.queue.length === 0) {
      state.penaltyGroup = null;
      if (isGroupPenaltyPending(state)) {
        transitionFlow(state, FLOW_TRANSITIONS.CLEAR_PENDING_PENALTY);
      }
    }
  }

  return removedEffects;
}

export function createPlayerRemovalController({
  state,
  log,
  playerName,
  renderTurnHeader,
  renderItems,
  renderEffectsPanel,
  updateTurn,
  onPlayersChanged = null,
  syncPenaltyDeckSizeToCards,
  isPenaltyFlowActive,
  minPlayers = 2
}) {
  function removePlayerFromGame(targetIndex) {
    const playerCount = state.players.length;
    if (playerCount <= minPlayers) {
      log(`At least ${minPlayers} players must remain.`);
      return false;
    }

    const targetPlayer = state.players[targetIndex];
    if (!targetPlayer) return false;

    const wasCurrentPlayer = targetIndex === state.currentPlayerIndex;
    const removedName = targetPlayer.name || playerName(targetIndex);
    state.players.splice(targetIndex, 1);
    if (Number.isInteger(state.resumeTurnIndex)) {
      state.resumeTurnIndex = remapPlayerIndexAfterRemoval(state.resumeTurnIndex, targetIndex)
        ?? targetIndex % state.players.length;
    }
    if (state.pendingExtraTurns?.length) {
      state.pendingExtraTurns = state.pendingExtraTurns
        .map(turn => ({ ...turn, playerIndex: remapPlayerIndexAfterRemoval(turn.playerIndex, targetIndex) }))
        .filter(turn => Number.isInteger(turn.playerIndex));
    }
    for (const player of state.players) {
      if (player.swappedHand?.from === removedName) delete player.swappedHand;
    }
    removePlayerStats(state, targetIndex);

    if (wasCurrentPlayer) {
      if (state.currentPlayerIndex >= state.players.length) {
        state.currentPlayerIndex = 0;
      }
    } else if (targetIndex < state.currentPlayerIndex) {
      state.currentPlayerIndex = Math.max(0, state.currentPlayerIndex - 1);
    }

    const removedEffects = normalizeStateAfterPlayerRemoval(state, targetIndex);
    ensurePlayerColors(state.players);

    log(`${removedName} was removed from the game.`);
    if (removedEffects > 0) {
      log(`${removedEffects} effect${removedEffects === 1 ? '' : 's'} ended because of player removal.`);
    }

    onPlayersChanged?.();

    if (wasCurrentPlayer) {
      if (Number.isInteger(state.resumeTurnIndex)) advanceTurnOrder(state, log);
      updateTurn();
    } else {
      renderTurnHeader();
      renderItems();
      renderEffectsPanel();
      syncPenaltyDeckSizeToCards();
    }

    return true;
  }

  function onTurnOrderPlayerRemoveClick(removeBtn, event) {
    if (event?.preventDefault) event.preventDefault();
    if (event?.stopPropagation) event.stopPropagation();
    if (event?.stopImmediatePropagation) event.stopImmediatePropagation();

    if (guardPendingPlinko(state, log)) return;
    if (guardPendingDitto(state, log)) return;
    if (state.uiLocked) return;

    if (isChoiceSelectionActive(state)) {
      log("Resolve the current card choice before removing a player.");
      return;
    }

    if (isEffectSelectionActive(state)) {
      log("Pick a target player from the player menu first.");
      return;
    }

    if (isPenaltyFlowActive()) {
      log("Resolve the current penalty before removing a player.");
      return;
    }

    if (state.players.length <= minPlayers) {
      log(`At least ${minPlayers} players are required to continue.`);
      return;
    }

    const targetIndex = Number(removeBtn?.dataset?.index);
    if (!Number.isInteger(targetIndex)) return;
    const target = state.players?.[targetIndex];
    if (!target) return;

    const confirmed = window.confirm(`Remove ${target.name} from the game?`);
    if (!confirmed) return;

    removePlayerFromGame(targetIndex);
  }

  return {
    onTurnOrderPlayerRemoveClick,
    removePlayerFromGame
  };
}

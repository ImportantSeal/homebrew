import {
  FLOW_TRANSITIONS,
  PENALTY_SOURCES,
  transitionFlow
} from '../../../logic/flowMachine.js';
import { DRAW_TWISTS, rollsGroupPenaltySavior } from '../../../logic/savior.js';
import { resolveRng } from '../../../utils/rng.js';
import { getForcedDrawTwist } from '../../../dev/cardTestMode.js';

function clearGroupPending(state) {
  const clearPending = transitionFlow(state, FLOW_TRANSITIONS.CLEAR_PENDING_PENALTY);
  if (!clearPending.ok) {
    transitionFlow(state, FLOW_TRANSITIONS.HIDE_PENALTY);
  }
}

export function createPenaltyGroupQueueFlow({
  state,
  log,
  playerName,
  syncBackgroundScene,
  rollPenaltyCard,
  applyDrinkEvent,
  openActionScreen = null,
  onSaviorTriggered = null
}) {
  function rollGroupPenaltySavior() {
    const roll = resolveRng(state?.rng).nextFloat();
    if (getForcedDrawTwist() === DRAW_TWISTS.SAVIOR) return true;
    return rollsGroupPenaltySavior(roll);
  }

  function announceSavior(targetIndex, nextTargetIndex) {
    const name = playerName(targetIndex);
    const nextStep = Number.isInteger(nextTargetIndex)
      ? `${playerName(nextTargetIndex)} rolls next.`
      : 'That was the last Penalty card.';

    if (typeof onSaviorTriggered === 'function') {
      onSaviorTriggered({ playerIndex: targetIndex, everybody: false, cardData: 'Penalty Card' });
    }
    if (typeof openActionScreen === 'function') {
      openActionScreen(
        'Savior',
        `An angel descends! ${name} is saved and does not have to take a Penalty card. ${nextStep}`,
        {
          variant: 'savior',
          closeLabel: 'Amen',
          card: {
            setup: 'An angel descends!',
            outcomes: [{ who: name, text: 'Skips their Penalty card' }],
            note: nextStep
          }
        }
      );
    }
  }

  function currentGroupPenaltyTargetIndex() {
    const group = state.penaltyGroup;
    if (!group?.active || !Array.isArray(group.queue)) return null;

    if (!Number.isInteger(group.cursor) || group.cursor < 0) group.cursor = 0;
    while (group.cursor < group.queue.length) {
      const idx = group.queue[group.cursor];
      if (Number.isInteger(idx) && idx >= 0 && idx < (state.players?.length || 0)) {
        return idx;
      }
      group.cursor += 1;
    }

    return null;
  }

  function advanceGroupPenaltyQueue() {
    const group = state.penaltyGroup;
    if (!group?.active || !Array.isArray(group.queue)) {
      state.penaltyGroup = null;
      clearGroupPending(state);
      syncBackgroundScene(state);
      return true;
    }

    group.cursor = (Number.isInteger(group.cursor) ? group.cursor : 0) + 1;
    const nextTargetIndex = currentGroupPenaltyTargetIndex();
    if (Number.isInteger(nextTargetIndex)) {
      transitionFlow(state, FLOW_TRANSITIONS.QUEUE_GROUP_PENALTY, {
        queue: group.queue,
        cursor: group.cursor,
        originPlayerIndex: group.originPlayerIndex
      });
      log(`Group penalty: ${playerName(nextTargetIndex)} rolls next. Click the Penalty Deck to continue.`);
      syncBackgroundScene(state);
      return false;
    }

    state.penaltyGroup = null;
    clearGroupPending(state);
    if (Number.isInteger(group.originPlayerIndex)
      && group.originPlayerIndex >= 0
      && group.originPlayerIndex < (state.players?.length || 0)) {
      state.currentPlayerIndex = group.originPlayerIndex;
    }
    log('Group penalties resolved.');
    syncBackgroundScene(state);
    return true;
  }

  // Resolves exactly one queued player per call. A Savior or Shield uses up only
  // that player's step, so the next penalty is never rolled unseen.
  function rollNextGroupPenaltyInQueue() {
    const targetIndex = currentGroupPenaltyTargetIndex();
    if (!Number.isInteger(targetIndex)) {
      return { done: advanceGroupPenaltyQueue(), shown: false };
    }

    if (rollGroupPenaltySavior()) {
      log(`Savior! ${playerName(targetIndex)} is saved and skips their Penalty card.`, { kind: 'savior' });
      // Leave pending first, the same way a Shield block does.
      clearGroupPending(state);
      const done = advanceGroupPenaltyQueue();
      announceSavior(targetIndex, currentGroupPenaltyTargetIndex());
      return { done, shown: false };
    }

    rollPenaltyCard(state, log, PENALTY_SOURCES.GROUP, applyDrinkEvent, { targetPlayerIndex: targetIndex });
    if (state.penaltyShown) return { done: false, shown: true };

    // Shield blocked the penalty.
    return { done: advanceGroupPenaltyQueue(), shown: false };
  }

  return {
    advanceGroupPenaltyQueue,
    rollNextGroupPenaltyInQueue
  };
}

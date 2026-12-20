import {
  FLOW_TRANSITIONS,
  transitionFlow,
  isChoiceSelectionActive as isChoiceFlowActive,
  isCardPenaltyPending,
  isGroupPenaltyPending as isGroupPenaltyPendingFlow
} from '../../../logic/flowMachine.js';

export function isChoiceSelectionActive(state) {
  return isChoiceFlowActive(state);
}

export function clearChoiceSelection(state) {
  transitionFlow(state, FLOW_TRANSITIONS.CLEAR_CHOICE);
}

export function isGroupPenaltyPending(state) {
  return isGroupPenaltyPendingFlow(state);
}

export function guardPendingPlinko(state, log) {
  if (!state?.plinkoPending) return false;

  log("Complete the card's Plinko action first.");
  return true;
}

export function guardPendingDitto(state, log, cardIndex = null) {
  const pendingIndex = state?.dittoActive?.findIndex(Boolean) ?? -1;
  if (pendingIndex < 0 || pendingIndex === cardIndex) return false;

  log("Confirm the Ditto card first.");
  return true;
}

export function guardPendingPenaltyRoll(state, log) {
  const cardPending = isCardPenaltyPending(state);
  const groupPending = isGroupPenaltyPendingFlow(state);
  if (!cardPending && !groupPending) {
    return false;
  }

  if (!state.penaltyHintShown) {
    log(cardPending
      ? "Roll the Penalty Deck to continue."
      : "Group penalty is active. Roll the Penalty Deck to continue.");
    state.penaltyHintShown = true;
  }

  return true;
}

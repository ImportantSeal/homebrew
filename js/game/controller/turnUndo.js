import { captureHistoryView, restoreHistoryView } from '../../cardHistory.js';
import { STATS_UPDATED_EVENT } from '../../stats.js';

export function createTurnUndo(state, onAvailabilityChange) {
  let turnStart = null;
  let previousTurn = null;
  let sourceRng;
  let rolls = [];
  let rollIndex = 0;

  const rng = {
    nextFloat() {
      if (rollIndex === rolls.length) rolls.push(sourceRng.nextFloat());
      return rolls[rollIndex++];
    }
  };

  function reset(nextRng = sourceRng) {
    sourceRng = nextRng;
    rolls = [];
    rollIndex = 0;
    turnStart = null;
    forgetPreviousTurn();
  }

  function forgetPreviousTurn() {
    if (!previousTurn) return;
    previousTurn = null;
    onAvailabilityChange(false);
  }

  function captureTurnStart() {
    const { bags, rng: activeRng, reducedEffects, lightsOut, bossEnabled, ...game } = state;
    turnStart = {
      // Clone the decks together with the hand to preserve object card identity.
      game: structuredClone({ ...game, uiLocked: false, historyLogKind: null }),
      historyView: captureHistoryView(),
      rollIndex
    };
  }

  function forgetTurnStart() {
    turnStart = null;
    forgetPreviousTurn();
  }

  function finishTurn() {
    previousTurn = turnStart;
    const firstRetainedRoll = previousTurn?.rollIndex ?? rollIndex;
    rolls = rolls.slice(firstRetainedRoll);
    rollIndex -= firstRetainedRoll;
    if (previousTurn) previousTurn.rollIndex = 0;
    turnStart = null;
    onAvailabilityChange(Boolean(previousTurn));
  }

  function restore() {
    if (!previousTurn) return false;

    Object.assign(state, previousTurn.game);
    rollIndex = previousTurn.rollIndex;
    restoreHistoryView(previousTurn.historyView);
    forgetPreviousTurn();
    captureTurnStart();
    document.dispatchEvent(new CustomEvent(STATS_UPDATED_EVENT));
    return true;
  }

  return { rng, reset, captureTurnStart, forgetTurnStart, forgetPreviousTurn, finishTurn, restore };
}

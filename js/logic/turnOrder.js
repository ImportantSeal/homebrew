export function nextRegularPlayerIndex(state) {
  return state.resumeTurnIndex ?? (state.currentPlayerIndex + 1) % state.players.length;
}

export function countTurnsUntilPlayer(state, playerIndex) {
  if (!state.players[playerIndex]) return 0;

  const projected = {
    currentPlayerIndex: state.currentPlayerIndex ?? 0,
    resumeTurnIndex: state.resumeTurnIndex,
    pendingExtraTurns: [...(state.pendingExtraTurns ?? [])],
    players: state.players.map(({ name, skipNextTurn }) => ({ name, skipNextTurn }))
  };
  let turns = 0;
  do {
    advanceTurnOrder(projected, () => {});
    turns++;
  } while (projected.currentPlayerIndex !== playerIndex);
  return turns;
}

export function advanceTurnOrder(state, log) {
  const playerCount = state.players.length;
  if (playerCount === 0) return;

  const nextRegularIndex = nextRegularPlayerIndex(state);
  const extraTurn = state.pendingExtraTurns?.shift();
  const extraPlayer = state.players[extraTurn?.playerIndex];
  if (extraPlayer) {
    state.resumeTurnIndex = nextRegularIndex;
    state.currentPlayerIndex = extraTurn.playerIndex;
    log(extraTurn.message ?? `Drawing Straws: ${extraPlayer.name} takes an extra turn.`);
    return;
  }

  state.resumeTurnIndex = null;
  for (let i = 0; i < playerCount; i++) {
    state.currentPlayerIndex = (nextRegularIndex + i) % playerCount;
    const player = state.players[state.currentPlayerIndex];
    if (!player?.skipNextTurn) return;

    delete player.skipNextTurn;
    log(`${player.name} skips this turn.`);
  }
}

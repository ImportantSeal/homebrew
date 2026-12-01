export function advanceTurnOrder(state, log) {
  const playerCount = state.players.length;
  for (let i = 0; i < playerCount; i++) {
    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % playerCount;
    const player = state.players[state.currentPlayerIndex];
    if (!player?.skipNextTurn) return;

    delete player.skipNextTurn;
    log(`${player.name} skips this turn.`);
  }
}

import { addEffect, createEffect } from '../../../logic/effects.js';
import { EFFECT_TYPES } from '../../../logic/actionEffectRegistry.js';
import { resolveRng } from '../../../utils/rng.js';

// Only explicit editor options affect the game. Instructions remain player-authored text.
export function showCustomCard(card, { state, log, openActionScreen, rng }) {
  const { currentPlayerIndex: source, players } = state;
  const activeRng = resolveRng(rng ?? state.rng);
  const target = card.target === 'random' && players.length > 1
    ? (source + 1 + Math.floor(activeRng.nextFloat() * (players.length - 1))) % players.length
    : card.target === 'everyone' ? null : source;
  const who = players[target]?.name ?? 'Everyone';
  const options = { category: 'Custom', card };
  if (card.countdownSeconds) options.countdownSeconds = card.countdownSeconds;

  let note = card.target ? `For ${who}` : '';
  if (card.behavior === 'rule') {
    const effect = createEffect(EFFECT_TYPES.CUSTOM_RULE, card.turns, { targetIndex: target, rng: activeRng });
    addEffect(state, { ...effect, ruleName: card.name, instructions: card.setup });
    note = `Active rule · ${who}`;
    options.duration = card.turns;
  } else if (card.behavior === 'bonus') {
    const playerIndex = target ?? source;
    note = `${players[playerIndex].name} gets an extra turn.`;
    state.pendingExtraTurns.unshift({ playerIndex, message: note });
  }
  if (note) options.card = { ...card, note };
  log([`${players[source].name} selected ${card.name} - ${card.setup}`, note].filter(Boolean).join(' · '));
  openActionScreen(card.name, card.setup, options);
}

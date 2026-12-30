// Popup content for game notices about timed effects (start after a target pick, and end).
import { EFFECT_TYPES } from '../../logic/actionEffectRegistry.js';
import { getEffectTitle } from '../../logic/effectNames.js';
import { pressureCookerPot } from '../../logic/effects.js';
import { effectAppliesTo, effectDescription } from '../../ui/statusEffects.js';

/** Popup card for an effect that has just started, with the chosen players named. */
export function buildEffectStartCard(state, effect) {
  return {
    setup: effectDescription(state, effect),
    ...(effect.untilNextTurn ? {} : { duration: effect.totalTurns })
  };
}

/**
 * Popup options for an effect that ran out of turns.
 * lastPlayerIndex is the player whose turn was the effect's last one.
 */
export function buildEffectEndNotice(state, effect, lastPlayerIndex) {
  const title = effect.ruleName || getEffectTitle(effect.type, effect.type);

  if (effect.type === EFFECT_TYPES.PRESSURE_COOKER) {
    const lastPlayer = state.players?.[lastPlayerIndex]?.name ?? 'Player on the last turn';
    return {
      title,
      card: {
        setup: 'Nobody opened the pot in time.',
        outcomes: [{ who: lastPlayer, kind: 'drink', amount: pressureCookerPot(effect) }]
      }
    };
  }

  return {
    title,
    card: {
      setup: 'This effect has ended.',
      note: effectAppliesTo(state, effect).replace(/^Applies to:/, 'Applied to:')
    }
  };
}

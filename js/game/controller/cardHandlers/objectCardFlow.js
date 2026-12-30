import { getCardDisplayValue, getCardInstruction, getCardPopupToolLabel } from '../../../utils/cardDisplay.js';
import { resolveRng } from '../../../utils/rng.js';
import { resolveStatsLeaderboardTopic } from '../../../statsLeaderboard.js';
import { runSpecialAction } from '../specialActions.js';
import { EFFECT_TYPES } from '../../../logic/actionEffectRegistry.js';
import { drawObjectSubcard } from '../../../logic/objectCardCycle.js';
import { showCustomCard } from './customCard.js';
import { buildEffectStartCard } from '../effectNotices.js';
import {
  shouldTriggerPenaltyPreview,
  shouldWaitForPenaltyDeckRoll,
  queueManualPenaltyDraw,
  effectLabelForLog
} from '../helpers.js';

// Text hint for older cards that mention a tool but have no `tool` field (no button in the popup).
function toolHintForCard(...parts) {
  const text = parts.filter(Boolean).join(' ').toLowerCase();

  if (/\brussian roulette\b/.test(text)) return 'Open Tools \u2192 Russian Roulette.';
  if (/\bduck race\b/.test(text)) return 'Open Tools \u2192 Duck Race.';
  if (/\b(coin|heads|tails)\b/.test(text)) return 'Open Tools \u2192 Coin Flip.';
  if (/\b(wheel|spin|spinning)\b/.test(text) && !/\bspin (?:the |a )?bottle\b/.test(text)) {
    return 'Open Tools \u2192 Spin Wheel.';
  }
  if (/\bplinko\b/.test(text) && /\bd\d+\b/.test(text)) return 'Open Tools \u2192 Dice, then Tools \u2192 Plinko.';
  if (/\bplinko\b/.test(text)) return 'Open Tools \u2192 Plinko.';
  if (/\b(roll|re-roll|d6|d12|d20)\b|\b1\s*[-\u2013]\s*10\b/.test(text)) return 'Open Tools \u2192 Dice.';

  return '';
}

function activateNonTargetedEffect(state, effectDef, log, renderEffectsPanel, addEffect, createEffect) {
  if (effectDef.type === "LEFT_HAND") {
    addEffect(state, createEffect("LEFT_HAND", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: Left Hand Rule (${effectDef.turns} turns).`);
  } else if (effectDef.type === "NO_NAMES") {
    addEffect(state, createEffect("NO_NAMES", effectDef.turns, { targetIndex: state.currentPlayerIndex }));
    log(`Effect activated: No Names (${effectDef.turns} turns).`);
  } else if (effectDef.type === "NO_SWEARING") {
    addEffect(state, createEffect("NO_SWEARING", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: No Swearing (${effectDef.turns} turns). Remove it after the first player swears.`);
  } else if (effectDef.type === "NO_PHONE_TOUCH") {
    addEffect(state, createEffect("NO_PHONE_TOUCH", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: Hands Off Your Phone (${effectDef.turns} turns).`);
  } else if (effectDef.type === "DELAYED_REACTION") {
    addEffect(state, createEffect("DELAYED_REACTION", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: Delayed Reaction (${effectDef.turns} turns).`);
  } else if (effectDef.type === "NAME_SWAP") {
    addEffect(state, createEffect("NAME_SWAP", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: Name Swap (${effectDef.turns} turns). Choose two players and enforce the rule.`);
  } else if (effectDef.type === "GLASS_DOWN") {
    addEffect(state, createEffect("GLASS_DOWN", effectDef.turns, { sourceIndex: state.currentPlayerIndex }));
    log(`Effect activated: Glass Down Rule (${effectDef.turns} turns).`);
  } else if (effectDef.type === "DOUBLE_DRINKS") {
    const targetIndex = state.currentPlayerIndex;
    const targetName = state.players?.[targetIndex]?.name ?? "Someone";
    addEffect(state, createEffect("DOUBLE_DRINKS", effectDef.turns, {
      sourceIndex: state.currentPlayerIndex,
      targetIndex
    }));
    log(`Effect activated: Double Drinks. ${targetName} drinks double for ${effectDef.turns} turns.`);
  } else {
    const sourceIndex = effectDef.global ? null : state.currentPlayerIndex;
    addEffect(state, createEffect(effectDef.type, effectDef.turns, { sourceIndex, untilNextTurn: effectDef.untilNextTurn }));
    const duration = effectDef.untilNextTurn ? "until your next turn" : `${effectDef.turns} turns`;
    log(`Effect activated: ${effectLabelForLog({ type: effectDef.type }, effectDef.type)} (${duration}).`);
  }

  renderEffectsPanel();
}

export function createObjectCardFlow({
  state,
  createBag,
  log,
  currentPlayer,
  playerName,
  nextPlayer,
  unlockUI,
  renderEffectsPanel,
  resetCards,
  openActionScreen,
  applyDrinkEvent,
  rollPenaltyCard,
  showPenaltyPreview,
  beginTargetedEffectSelection,
  addEffect,
  createEffect,
  startChoiceSelection,
  syncBackgroundScene,
  flipCardAnimation,
  flashToolsButton
}) {
  function handleObjectCardDraw(cardEl, parentCard) {
    const cardDrawerIndex = state.currentPlayerIndex;
    let waitsForPlinko = false;
    const draw = drawObjectSubcard(state, parentCard, (candidates) => {
      const bag = createBag(candidates);
      return bag?.next?.();
    });
    let event = draw?.event;
    const drawnParentCard = draw?.parentCard || parentCard;

    if (event === undefined) {
      log("No valid cards available in this deck.");
      return true;
    }

    if (event?.custom) {
      showCustomCard(event, { state, log, openActionScreen });
      return true;
    }

    if (event?.plinko?.mode === 'd4') {
      const dropLimit = 1 + Math.floor(resolveRng(state.rng).nextFloat() * 4);
      event = {
        ...event,
        note: `Rolled ${dropLimit}. Drop exactly ${dropLimit} ${dropLimit === 1 ? 'ball' : 'balls'}.`,
        plinko: { ...event.plinko, dropLimit }
      };
    }

    let subName = "";
    let subInstruction = "";
    let shownText = "";
    let effectDef = null;
    let action = null;

    if (typeof event === "object") {
      subName = event.name || "";
      subInstruction = getCardInstruction(event);
      shownText = subInstruction || subName;

      if (event.effect && typeof event.effect === "object") {
        effectDef = event.effect;
      }
      if (event.action) {
        action = event.action;
      }
    } else {
      subName = String(event);
      shownText = subName;
    }

    flipCardAnimation(cardEl, shownText);

    const parentName = getCardDisplayValue(drawnParentCard);
    const categoryName = drawnParentCard.testCardMode ? drawnParentCard.testCardCategory : parentName;
    const category = categoryName === "Crowd Challenge" ? "Crowd" : categoryName === "Special Card" ? "Special" : categoryName;
    const duration = event?.duration
      ?? (effectDef?.untilNextTurn ? "Until your next turn" : effectDef?.turns)
      ?? subName.match(/\((\d+) Turns\)$/)?.[1];
    const cardMeta = { category, duration };
    const actionTitle = subName || parentName || "Card Action";
    const drawMessage = (subInstruction && subName)
      ? `${subName} - ${subInstruction}`
      : (subInstruction || subName);
    const actionMessage = subInstruction || shownText || subName || "";
    const statusOnly = event?.statusOnly === true;
    const explicitLeaderboardTopic = event?.leaderboardTopic || event?.statsTopic || event?.statsLeaderboardTopic;
    const leaderboardTopic = explicitLeaderboardTopic || resolveStatsLeaderboardTopic(subName, subInstruction);
    const countdownSeconds = event?.countdownSeconds ?? 0;
    const toolsHinted = !(countdownSeconds > 0 || effectDef?.untilNextTurn || effectDef?.type === EFFECT_TYPES.PRESSURE_COOKER);
    // A card with a `tool` gets an "Open <tool>" button in its popup, so it needs no text hint.
    const toolHint = toolsHinted && !event?.tool ? toolHintForCard(subName, subInstruction) : '';
    const flashTools = toolsHinted && Boolean(toolHint || getCardPopupToolLabel(event?.tool));

    if (event?.plinko && typeof window !== 'undefined') {
      const pendingPlinko = {
        playerIndex: cardDrawerIndex,
        cardName: subName || 'Plinko'
      };
      state.plinkoPending = pendingPlinko;
      waitsForPlinko = true;

      window.dispatchEvent(new CustomEvent('plinko-card-activated', {
        detail: {
          name: subName || 'Plinko',
          instruction: subInstruction,
          playerName: state.players?.[cardDrawerIndex]?.name || 'Someone',
          playerCount: state.players?.length || 1,
          players: (state.players || []).map((player, index) => ({ index, name: player.name })),
          playerIndex: cardDrawerIndex,
          ...event.plinko,
          flowToken: pendingPlinko,
          onComplete: () => {
            if (state.plinkoPending !== pendingPlinko) return false;

            state.plinkoPending = null;
            unlockUI();
            nextPlayer();
            return true;
          }
        }
      }));
    }

    if (drawMessage && !statusOnly) {
      if (leaderboardTopic) {
        log(drawMessage, { leaderboardTopic, leaderboardPlayerIndex: cardDrawerIndex });
      } else {
        log(drawMessage);
      }

      if (toolHint) log(toolHint);
    }

    const actionResolvesFlow = Boolean(action);
    const penaltyMeta = event?.penalty;
    const waitsForPenaltyDeckRoll = !actionResolvesFlow
      && (
        penaltyMeta?.requiresRoll === true
        || penaltyMeta?.waitForRoll === true
        || penaltyMeta?.manualRoll === true
        || shouldWaitForPenaltyDeckRoll(subName, subInstruction, shownText)
      );

    // If the subevent mentions penalty, also flip penalty deck (preview only).
    if (!actionResolvesFlow
      && !waitsForPenaltyDeckRoll
      && (penaltyMeta?.preview === true
        || penaltyMeta?.showPreview === true
        || shouldTriggerPenaltyPreview(subName, subInstruction, shownText))) {
      const label = `${parentName}${subName ? `: ${subName}` : ""}`;
      showPenaltyPreview(state, log, label);
    }

    // Timed effect cards.
    if (effectDef?.type && (effectDef.turns || effectDef.untilNextTurn)) {
      // Targeted effect: enter pick mode, do not end turn yet.
      if (effectDef.needsTarget) {
        beginTargetedEffectSelection(
          state,
          {
            type: effectDef.type,
            turns: effectDef.turns,
            allowSelf: effectDef.allowSelf,
            title: actionTitle,
            message: actionMessage || drawMessage,
            cardMeta: { ...cardMeta, card: event }
          },
          state.currentPlayerIndex,
          log,
          (_targetIndex, effect) => {
            renderEffectsPanel();
            if (effect) {
              const card = buildEffectStartCard(state, effect);
              openActionScreen(actionTitle, card.setup, { variant: "normal", category, card });
            }
            nextPlayer();
          }
        );

        renderEffectsPanel();
        return false;
      }

      activateNonTargetedEffect(state, effectDef, statusOnly ? () => {} : log, renderEffectsPanel, addEffect, createEffect);
    }

    let actionResult = null;
    if (action) {
      actionResult = runSpecialAction(action, {
        state,
        currentPlayer: currentPlayer(),
        currentPlayerIndex: state.currentPlayerIndex,
        playerName,
        log,
        applyDrinkEvent,
        rollPenaltyCard
      });
      renderEffectsPanel();
      syncBackgroundScene(state);
    }

    if (actionResult?.choice) {
      const started = startChoiceSelection(
        actionResult.choice,
        actionTitle,
        actionMessage || drawMessage,
        { ...cardMeta, card: actionResult.card ?? event }
      );
      if (started) {
        renderEffectsPanel();
        return false;
      }

      log("Card choice could not be started. Turn continues.");
      return true;
    }

    if (!statusOnly) {
      openActionScreen(actionTitle, actionMessage || drawMessage, {
        variant: "normal",
        countdownSeconds,
        ...cardMeta,
        card: event,
        onClose: flashTools ? flashToolsButton : null
      });
    }

    if (actionResult?.refreshCards) {
      resetCards();
      renderEffectsPanel();
    }

    if (waitsForPlinko) {
      return false;
    }

    if (waitsForPenaltyDeckRoll) {
      const queuedPenalty = queueManualPenaltyDraw(state, log, "Roll the Penalty Deck to continue.");
      if (queuedPenalty) {
        syncBackgroundScene(state);
      }
      return false;
    }

    return actionResult?.endTurn ?? true;
  }

  return {
    handleObjectCardDraw
  };
}

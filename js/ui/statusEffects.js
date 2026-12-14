// js/ui/statusEffects.js
// Renders active timed effects + player statuses in the side panel.
import { applyPlayerColor, ensurePlayerColor, setPlayerColoredText } from '../utils/playerColors.js';
import { EFFECT_TYPES } from '../logic/actionEffectRegistry.js';
import { getEffectTitle } from '../logic/effectNames.js';
import { BANK_MAX, getBankTotal, isActiveEffect } from '../logic/effects.js';
import { countTurnsUntilPlayer } from '../logic/turnOrder.js';
import { isEffectSelectionActive } from '../logic/flowMachine.js';

const VISIBLE_EFFECT_COUNT = 3;
let effectsListObserver;

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text != null) n.textContent = text;
  return n;
}

function effectIcon(type) {
  switch (type) {
    case EFFECT_TYPES.BANK: return "\u{1F3E6}";
    case EFFECT_TYPES.LEFT_HAND: return "\u{1FAF2}";
    case EFFECT_TYPES.NO_NAMES: return "\u{1F910}";
    case EFFECT_TYPES.NAMELESS: return "\u{1F92B}";
    case EFFECT_TYPES.NO_SWEARING: return "\u{1F92C}";
    case EFFECT_TYPES.NO_PHONE_TOUCH: return "\u{1F4F5}";
    case EFFECT_TYPES.DRINK_BUDDY: return "\u{1F91D}\u{1F37B}";
    case EFFECT_TYPES.DITTO_MAGNET: return "\u{1F9F2}";
    case EFFECT_TYPES.DOUBLE_DRINKS: return "x2";
    case EFFECT_TYPES.TRADING_PLACES: return "\u{1F500}";
    case EFFECT_TYPES.OPPOSITE_DAY: return "\u{1F504}";
    case EFFECT_TYPES.INFLATION: return "+1";
    case EFFECT_TYPES.PRESSURE_COOKER: return "\u{1F372}";
    case EFFECT_TYPES.FORMAL_DINNER: return "\u{1F37D}";
    case EFFECT_TYPES.GUARDIAN_ANGEL: return "\u{1F607}";
    case EFFECT_TYPES.MEAT_SHIELD: return "\u{1F6E1}";
    case EFFECT_TYPES.SIDEKICK: return "\u{1F91D}";
    case EFFECT_TYPES.KINGS_TAX: return "\u{1F451}";
    case EFFECT_TYPES.LIE_MODE: return "\u{1F925}";
    case EFFECT_TYPES.DELAYED_REACTION: return "\u23F1\uFE0F";
    case EFFECT_TYPES.NAME_SWAP: return "\u{1F501}";
    case EFFECT_TYPES.GLASS_DOWN: return "\u{1F964}";
    case EFFECT_TYPES.DOMINO_CURSE: return "\u{1F9F1}";
    case EFFECT_TYPES.NEMESIS_MARK: return "\u2694\uFE0F";
    case EFFECT_TYPES.FORBIDDEN_WORD: return "\u{1F6AB}";
    case EFFECT_TYPES.QUESTION_MASTER: return "\u2753";
    case EFFECT_TYPES.NOTIFICATION_CURSE: return "\u{1F514}";
    case EFFECT_TYPES.THIRD_PERSON: return "3P";
    case EFFECT_TYPES.WHISPER_MODE: return "sh";
    case EFFECT_TYPES.NO_POINTING: return "NP";
    case EFFECT_TYPES.ONE_WORD_ANSWERS: return "1W";
    case EFFECT_TYPES.ROYAL_WE: return "we";
    case EFFECT_TYPES.EYE_CONTACT_RULE: return "EC";
    case EFFECT_TYPES.INVISIBLE_MICROPHONE: return "mic";
    case EFFECT_TYPES.SLOW_MOTION: return "SM";
    case EFFECT_TYPES.PINKY_RULE: return "PK";
    case EFFECT_TYPES.NO_YES_NO: return "Y/N";
    case EFFECT_TYPES.SECRET_RULE: return "\u{1F92B}";
    case EFFECT_TYPES.DITTO_BAIT: return "\u{1FA9D}";
    default: return "\u2728";
  }
}

function effectTitle(type) {
  return getEffectTitle(type, type || "Effect");
}

export function effectDescription(state, eff) {
  switch (eff.type) {
    case EFFECT_TYPES.BANK:
      return "Until your next turn, press + whenever another player drinks (max 10). Then pick heads or tails for Drink and flip. Your side: drink the Bank total. Other side: give that many.";
    case EFFECT_TYPES.TRADING_PLACES: {
      const source = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const target = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `Whenever ${source} or ${target} would drink, the other drinks instead.`;
    }
    case EFFECT_TYPES.OPPOSITE_DAY:
      return "Every Give becomes Drink and every Drink becomes Give.";
    case EFFECT_TYPES.INFLATION:
      return "Every Drink and Give amount is 1 higher.";
    case EFFECT_TYPES.PRESSURE_COOKER:
      return "The pot starts at 1 and grows by 1 every turn. On your turn, you may open it and flip a coin: heads, give the pot; tails, drink it. Click Remove after opening it. If it stays closed until time runs out, the player on the last turn drinks the pot.";
    case EFFECT_TYPES.FORMAL_DINNER:
      return "Address each other as 'Sir' or 'Madam'. Anyone who slips drinks 2.";
    case EFFECT_TYPES.GUARDIAN_ANGEL: {
      const source = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const target = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `The first drink aimed at ${target} goes to ${source} instead. Remove this effect after it triggers.`;
    }
    case EFFECT_TYPES.MEAT_SHIELD: {
      const source = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const target = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `When ${source} would drink, ${target} drinks half (rounded up) and ${source} drinks the rest.`;
    }
    case EFFECT_TYPES.SIDEKICK: {
      const source = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const target = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `Whenever ${source} gives drinks, ${target} may also give 1.`;
    }
    case EFFECT_TYPES.LEFT_HAND:
      return "Everyone must drink with their LEFT hand. Using the right hand means Drink 2.";
    case EFFECT_TYPES.NO_NAMES: {
      const tgt = state.players?.[eff.targetIndex]?.name;
      return tgt ? `${tgt} must not say any names. Saying a name means Drink 2.` : "No names allowed. Saying a name means Drink 2.";
    }
    case EFFECT_TYPES.NAMELESS: {
      const target = state.players?.[eff.targetIndex]?.name ?? "the chosen player";
      return `Nobody may say the name of ${target}. Anyone who slips must drink 2.`;
    }
    case EFFECT_TYPES.NO_SWEARING:
      return "The next player who swears drinks 4. Click Remove after it triggers.";
    case EFFECT_TYPES.NO_PHONE_TOUCH:
      return "Everyone keeps their phone away. The first touch drinks 2.";
    case EFFECT_TYPES.DRINK_BUDDY: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `${tgt} drinks whenever ${src} drinks.`;
    }
    case EFFECT_TYPES.DITTO_MAGNET: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `If Ditto triggers for ${tgt}, they take a Shot.`;
    }
    case EFFECT_TYPES.DOUBLE_DRINKS: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? state.players?.[eff.sourceIndex]?.name ?? "Someone";
      return `${tgt} drinks double for every drink amount they take.`;
    }
    case EFFECT_TYPES.KINGS_TAX: {
      const king = state.players?.[eff.targetIndex]?.name;
      return king
        ? `${king} is king. Anyone who interrupts them drinks 2.`
        : "A temporary king is active. Anyone interrupting them drinks 2.";
    }
    case EFFECT_TYPES.LIE_MODE: {
      const tgt = state.players?.[eff.targetIndex]?.name;
      return tgt
        ? `${tgt} may speak only lies. If they tell the truth, they drink 2.`
        : "Chosen player may speak only lies. Truth means Drink 2.";
    }
    case EFFECT_TYPES.DELAYED_REACTION:
      return "Wait 2 seconds before answering anyone. Answering sooner means Drink 1.";
    case EFFECT_TYPES.NAME_SWAP:
      return "Choose two players. Everyone calls them by each other's names. Using the wrong name for either player means Drink 1.";
    case EFFECT_TYPES.GLASS_DOWN:
      return "Drink must be on the table before speaking. Break it and Drink 1.";
    case EFFECT_TYPES.DOMINO_CURSE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `${tgt} is cursed. Whenever they drink, everyone else drinks 1.`;
    }
    case EFFECT_TYPES.NEMESIS_MARK: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `${src} marked ${tgt}. When ${tgt} drinks, ${src} may give 1.`;
    }
    case EFFECT_TYPES.FORBIDDEN_WORD:
      return "One forbidden word is active. Saying it means Drink 1.";
    case EFFECT_TYPES.QUESTION_MASTER: {
      const src = state.players?.[eff.sourceIndex]?.name;
      return src
        ? `Anyone who answers ${src}'s question drinks 2.`
        : "Anyone who answers the Question Master's question drinks 2.";
    }
    case EFFECT_TYPES.NOTIFICATION_CURSE: {
      const src = state.players?.[eff.sourceIndex]?.name;
      return src
        ? `${src} drinks 1 whenever their phone gets a notification.`
        : "If your phone gets a notification, drink 1.";
    }
    case EFFECT_TYPES.THIRD_PERSON: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} must refer to themselves in the third person. Fail means Drink 3.`;
    }
    case EFFECT_TYPES.WHISPER_MODE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} may only whisper. Normal voice means Drink 3.`;
    }
    case EFFECT_TYPES.NO_POINTING:
      return "Anyone who points at something or someone drinks 6.";
    case EFFECT_TYPES.ONE_WORD_ANSWERS: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} may answer questions using only one word. Fail means Drink 4.`;
    }
    case EFFECT_TYPES.ROYAL_WE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} must refer to themselves as "we". Fail means Drink 3.`;
    }
    case EFFECT_TYPES.EYE_CONTACT_RULE:
      return "Anyone giving drinks must keep eye contact while the target drinks. Break it and Drink 4.";
    case EFFECT_TYPES.POETIC_JUSTICE: {
      const target = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${target} must rhyme whenever they speak. Fail means Drink 2.`;
    }
    case EFFECT_TYPES.TOAST_OF_THE_TOWN:
      return "Anyone giving drinks must first make a one-sentence toast. Skip the toast and Drink 2.";
    case EFFECT_TYPES.INVISIBLE_MICROPHONE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} must hold an imaginary microphone whenever they speak. Fail means Drink 3.`;
    }
    case EFFECT_TYPES.SLOW_MOTION: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Chosen player";
      return `${tgt} must move and speak in slow motion. Break character and Drink 3.`;
    }
    case EFFECT_TYPES.PINKY_RULE:
      return "Everyone must raise their pinky while drinking. Fail means Drink 2.";
    case EFFECT_TYPES.NO_YES_NO:
      return "Nobody may say 'yes' or 'no'. Slip means Drink 1.";
    case EFFECT_TYPES.SECRET_RULE: {
      const src = state.players?.[eff.sourceIndex]?.name;
      return src
        ? `${src} set a hidden rule. Breakers drink 1. Whoever guesses it gives 3 and ends it (click Remove).`
        : "A hidden rule is active. Breakers drink 1. Whoever guesses it gives 3 and ends it (click Remove).";
    }
    case EFFECT_TYPES.DITTO_BAIT: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      return `Whenever Ditto triggers for anyone, ${src} gives 6.`;
    }
    default:
      return "An effect is active.";
  }
}

export function effectAppliesTo(state, eff) {
  switch (eff.type) {
    case EFFECT_TYPES.BANK:
      return `Bank owner: ${state.players?.[eff.sourceIndex]?.name ?? "Player"}`;
    case EFFECT_TYPES.NAMELESS:
    case EFFECT_TYPES.OPPOSITE_DAY:
    case EFFECT_TYPES.INFLATION:
    case EFFECT_TYPES.PRESSURE_COOKER:
    case EFFECT_TYPES.FORMAL_DINNER:
      return "Applies to: Everyone";
    case EFFECT_TYPES.LEFT_HAND:
      return "Applies to: Everyone";
    case EFFECT_TYPES.NO_NAMES: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `Applies to: ${tgt}`;
    }
    case EFFECT_TYPES.NO_SWEARING:
      return "Applies to: Everyone";
    case EFFECT_TYPES.NO_PHONE_TOUCH:
      return "Applies to: Everyone";
    case EFFECT_TYPES.TRADING_PLACES:
    case EFFECT_TYPES.GUARDIAN_ANGEL:
    case EFFECT_TYPES.MEAT_SHIELD:
    case EFFECT_TYPES.SIDEKICK:
    case EFFECT_TYPES.DRINK_BUDDY: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Someone";
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `Link: ${src} -> ${tgt}`;
    }
    case EFFECT_TYPES.DITTO_MAGNET: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Someone";
      return `Magnetized: ${tgt}`;
    }
    case EFFECT_TYPES.DOUBLE_DRINKS: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? state.players?.[eff.sourceIndex]?.name ?? "Player";
      return `Doubled: ${tgt}`;
    }
    case EFFECT_TYPES.KINGS_TAX: {
      const king = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `King: ${king}`;
    }
    case EFFECT_TYPES.LIE_MODE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `Target: ${tgt}`;
    }
    case EFFECT_TYPES.DELAYED_REACTION: {
      const source = state.players?.[eff.sourceIndex]?.name ?? "Card drawer";
      return `Applies to: ${source}`;
    }
    case EFFECT_TYPES.NAME_SWAP:
      return "Applies to: Everyone";
    case EFFECT_TYPES.GLASS_DOWN:
      return "Applies to: Everyone";
    case EFFECT_TYPES.DOMINO_CURSE: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `Cursed player: ${tgt}`;
    }
    case EFFECT_TYPES.NEMESIS_MARK: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Player";
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `Link: ${src} -> ${tgt}`;
    }
    case EFFECT_TYPES.FORBIDDEN_WORD:
      return "Applies to: Everyone";
    case EFFECT_TYPES.QUESTION_MASTER: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Player";
      return `Question Master: ${src}`;
    }
    case EFFECT_TYPES.NOTIFICATION_CURSE: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Player";
      return `Applies to: ${src}`;
    }
    case EFFECT_TYPES.THIRD_PERSON:
    case EFFECT_TYPES.WHISPER_MODE:
    case EFFECT_TYPES.POETIC_JUSTICE:
    case EFFECT_TYPES.ONE_WORD_ANSWERS:
    case EFFECT_TYPES.ROYAL_WE:
    case EFFECT_TYPES.INVISIBLE_MICROPHONE:
    case EFFECT_TYPES.SLOW_MOTION: {
      const tgt = state.players?.[eff.targetIndex]?.name ?? "Player";
      return `Target: ${tgt}`;
    }
    case EFFECT_TYPES.NO_POINTING:
    case EFFECT_TYPES.EYE_CONTACT_RULE:
    case EFFECT_TYPES.TOAST_OF_THE_TOWN:
    case EFFECT_TYPES.PINKY_RULE:
    case EFFECT_TYPES.NO_YES_NO:
      return "Applies to: Everyone";
    case EFFECT_TYPES.SECRET_RULE: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Player";
      return `Rule maker: ${src}`;
    }
    case EFFECT_TYPES.DITTO_BAIT: {
      const src = state.players?.[eff.sourceIndex]?.name ?? "Player";
      return `Bait owner: ${src}`;
    }
    default:
      return "Applies to: \u2014";
  }
}

function addChip(row, label, onRemove) {
  const chip = document.createElement(onRemove ? 'button' : 'span');
  if (onRemove) chip.type = 'button';
  chip.className = 'status-chip' + (onRemove ? ' is-removable' : '');

  chip.appendChild(el("span", "status-chip-label", label));

  if (onRemove) {
    const close = el("span", "status-chip-close", "\u00D7");
    chip.appendChild(close);
    chip.title = "Click to remove";
    chip.addEventListener('click', (e) => {
      e.stopPropagation();
      onRemove();
    });
  }

  row.appendChild(chip);
}

function remainingEffectTurns(state, effect) {
  return effect.untilNextTurn
    ? countTurnsUntilPlayer(state, effect.sourceIndex)
    : (effect.remainingTurns ?? 0);
}

function buildBankCounter(eff, onAdjustBank) {
  const total = getBankTotal(eff);
  const counter = el("div", "bank-counter");
  counter.setAttribute('role', 'group');
  counter.setAttribute('aria-label', 'Bank total');
  counter.dataset.effectId = String(eff.id ?? '');

  const makeButton = (delta, symbol, label, disabled) => {
    const button = el("button", "bank-counter__button", symbol);
    button.type = "button";
    button.dataset.delta = String(delta);
    button.setAttribute('aria-label', label);
    button.disabled = disabled || typeof onAdjustBank !== "function";
    button.addEventListener('click', () => onAdjustBank?.({ effect: eff, delta }));
    return button;
  };

  const value = el("span", "bank-counter__value");
  value.setAttribute('aria-live', 'polite');
  value.append(el("strong", "bank-counter__total", String(total)), ` / ${BANK_MAX}`);

  counter.append(
    el("span", "bank-counter__label", "In the Bank"),
    makeButton(-1, "\u2212", "Remove 1 from the Bank", total <= 0),
    value,
    makeButton(1, "+", "Add 1 to the Bank", total >= BANK_MAX)
  );
  return counter;
}

function buildEffectCard(state, eff, onRemoveEffect, onAdjustBank) {
  const title = effectTitle(eff.type);
  const remaining = remainingEffectTurns(state, eff);
  const card = el("li", "effect-card");
  if (!eff.untilNextTurn && remaining <= 2) card.classList.add("is-warning");

  const icon = el("span", "effect-icon", effectIcon(eff.type));
  icon.setAttribute('aria-hidden', 'true');
  const content = el("div", "effect-content");
  const heading = el("div", "effect-heading");
  heading.append(
    el("span", "effect-title", title),
    el("span", "effect-remaining", `${remaining} turn${remaining === 1 ? "" : "s"} left`)
  );

  if (eff.type !== EFFECT_TYPES.BANK && typeof onRemoveEffect === "function") {
    const removeBtn = el("button", "effect-remove", "Remove");
    removeBtn.type = "button";
    removeBtn.setAttribute('aria-label', `Remove ${title}`);
    removeBtn.addEventListener('click', () => onRemoveEffect({ effect: eff, label: title }));
    heading.appendChild(removeBtn);
  }

  const desc = el("p", "effect-desc");
  setPlayerColoredText(desc, effectDescription(state, eff), state.players);

  const applies = el("p", "effect-applies");
  setPlayerColoredText(applies, effectAppliesTo(state, eff), state.players);

  content.append(heading, desc, applies);
  if (eff.type === EFFECT_TYPES.BANK) content.appendChild(buildBankCounter(eff, onAdjustBank));

  if (!eff.untilNextTurn) {
    const total = Math.max(1, Number(eff.totalTurns || eff.remainingTurns || 1));
    const pct = Math.max(0, Math.min(100, Math.round((remaining / total) * 100)));
    const bar = el("div", "effect-bar");
    const fill = el("span", "effect-bar-fill");
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    content.appendChild(bar);
  }

  card.append(icon, content);
  return card;
}

function fitStatusEffects(root, list) {
  const visibleCards = Array.from(list.children).slice(0, VISIBLE_EFFECT_COUNT);
  const updateHeight = () => {
    const top = visibleCards[0].getBoundingClientRect().top;
    const bottom = visibleCards.at(-1).getBoundingClientRect().bottom;
    if (bottom > top) {
      const visibleBottom = bottom - root.getBoundingClientRect().top + root.scrollTop;
      root.style.setProperty('--effects-visible-bottom', `${visibleBottom}px`);
    }
  };

  updateHeight();
  if (typeof ResizeObserver === 'function') {
    effectsListObserver = new ResizeObserver(updateHeight);
    visibleCards.forEach((card) => effectsListObserver.observe(card));
  }
}

function createStatusEffectsSignature(state) {
  const effects = Array.isArray(state?.effects)
    ? state.effects
      .filter(isActiveEffect)
      .map((effect) => ({
        id: effect?.id ?? null,
        type: effect?.type ?? null,
        remainingTurns: remainingEffectTurns(state, effect),
        totalTurns: effect?.totalTurns ?? 0,
        untilNextTurn: effect.untilNextTurn === true,
        bankTotal: effect.type === EFFECT_TYPES.BANK ? getBankTotal(effect) : null,
        sourceIndex: effect?.sourceIndex ?? null,
        targetIndex: effect?.targetIndex ?? null
      }))
    : [];

  const pendingSelection = isEffectSelectionActive(state)
    ? {
      type: state?.effectSelection?.pending?.type ?? null,
      sourceIndex: state?.effectSelection?.pending?.sourceIndex ?? null,
      targetIndex: state?.effectSelection?.pending?.targetIndex ?? null
    }
    : null;

  return JSON.stringify({
    effects,
    pendingSelection,
    players: (state?.players || []).map((player, index) => ({
      name: player?.name ?? '',
      color: ensurePlayerColor(player, index),
      shield: Boolean(player?.shield),
      skipNextTurn: Boolean(player?.skipNextTurn),
      extraLife: Boolean(player?.extraLife),
      dittoExtraTurn: Boolean(player?.dittoExtraTurn)
    }))
  });
}

export function renderStatusEffects(state, options = {}) {
  const { onRemoveEffect, onRemoveStatus, onAdjustBank } = options || {};

  const root = document.getElementById('status-effects');
  if (!root) return;
  const renderSignature = createStatusEffectsSignature(state);
  if (root.dataset.renderSignature === renderSignature && root.dataset.rendered === 'true') {
    return;
  }

  const effects = Array.isArray(state.effects) ? state.effects.filter(isActiveEffect) : [];

  const hasPendingPick = isEffectSelectionActive(state);
  const fragment = document.createDocumentFragment();
  const list = el("ul", "effects-list");
  const needsScroll = effects.length > VISIBLE_EFFECT_COUNT;

  if (hasPendingPick) {
    const type = state.effectSelection?.pending?.type;
    const effect = type ? ` for ${effectTitle(type)}` : '';
    fragment.appendChild(el("p", "effect-pending", `Pick a target${effect} from the player menu.`));
  }

  if (effects.length > 0) {
    effects.forEach(eff => list.appendChild(buildEffectCard(state, eff, onRemoveEffect, onAdjustBank)));
    fragment.appendChild(list);
  }

  // --- Player statuses (Shield / etc.) ---
  let anyStatuses = false;
  const statusWrap = el("div", "status-section");

  state.players.forEach((p, idx) => {
    const row = el("div", "status-row");

    const statusPlayer = el("span", "status-player player-name-token", `${p.name}:`);
    applyPlayerColor(statusPlayer, ensurePlayerColor(p, idx));
    row.appendChild(statusPlayer);

    let hasForPlayer = false;
    if (p.shield) {
      addChip(
        row,
        "\u{1F6E1} Shield",
        onRemoveStatus ? () => onRemoveStatus({ playerIndex: idx, key: "shield", label: "Shield" }) : null
      );
      hasForPlayer = true;
    }
    if (p.skipNextTurn) {
      addChip(
        row,
        "\u{23ED} Skip Next Turn",
        onRemoveStatus ? () => onRemoveStatus({ playerIndex: idx, key: "skipNextTurn", label: "Skip Next Turn" }) : null
      );
      hasForPlayer = true;
    }
    if (p.extraLife) {
      addChip(
        row,
        "\u2764\uFE0F Extra Life",
        onRemoveStatus ? () => onRemoveStatus({ playerIndex: idx, key: "extraLife", label: "Extra Life" }) : null
      );
      hasForPlayer = true;
    }
    if (p.dittoExtraTurn) {
      addChip(
        row,
        "\u{1F501} Hijacked Turn (draws twice)",
        onRemoveStatus ? () => onRemoveStatus({ playerIndex: idx, key: "dittoExtraTurn", label: "Hijacked Turn" }) : null
      );
      hasForPlayer = true;
    }

    if (hasForPlayer) {
      anyStatuses = true;
      statusWrap.appendChild(row);
    }
  });

  if (anyStatuses) {
    fragment.appendChild(el("div", "effects-section-title", "Player status"));
    fragment.appendChild(statusWrap);
  }

  const scrollTop = root.scrollTop;
  const focusedBankButton = root.contains(document.activeElement)
    ? document.activeElement.closest?.('.bank-counter__button')
    : null;
  const bankFocus = focusedBankButton && {
    effectId: focusedBankButton.closest('.bank-counter')?.dataset.effectId,
    delta: focusedBankButton.dataset.delta
  };
  effectsListObserver?.disconnect();
  effectsListObserver = undefined;
  root.classList.toggle('is-scrollable', needsScroll);
  if (needsScroll) root.setAttribute('tabindex', '0');
  else root.removeAttribute('tabindex');
  root.style.removeProperty('--effects-visible-bottom');
  root.replaceChildren(fragment);
  if (needsScroll) fitStatusEffects(root, list);
  root.scrollTop = scrollTop;
  if (bankFocus) {
    const counter = Array.from(root.querySelectorAll('.bank-counter'))
      .find((node) => node.dataset.effectId === bankFocus.effectId);
    const buttons = Array.from(counter?.querySelectorAll('.bank-counter__button') || []);
    const target = buttons.find((button) => button.dataset.delta === bankFocus.delta && !button.disabled)
      || buttons.find((button) => !button.disabled);
    target?.focus();
  }
  root.dataset.renderSignature = renderSignature;
  root.dataset.rendered = 'true';
}

import { createAwards } from './awards.js';
import { getLastHistoryEntry } from '../cardHistory.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { bindTap } from '../utils/tap.js';
import { applyPlayerColor } from '../utils/playerColors.js';
import { getCardDurationLabel, getCardOutcomeLabel, getCardPopupToolLabel } from '../utils/cardDisplay.js';

const IDS = {
  modal: 'card-action-modal',
  panel: '.modal__panel',
  badges: '#card-action-badges',
  title: '#card-action-title',
  message: '#card-action-message',
  actions: '#card-action-actions',
  tool: '#card-action-tool',
  closeTop: '#card-action-close-top',
  closeBottom: '#card-action-close-bottom'
};

let initialized = false;
let returnFocusEl = null;
let closeHandler = null;
let actionHandler = null;
let actionButtonUnbinds = [];
let countdownInterval = null;
let dismissible = true;
const deferredDialogs = [];
const VALID_VARIANTS = new Set(['normal', 'ditto', 'ditto-hijack', 'penalty', 'choice', 'savior', 'boss']);
const VALID_ACTION_VARIANTS = new Set(['primary', 'secondary', 'danger']);
const VARIANT_CATEGORIES = { ditto: 'Ditto', 'ditto-hijack': 'Ditto', penalty: 'Penalty', savior: 'Savior' };

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeMessage(title, message) {
  const safeTitle = String(title || '').trim();
  const safeMessage = String(message || '').trim();
  if (!safeTitle || !safeMessage) return safeMessage;

  const prefixedTitle = new RegExp(`^${escapeRegExp(safeTitle)}\\s*[-:]\\s*`, 'i');
  const normalized = safeMessage.replace(prefixedTitle, '').trim();
  return normalized || safeMessage;
}

function resolveVariant(variant) {
  const normalized = String(variant || '').trim().toLowerCase();
  return VALID_VARIANTS.has(normalized) ? normalized : 'normal';
}

function resolveActionVariant(variant) {
  const normalized = String(variant || '').trim().toLowerCase();
  return VALID_ACTION_VARIANTS.has(normalized) ? normalized : 'primary';
}

function normalizeActions(actions) {
  if (!Array.isArray(actions)) return [];

  return actions
    .map((action, index) => {
      if (!action || typeof action !== 'object') return null;

      const id = String(action.id ?? `action_${index + 1}`).trim();
      const label = String(action.label ?? '').trim();
      if (!id || !label) return null;

      return {
        id,
        label,
        variant: resolveActionVariant(action.variant),
        playerColor: String(action.playerColor || '').trim(),
        handPreview: action.handPreview,
        closeOnSelect: action.closeOnSelect !== false
      };
    })
    .filter(Boolean);
}

function refs() {
  const modal = document.getElementById(IDS.modal);
  if (!modal) return {};

  return {
    modal,
    panel: modal.querySelector(IDS.panel),
    badgesEl: modal.querySelector(IDS.badges),
    titleEl: modal.querySelector(IDS.title),
    messageEl: modal.querySelector(IDS.message),
    actionsEl: modal.querySelector(IDS.actions),
    toolEl: modal.querySelector(IDS.tool),
    closeTopEl: modal.querySelector(IDS.closeTop),
    closeBottomEl: modal.querySelector(IDS.closeBottom)
  };
}

function addTextElement(parent, tag, className, value) {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = value;
  parent.appendChild(element);
  return element;
}

function renderBadges(badgesEl, category, duration) {
  if (!badgesEl) return;
  badgesEl.replaceChildren();
  if (category) addTextElement(badgesEl, 'span', 'card-action__badge', category);
  const durationLabel = getCardDurationLabel(duration);
  if (durationLabel) addTextElement(badgesEl, 'span', 'card-action__badge card-action__badge--duration', durationLabel);
}

function renderCardMessage(messageEl, card, fallbackMessage, hasActions = false) {
  const { setup, note } = card || {};
  // Rows marked `choice` repeat a choice button, so hide them while the buttons are shown.
  const outcomes = hasActions ? card?.outcomes?.filter(outcome => !outcome.choice) : card?.outcomes;
  const steps = (Array.isArray(setup) ? setup : [setup]).filter(Boolean);
  const structured = Boolean(steps.length || outcomes?.length || note);
  messageEl.classList.toggle('card-action__message--structured', structured);
  messageEl.replaceChildren();

  if (!structured) {
    messageEl.textContent = fallbackMessage;
    return false;
  }

  if (steps.length > 1) {
    const list = addTextElement(messageEl, 'ol', 'card-action__steps', '');
    steps.forEach(step => addTextElement(list, 'li', '', step));
  } else if (steps.length || card.instruction) {
    addTextElement(messageEl, 'p', 'card-action__setup', steps[0] || card.instruction);
  }

  if (outcomes?.length) {
    const conditional = outcomes.some(outcome => outcome.condition);
    const list = addTextElement(messageEl, conditional ? 'dl' : 'ul', 'card-action__outcomes', '');
    for (const outcome of outcomes) {
      const row = addTextElement(list, conditional ? 'div' : 'li', 'card-action__outcome', '');
      if (conditional) addTextElement(row, 'dt', '', outcome.condition || '');
      const chip = addTextElement(row, conditional ? 'dd' : 'span', 'card-action__outcome-chip', getCardOutcomeLabel(outcome));
      if (outcome.kind) chip.dataset.kind = outcome.kind;
    }
  }

  if (note) addTextElement(messageEl, 'p', 'card-action__note', note);
  if (card.awards) {
    const awards = createAwards(card.awards, 'fight');
    if (awards.childNodes.length) {
      addTextElement(messageEl, 'h3', 'awards-heading', 'Fight awards');
      messageEl.appendChild(awards);
    }
  }
  return true;
}

function renderToolButton(toolEl, tool) {
  if (!toolEl) return;
  const label = getCardPopupToolLabel(tool);
  const toggle = label && document.getElementById(`${tool}-toggle`);
  toolEl.hidden = !toggle || toggle.disabled;
  toolEl.dataset.toolToggle = toolEl.hidden ? '' : toggle.id;
  toolEl.textContent = toolEl.hidden ? '' : `Open ${label}`;
  const controls = !toolEl.hidden && toggle.getAttribute('aria-controls');
  if (controls) toolEl.setAttribute('aria-controls', controls);
  else toolEl.removeAttribute('aria-controls');
}

function isOpen(modal) {
  return Boolean(modal?.classList.contains('is-open'));
}

function shouldRestoreFocus(element) {
  if (!(element instanceof HTMLElement)) return false;
  return !element.matches('.card, .penalty-deck');
}

function setOpen(modal, open) {
  if (!modal) return;
  const currentlyOpen = isOpen(modal);
  if (currentlyOpen === open) return;

  modal.classList.toggle('is-open', open);
  modal.setAttribute('aria-hidden', open ? 'false' : 'true');

  if (open) lockModalScroll();
  else unlockModalScroll();
}

function clearActionButtons(actionsEl) {
  actionButtonUnbinds.forEach(unbind => {
    try {
      if (typeof unbind === 'function') unbind();
    } catch (err) {
      console.error('Card action modal button cleanup failed.', err);
    }
  });
  actionButtonUnbinds = [];

  if (actionsEl) actionsEl.innerHTML = '';
}

function toggleActionButtonsDisabled(actionsEl, disabled) {
  if (!actionsEl) return;
  actionsEl.querySelectorAll('button').forEach((btn) => {
    btn.disabled = disabled;
  });
}

function closeModal(restoreFocus = true) {
  const { modal, actionsEl } = refs();
  if (!modal || !isOpen(modal)) return;

  clearInterval(countdownInterval);
  countdownInterval = null;

  const activeEl = document.activeElement;
  if (activeEl instanceof HTMLElement && modal.contains(activeEl)) {
    activeEl.blur();
  }

  setOpen(modal, false);

  if (restoreFocus && shouldRestoreFocus(returnFocusEl)) {
    returnFocusEl.focus();
  } else if (returnFocusEl instanceof HTMLElement) {
    returnFocusEl.blur();
  }

  clearActionButtons(actionsEl);

  const handler = closeHandler;
  returnFocusEl = null;
  closeHandler = null;
  actionHandler = null;
  dismissible = true;
  if (typeof handler === 'function') {
    try {
      handler();
    } catch (err) {
      console.error('Card action modal close handler failed.', err);
    }
  }

  if (!isOpen(modal) && deferredDialogs.length > 0) {
    showCardActionModal(deferredDialogs.shift());
  }
}

export function initCardActionModal() {
  if (initialized) return;

  const { modal, toolEl } = refs();
  if (!modal) return;
  bindTap(toolEl, () => {
    const toggle = document.getElementById(toolEl.dataset.toolToggle);
    if (!isOpen(modal) || toolEl.hidden || !toggle || toggle.disabled) return;
    closeModal(true);
    toggle.click();
  });

  modal.addEventListener('click', (e) => {
    const target = e.target;
    if (!dismissible) return;
    if (target && target.closest && target.closest('[data-close-card-action]')) {
      closeModal(true);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen(modal) && dismissible) {
      closeModal(true);
    }
  });

  initialized = true;
}

export function showCardActionModal(options = {}) {
  initCardActionModal();

  const {
    modal,
    panel,
    badgesEl,
    titleEl,
    messageEl,
    actionsEl,
    toolEl,
    closeTopEl,
    closeBottomEl
  } = refs();
  if (!modal || !panel || !messageEl || !actionsEl) return;

  if (options.deferIfOpen && isOpen(modal)) {
    deferredDialogs.push(options);
    return;
  }

  const {
    title = 'Card Action',
    message = '',
    fallbackMessage = 'Check Card History for details.',
    category,
    duration,
    card,
    variant = 'normal',
    dismissible: canDismiss = true,
    actions = [],
    countdownSeconds = 0,
    closeLabel = 'Close',
    onClose = null,
    onAction = null
  } = options;

  const safeTitle = String(title || '').trim() || 'Card Action';
  const fallback = String(fallbackMessage || '').trim();
  const fromHistory = getLastHistoryEntry();
  const resolvedMessage = String(message || fromHistory || fallback).trim();
  const finalMessage = normalizeMessage(safeTitle, resolvedMessage);
  const finalVariant = resolveVariant(variant);
  const normalizedActions = normalizeActions(actions);
  const safeCloseLabel = String(closeLabel || 'Close').trim() || 'Close';

  clearInterval(countdownInterval);
  countdownInterval = null;

  if (titleEl) titleEl.textContent = safeTitle;
  modal.dataset.variant = finalVariant;
  renderBadges(badgesEl, category || VARIANT_CATEGORIES[finalVariant], duration ?? card?.duration);
  const structured = renderCardMessage(messageEl, card, finalMessage || fallback, normalizedActions.length > 0);
  renderToolButton(toolEl, canDismiss && card?.tool);

  dismissible = Boolean(canDismiss);
  closeHandler = typeof onClose === 'function' ? onClose : null;
  actionHandler = typeof onAction === 'function' ? onAction : null;

  const showCloseButtons = dismissible;
  [closeTopEl, closeBottomEl].forEach((btn) => {
    if (!btn) return;
    btn.hidden = !showCloseButtons;
    btn.disabled = !showCloseButtons;
  });
  if (closeBottomEl) closeBottomEl.textContent = safeCloseLabel;

  clearActionButtons(actionsEl);
  actionsEl.classList.toggle('card-action__actions--hands', normalizedActions.some(action => action.handPreview?.length));
  if (normalizedActions.length > 0) {
    actionsEl.hidden = false;

    normalizedActions.forEach((action, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'card-action__button card-action__button--option';
      button.dataset.variant = action.variant;
      button.dataset.actionId = action.id;
      if (action.handPreview?.length) {
        addTextElement(button, 'span', 'card-action__hand-label', action.label);
        const hand = addTextElement(button, 'span', 'card-action__hand-preview', '');
        for (const card of action.handPreview) {
          const preview = addTextElement(hand, 'span', 'card card-action__hand-card', card.label);
          preview.dataset.kind = card.kind;
        }
      } else if (action.playerColor) {
        button.classList.add('card-action__button--player');
        applyPlayerColor(button, action.playerColor);

        const label = document.createElement('span');
        label.className = 'player-name-token';
        applyPlayerColor(label, action.playerColor);
        label.textContent = action.label;
        button.appendChild(label);
      } else {
        button.textContent = action.label;
      }
      actionsEl.appendChild(button);

      const unbind = bindTap(button, async () => {
        if (button.disabled) return;

        toggleActionButtonsDisabled(actionsEl, true);

        let keepOpen = false;
        try {
          if (typeof actionHandler === 'function') {
            const result = await actionHandler(action, index);
            if (result === false) keepOpen = true;
          }
        } catch (err) {
          keepOpen = true;
          console.error('Card action modal option handler failed.', err);
        }

        if (!actionsEl.contains(button)) return;

        if (keepOpen || action.closeOnSelect === false) {
          toggleActionButtonsDisabled(actionsEl, false);
          return;
        }

        closeModal(false);
      });

      actionButtonUnbinds.push(unbind);
    });
  } else {
    actionsEl.hidden = true;
  }

  if (countdownSeconds > 0) {
    const deadline = Date.now() + countdownSeconds * 1000;
    const status = structured ? addTextElement(messageEl, 'p', 'card-action__countdown', '') : messageEl;
    const updateCountdown = () => {
      const secondsLeft = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const time = secondsLeft > 0 ? `${secondsLeft}s remaining.` : "Time's up!";
      status.textContent = structured ? time : secondsLeft > 0
        ? `${finalMessage} ${time}`
        : `${time} ${finalMessage}`;
      if (secondsLeft === 0) {
        clearInterval(countdownInterval);
        countdownInterval = null;
        actionsEl.hidden = normalizedActions.length === 0;
      }
    };

    actionsEl.hidden = true;
    countdownInterval = setInterval(updateCountdown, 1000);
    updateCountdown();
  }

  const activeEl = document.activeElement;
  if (activeEl instanceof HTMLElement && !modal.contains(activeEl)) {
    returnFocusEl = activeEl;
  } else if (!returnFocusEl || (returnFocusEl instanceof HTMLElement && modal.contains(returnFocusEl))) {
    returnFocusEl = null;
  }
  setOpen(modal, true);
  panel.focus();
}

export function closeCardActionModal() {
  closeModal(true);
}

export function isCardActionModalOpen() {
  return isOpen(refs().modal);
}

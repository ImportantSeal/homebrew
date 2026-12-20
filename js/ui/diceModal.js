// js/ui/diceModal.js
import { addHistoryEntry } from '../cardHistory.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';
import { bindTap } from '../utils/tap.js';
import {
  clampInt,
  currentPlayerName,
  formatNotation,
  formatSignedInt,
  randomDieValues
} from './diceModalHelpers.js';
import { createDiceTray } from './diceModalRuntime.js';

const SKIN_KEY = 'homebrew.diceSkin';

function initDiceSkins(modal, tray) {
  const options = Array.from(modal.querySelectorAll('.dice-skin'));
  try {
    const saved = window.localStorage.getItem(SKIN_KEY);
    const match = options.find(option => option.value === saved);
    if (match) match.checked = true;
  } catch {
    // Storage can be disabled. The selection still works for this page.
  }

  function applySkin() {
    const selected = options.find(option => option.checked);
    if (!selected) return;
    const style = window.getComputedStyle(selected);
    tray.setSkin({
      name: selected.value,
      color: style.getPropertyValue('--dice-color').trim(),
      ink: style.getPropertyValue('--dice-ink').trim()
    });
  }

  options.forEach(option => {
    option.addEventListener('change', () => {
      applySkin();
      try {
        window.localStorage.setItem(SKIN_KEY, option.value);
      } catch {
        // Keep the current selection even if it cannot be saved.
      }
    });
  });
  return applySkin;
}

function resolveReturnFocus(toggleBtn) {
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    return active;
  }
  return toggleBtn;
}

export function initDiceModal({ state, rng } = {}) {
  if (!state || typeof state !== 'object') return;

  const toggleBtn = document.getElementById('dice-toggle');
  const modal = document.getElementById('dice-modal');
  if (!toggleBtn || !modal) return;

  const panel = modal.querySelector('.modal__panel');
  const backBtn = modal.querySelector('[data-back-menu]');

  const sidesSelect = document.getElementById('dice-sides');
  const qtyInput = document.getElementById('dice-qty');
  const modInput = document.getElementById('dice-mod');
  const rollBtn = document.getElementById('dice-roll');
  const resultEl = document.getElementById('dice-result');
  const trayEl = document.getElementById('dice-box');

  const quickButtons = Array.from(document.querySelectorAll('.dice-chip'));
  const tray = createDiceTray(trayEl);
  const applySkin = initDiceSkins(modal, tray);
  const isDiceModalOpen = () => modal.classList.contains('is-open');
  let returnFocusEl = null;
  let rollToken = 0;

  function setRollingUI(on) {
    if (rollBtn) rollBtn.disabled = on;
    if (resultEl && on) resultEl.textContent = 'Rolling...';
  }

  function resetDiceUI() {
    if (rollBtn) rollBtn.disabled = false;
    if (resultEl) resultEl.textContent = '-';
  }

  const open = () => {
    if (isDiceModalOpen()) return;

    returnFocusEl = resolveReturnFocus(toggleBtn);
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    toggleBtn.setAttribute('aria-expanded', 'true');
    lockModalScroll();
    resetDiceUI();
    applySkin();
    if (!tray.open() && resultEl) {
      resultEl.textContent = '3D dice unavailable. Rolling uses fallback.';
    }
    panel?.focus?.();
  };

  const close = ({ restoreFocus = true } = {}) => {
    if (!isDiceModalOpen()) return;

    // Invalidate any in-flight roll so it can't overwrite UI later.
    rollToken++;

    tray.clear();
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    toggleBtn.setAttribute('aria-expanded', 'false');
    unlockModalScroll();
    const focusTarget = restoreFocus ? (returnFocusEl || toggleBtn) : null;
    returnFocusEl = null;
    focusTarget?.focus?.();

    resetDiceUI();
  };

  bindTap(toggleBtn, () => {
    if (isDiceModalOpen()) close();
    else open();
  });

  bindTap(backBtn, () => {
    close({ restoreFocus: false });
    openGameMenu();
  });

  // Close via backdrop or X.
  modal.addEventListener('click', (e) => {
    const target = e.target;
    if (target && target.closest && target.closest('[data-close]')) {
      close();
    }
  });

  // Close via ESC.
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal.classList.contains('is-open')) {
      close();
    }
  });

  function resizeTray() {
    if (isDiceModalOpen()) tray.resize();
  }

  window.addEventListener('resize', resizeTray);
  document.addEventListener('fullscreenchange', resizeTray);
  if (trayEl && typeof ResizeObserver !== 'undefined') {
    new ResizeObserver(resizeTray).observe(trayEl);
  }

  async function performRoll(sides, qty, modifier = 0) {
    const localToken = ++rollToken;
    if (!isDiceModalOpen()) return;

    setRollingUI(true);

    const safeModifier = clampInt(modifier, -50, 50, 0);
    const notation = formatNotation(qty, sides, safeModifier);
    // Keep manual rolls independent of the card sequence recorded for turn undo.
    const values = randomDieValues(sides, qty, rng);
    let animated = false;
    try {
      animated = await tray.roll(sides, values);
    } catch (error) {
      console.warn('Dice animation unavailable.', error);
    }
    if (!isDiceModalOpen() || localToken !== rollToken) return;
    setRollingUI(false);

    const baseSum = values.reduce((a, b) => a + b, 0);
    const sum = baseSum + safeModifier;
    const detail = values.length ? ` (${values.join(', ')})` : '';
    const breakdown = safeModifier === 0
      ? ''
      : ` [${baseSum}${formatSignedInt(safeModifier)}=${sum}]`;
    const fallbackLabel = animated ? '' : ' [fallback]';

    addHistoryEntry(state, `Dice: ${currentPlayerName(state)} rolled ${notation}: ${sum}${detail}${breakdown}${fallbackLabel}`);

    if (resultEl) {
      resultEl.textContent = `${notation} -> ${sum}${detail}${breakdown}${fallbackLabel}`;
    }
  }

  // Main Roll button.
  bindTap(rollBtn, async (e) => {
    e.stopPropagation();

    if (!isDiceModalOpen()) return;

    const sides = clampInt(sidesSelect?.value, 2, 100, 20);
    const qty = clampInt(qtyInput?.value, 1, 20, 1);
    const modifier = clampInt(modInput?.value, -50, 50, 0);
    if (modInput) modInput.value = String(modifier);

    await performRoll(sides, qty, modifier);
  });

  // Quick buttons: one click = roll.
  quickButtons.forEach((btn) => {
    bindTap(btn, async (e) => {
      e.stopPropagation();

      if (!isDiceModalOpen()) return;

      const sides = clampInt(btn.dataset.sides, 2, 100, 20);
      const qty = clampInt(btn.dataset.qty, 1, 20, 1);
      const modifier = clampInt(modInput?.value, -50, 50, 0);

      // Sync UI fields so user sees what's rolling.
      if (sidesSelect) sidesSelect.value = String(sides);
      if (qtyInput) qtyInput.value = String(qty);
      if (modInput) modInput.value = String(modifier);

      await performRoll(sides, qty, modifier);
    });
  });
}

import { Wheel } from '../spin-wheel-esm.js';
import { addHistoryEntry } from '../cardHistory.js';
import { resolveRng } from '../utils/rng.js';
import { bindTap } from '../utils/tap.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';

const IDS = {
  toggle: 'spin-wheel-toggle',
  modal: 'spin-wheel-modal',
  box: 'spin-wheel-box',
  spin: 'spin-wheel-spin',
  result: 'spin-wheel-result',
  panel: '.modal__panel'
};

const SPIN_DURATION_MS = 3600;
const SPIN_REVOLUTIONS = 5;

const WHEEL_RESULTS = [
  { label: 'Water', backgroundColor: '#C7F9FF', labelColor: '#06121A' },
  { label: 'Drink 2', backgroundColor: '#FCA5A5', labelColor: '#1F0507' },
  { label: 'Give 2', backgroundColor: '#DBF4FF', labelColor: '#062033' },
  { label: 'Drink 3', backgroundColor: '#F87171', labelColor: '#270407' },
  { label: 'Give 3', backgroundColor: '#BAE6FD', labelColor: '#062033' },
  { label: 'Shot', backgroundColor: '#450A0A', labelColor: '#FFE4E6' },
  { label: 'Give 4', backgroundColor: '#7DD3FC', labelColor: '#062033' },
  { label: 'Drink 4', backgroundColor: '#DC2626', labelColor: '#FFF6F6' },
  { label: 'Give 5', backgroundColor: '#38BDF8', labelColor: '#041B2A' },
  { label: 'Drink 5', backgroundColor: '#B91C1C', labelColor: '#FFF6F6' },
  { label: 'Give 6', backgroundColor: '#0369A1', labelColor: '#F0F9FF' },
  { label: 'Drink 6', backgroundColor: '#7F1D1D', labelColor: '#FFF6F6' }
];

const BOMBUR_RESULTS = [
  { label: 'Shot', backgroundColor: '#aa1022', labelColor: '#fff2d6' },
  { label: 'Drink 6', backgroundColor: '#49091c', labelColor: '#ffcb91' },
  { label: 'Safe', backgroundColor: '#123d36', labelColor: '#acffcf' },
  { label: 'Shotgun', backgroundColor: '#aa1022', labelColor: '#fff2d6' },
  { label: 'Drink 6', backgroundColor: '#49091c', labelColor: '#ffcb91' },
  { label: 'Shot + Shotgun', backgroundColor: '#160810', labelColor: '#ff7853' }
];

let activeResults = WHEEL_RESULTS;
let initialized = false;
let returnFocusEl = null;
let wheel = null;
let isSpinning = false;
let pendingIndex = null;

function refs() {
  const modal = document.getElementById(IDS.modal);
  return {
    toggleBtn: document.getElementById(IDS.toggle),
    modal,
    tabs: modal?.querySelectorAll('[data-wheel]') || [],
    panel: modal?.querySelector(IDS.panel) || null,
    backBtn: modal?.querySelector('[data-back-menu]') || null,
    box: document.getElementById(IDS.box),
    spinBtn: document.getElementById(IDS.spin),
    result: document.getElementById(IDS.result)
  };
}

function isModalOpen(modal) {
  return Boolean(modal?.classList.contains('is-open'));
}

function setResult(text) {
  const { result } = refs();
  if (result) result.textContent = text;
}

function setSpinning(spinning) {
  isSpinning = Boolean(spinning);
  const { spinBtn, tabs } = refs();
  for (const tab of tabs) tab.disabled = isSpinning;
  if (spinBtn) spinBtn.disabled = isSpinning;
}

function randomIndex(length, rng) {
  if (!Number.isInteger(length) || length <= 0) return -1;
  const next = resolveRng(rng).nextFloat();
  const safeNext = Number.isFinite(next) ? Math.min(Math.max(next, 0), 1 - Number.EPSILON) : 0;
  return Math.floor(safeNext * length);
}

function readWheelAppearance(box) {
  if (activeResults === BOMBUR_RESULTS) {
    return {
      items: BOMBUR_RESULTS,
      itemLabelFont: 'Impact, Arial Black, sans-serif',
      itemLabelStrokeWidth: 0,
      lineColor: '#ed5536',
      borderColor: '#ff9255'
    };
  }
  const styles = window.getComputedStyle(box);
  const colors = styles.getPropertyValue('--wheel-segment-colors').trim().split(/\s*,\s*/);
  const ink = styles.getPropertyValue('--wheel-segment-ink').trim();

  return {
    items: activeResults.map((result, index) => colors[index] ? {
      label: result.label,
      backgroundColor: colors[index],
      labelColor: ink || result.labelColor
    } : result),
    itemLabelFont: ink ? styles.getPropertyValue('--font-display').trim() : 'Montserrat, Plus Jakarta Sans, Arial, sans-serif',
    itemLabelStrokeWidth: ink ? 0 : 1,
    lineColor: 'rgba(7, 10, 20, 0.58)',
    borderColor: 'rgba(255, 255, 255, 0.82)'
  };
}

function createWheelProps(state, appearance) {
  return {
    ...appearance,
    itemLabelFontSizeMax: 28,
    itemLabelRadius: 0.84,
    itemLabelRadiusMax: 0.34,
    itemLabelStrokeColor: 'rgba(255, 255, 255, 0.55)',
    lineWidth: 1.5,
    borderWidth: 2,
    radius: 0.94,
    isInteractive: false,
    pointerAngle: 0,
    onRest: () => {
      if (pendingIndex === null) return;
      const label = activeResults[pendingIndex].label;
      const bombur = activeResults === BOMBUR_RESULTS;
      const result = bombur ? `Everyone: ${label}` : label;
      pendingIndex = null;
      setSpinning(false);
      setResult(result);
      addHistoryEntry(state, `${bombur ? 'Wheel of Bombur' : 'Spin Wheel'}: ${result}`);
    }
  };
}

function ensureWheel(state) {
  const { box } = refs();
  if (!box) return null;

  if (!wheel) {
    wheel = new Wheel(box, createWheelProps(state, readWheelAppearance(box)));
  }

  wheel.resize();
  return wheel;
}

function selectWheel(state, mode) {
  const { modal, box, tabs } = refs();
  modal.dataset.wheelMode = mode;
  activeResults = mode === 'bombur' ? BOMBUR_RESULTS : WHEEL_RESULTS;
  for (const tab of tabs) tab.setAttribute('aria-pressed', String(tab.dataset.wheel === mode));
  setResult(mode === 'bombur' ? 'One spin for everyone' : 'Ready');
  if (wheel && box) Object.assign(wheel, readWheelAppearance(box));
  ensureWheel(state);
}

function openModal(state, mode = 'classic') {
  const { modal, panel, toggleBtn } = refs();
  if (!modal || !toggleBtn || isModalOpen(modal)) return;

  returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  toggleBtn.setAttribute('aria-expanded', 'true');
  lockModalScroll();
  setSpinning(false);
  selectWheel(state, mode);
  panel?.focus?.();
}

function closeModal(restoreFocus = true) {
  const { modal, toggleBtn } = refs();
  if (!modal || !isModalOpen(modal)) return;

  wheel?.stop?.();
  pendingIndex = null;
  setSpinning(false);
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  toggleBtn?.setAttribute('aria-expanded', 'false');
  unlockModalScroll();

  if (restoreFocus) {
    (returnFocusEl || toggleBtn)?.focus?.();
  }
  returnFocusEl = null;
}

function spin(state) {
  const activeWheel = ensureWheel(state);
  if (!activeWheel || isSpinning) return;

  const index = randomIndex(activeResults.length, state?.rng);
  if (index < 0) return;

  pendingIndex = index;
  setSpinning(true);
  setResult('Spinning...');
  activeWheel.spinToItem(index, SPIN_DURATION_MS, true, SPIN_REVOLUTIONS, 1);
}

export function initSpinWheelModal({ state } = {}) {
  if (!state || typeof state !== 'object') return;
  if (initialized) return;

  const { modal, toggleBtn, backBtn, spinBtn, tabs } = refs();
  if (!modal || !toggleBtn) return;

  for (const tab of tabs) {
    bindTap(tab, () => {
      if (isSpinning) return;
      const mode = tab.dataset.wheel;
      if (!isModalOpen(modal)) openModal(state, mode);
      else if (tab.getAttribute('aria-pressed') !== 'true') selectWheel(state, mode);
    });
  }

  bindTap(toggleBtn, () => {
    if (isModalOpen(modal)) closeModal(true);
    else openModal(state);
  });

  bindTap(backBtn, () => {
    closeModal(false);
    openGameMenu();
  });

  bindTap(spinBtn, () => {
    spin(state);
  });

  modal.addEventListener('click', (event) => {
    const target = event.target;
    if (target && target.closest && target.closest('[data-close-spin-wheel]')) {
      closeModal(true);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isModalOpen(modal)) {
      closeModal(true);
    }
  });

  initialized = true;
}

import { randomFromArray } from '../utils/random.js';
import { bindTap } from '../utils/tap.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';

export function initRouletteModal({ playClick, playShot } = {}) {
  const modal = document.getElementById('roulette-modal');
  const toggle = document.getElementById('roulette-toggle');
  if (!modal || !toggle) return;

  const settingsToggle = document.getElementById('settings-toggle');
  const stage = modal.querySelector('.roulette-stage');
  const drum = modal.querySelector('.roulette-cylinder__drum');
  const chambers = Array.from(drum.querySelectorAll('.roulette-chamber'));
  const trigger = document.getElementById('roulette-trigger');
  const replay = document.getElementById('roulette-replay');
  const status = document.getElementById('roulette-status');

  let currentChamber = 0;
  let loadedChamber;

  function isOpen() {
    return modal.classList.contains('is-open');
  }

  function startRound() {
    if (!isOpen()) return;
    currentChamber = 0;
    loadedChamber = randomFromArray(chambers);
    delete stage.dataset.outcome;
    drum.style.removeProperty('--roulette-turn');
    chambers.forEach((chamber) => chamber.classList.remove('is-empty', 'is-fired'));
    status.textContent = `Chamber 1 of ${chambers.length}.`;
    trigger.disabled = false;
    replay.hidden = true;
    trigger.focus();
  }

  function pullTrigger() {
    if (!isOpen() || trigger.disabled) return;

    const chamber = chambers[currentChamber];
    if (chamber === loadedChamber) {
      chamber.classList.add('is-fired');
      stage.dataset.outcome = 'fired';
      status.textContent = 'Bang! You got hit.';
      trigger.disabled = true;
      replay.hidden = false;
      replay.focus();
      playShot?.();
      return;
    }

    chamber.classList.add('is-empty');
    currentChamber += 1;
    drum.style.setProperty('--roulette-turn', `${currentChamber * -360 / chambers.length}deg`);
    status.textContent = `Click. Chamber ${currentChamber + 1} of ${chambers.length}.`;
    playClick?.();
  }

  function open() {
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    lockModalScroll();
    startRound();
  }

  function close({ backToTools = false } = {}) {
    if (!isOpen()) return;

    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    unlockModalScroll();

    if (backToTools && openGameMenu({ focusPanel: false })) {
      toggle.focus();
    } else {
      (settingsToggle || toggle).focus();
    }
  }

  bindTap(toggle, () => {
    if (isOpen()) close();
    else open();
  });
  bindTap(modal.querySelector('[data-back-menu]'), () => close({ backToTools: true }));
  bindTap(trigger, pullTrigger);
  bindTap(replay, startRound);

  modal.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-roulette]')) close();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') close();
  });
}

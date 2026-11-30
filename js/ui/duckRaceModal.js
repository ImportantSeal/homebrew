import { systemRng } from '../utils/rng.js';
import { bindTap } from '../utils/tap.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';

function advanceRace(ducks, remaining) {
  while (remaining > 0) {
    let step = remaining;
    for (const duck of ducks) {
      if (duck.paceLeft <= 0) {
        duck.speed = (0.0175 + systemRng.nextFloat() * 0.145) * duck.speedMultiplier;
        duck.paceLeft = 0.32 + systemRng.nextFloat() * 0.57;
      }
      step = Math.min(step, duck.paceLeft);
    }

    // Resolve the first crossing even if several ducks reach the line in one frame.
    let winner = null;
    for (const duck of ducks) {
      const timeToFinish = (1 - duck.position) / duck.speed;
      if (timeToFinish <= step && (!winner || timeToFinish < step)) {
        winner = duck;
        step = timeToFinish;
      }
    }

    for (const duck of ducks) {
      duck.position += duck.speed * step;
      duck.paceLeft -= step;
    }
    if (winner) {
      winner.position = 1;
      return winner;
    }
    remaining -= step;
  }
  return null;
}

export function initDuckRaceModal() {
  const modal = document.getElementById('duck-race-modal');
  const toggle = document.getElementById('duck-race-toggle');
  if (!modal || !toggle) return;

  const panel = modal.querySelector('.modal__panel');
  const lanes = modal.querySelector('.duck-race-lanes');
  const start = document.getElementById('duck-race-start');
  const status = document.getElementById('duck-race-status');
  const winnerDialog = document.getElementById('duck-race-winner');
  const winnerName = document.getElementById('duck-race-winner-name');
  const settingsToggle = document.getElementById('settings-toggle');
  const ducks = Array.from(lanes.querySelectorAll('.duck-race-lane'), (lane) => ({
    lane,
    name: lane.querySelector('.duck-race-name').textContent,
    runner: lane.querySelector('.duck-race-runner'),
    speedMultiplier: Number(lane.dataset.speedMultiplier ?? 1),
    position: 0,
    speed: 0,
    paceLeft: 0
  }));
  let frameId = null;
  let lastFrame = 0;

  function isOpen() {
    return modal.classList.contains('is-open');
  }

  function renderPositions() {
    for (const duck of ducks) {
      duck.runner.style.transform = `translateX(${duck.position * 100}%)`;
    }
  }

  function resetRace() {
    for (const duck of ducks) {
      duck.position = 0;
      duck.paceLeft = 0;
      duck.lane.classList.remove('is-winner');
    }
    renderPositions();
  }

  function stopRace() {
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    delete lanes.dataset.racing;
    start.disabled = false;
  }

  function frame(now) {
    const elapsed = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const winner = advanceRace(ducks, elapsed);
    renderPositions();

    if (winner) {
      stopRace();
      winner.lane.classList.add('is-winner');
      winnerName.textContent = winner.name;
      status.textContent = `${winner.name} wins!`;
      start.textContent = 'Race again';
      winnerDialog.showModal();
      return;
    }
    frameId = requestAnimationFrame(frame);
  }

  function startRace() {
    if (!isOpen() || frameId !== null || winnerDialog.open) return;
    resetRace();
    lanes.dataset.racing = 'true';
    status.textContent = 'Racing…';
    panel.focus();
    start.disabled = true;
    lastFrame = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  function open() {
    resetRace();
    start.textContent = 'Start race';
    status.textContent = 'Ready';
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    toggle.setAttribute('aria-expanded', 'true');
    lockModalScroll();
    start.focus();
  }

  function close() {
    stopRace();
    if (winnerDialog.open) winnerDialog.close();
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    toggle.setAttribute('aria-expanded', 'false');
    unlockModalScroll();
  }

  function closeAndRestoreFocus() {
    close();
    (settingsToggle || toggle).focus();
  }

  bindTap(toggle, () => {
    if (isOpen()) closeAndRestoreFocus();
    else open();
  });
  bindTap(modal.querySelector('[data-back-menu]'), () => {
    close();
    openGameMenu();
  });
  bindTap(start, startRace);
  bindTap(winnerDialog.querySelector('button'), () => winnerDialog.close());

  modal.addEventListener('click', (event) => {
    if (event.target.closest('[data-close-duck-race]')) closeAndRestoreFocus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && isOpen() && !winnerDialog.open) closeAndRestoreFocus();
  });
  winnerDialog.addEventListener('close', () => {
    if (isOpen() && !winnerDialog.open && !start.disabled) start.focus();
  });
}

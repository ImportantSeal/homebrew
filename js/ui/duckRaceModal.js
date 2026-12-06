import { systemRng } from '../utils/rng.js';
import { createBag } from '../utils/random.js';
import { bindTap } from '../utils/tap.js';
import { getPlayerColorByIndex } from '../utils/playerColors.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';
import { DUCK_RACE_HATS } from './duckRaceHats.js';

function makeDuck(lane, speedMultiplier = 1) {
  return {
    lane,
    name: lane.querySelector('.duck-race-name').textContent,
    runner: lane.querySelector('.duck-race-runner'),
    speedMultiplier,
    position: 0,
    speed: 0,
    paceLeft: 0
  };
}

function advanceRace(ducks, finishOrder, remaining, frameEnd) {
  while (remaining > 0 && finishOrder.length < ducks.length) {
    let step = remaining;
    for (const duck of ducks) {
      if (duck.position === 1) continue;
      if (duck.paceLeft <= 0) {
        duck.speed = (0.0175 + systemRng.nextFloat() * 0.145) * duck.speedMultiplier;
        duck.paceLeft = 0.32 + systemRng.nextFloat() * 0.57;
      }
      step = Math.min(step, duck.paceLeft);
    }

    // Keep crossings in time order even if several ducks finish in the same frame.
    const crossings = [];
    for (const duck of ducks) {
      if (duck.position === 1) continue;
      const timeToFinish = (1 - duck.position) / duck.speed;
      const nextPosition = duck.position + duck.speed * step;
      if (timeToFinish <= step || nextPosition >= 1) {
        duck.position = 1;
        crossings.push({ duck, timeToFinish });
      } else {
        duck.position = nextPosition;
        duck.paceLeft -= step;
      }
    }

    crossings.sort((a, b) => a.timeToFinish - b.timeToFinish);
    for (const { duck, timeToFinish } of crossings) {
      const finishTime = frameEnd - remaining + Math.min(timeToFinish, step);
      finishOrder.push({ duck, finishTime });
    }
    remaining -= step;
  }
}

export function initDuckRaceModal({ state } = {}) {
  const modal = document.getElementById('duck-race-modal');
  const toggle = document.getElementById('duck-race-toggle');
  if (!modal || !toggle) return;

  const panel = modal.querySelector('.modal__panel');
  const tabs = [document.getElementById('duck-race-classic-tab'), document.getElementById('duck-race-players-tab')];
  const courses = [document.getElementById('duck-race-classic-course'), document.getElementById('duck-race-players-course')];
  const [classicLanes, playerLanes] = courses.map((course) => course.querySelector('.duck-race-lanes'));
  const start = document.getElementById('duck-race-start');
  const extraControls = document.getElementById('duck-race-extra-controls');
  const addExtra = document.getElementById('duck-race-add-extra');
  const removeExtra = document.getElementById('duck-race-remove-extra');
  const status = document.getElementById('duck-race-status');
  const timer = document.getElementById('duck-race-timer');
  const winnerDialog = document.getElementById('duck-race-winner');
  const placements = document.getElementById('duck-race-placements');
  const settingsToggle = document.getElementById('settings-toggle');
  const classicDucks = Array.from(classicLanes.querySelectorAll('.duck-race-lane'), (lane) =>
    makeDuck(lane, Number(lane.dataset.speedMultiplier ?? 1))
  );
  const finishOrder = [];
  const hatBag = createBag(DUCK_RACE_HATS);
  const customHats = [];
  let lanes = classicLanes;
  let ducks = classicDucks;
  let selectedTab = 0;
  let extraDuckCount = 0;
  let frameId = null;
  let raceStartedAt = 0;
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
    finishOrder.length = 0;
    placements.replaceChildren();
    timer.textContent = '0.0 s';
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
    updateExtraButtons();
  }

  function updateExtraButtons() {
    addExtra.disabled = frameId !== null;
    removeExtra.disabled = frameId !== null || extraDuckCount === 0;
  }

  function makeCustomDucks() {
    const players = state?.players ?? [];
    const racers = players.map(({ name }, index) => ({ name, color: getPlayerColorByIndex(players, index) }));
    const playerNames = new Set(racers.map(({ name }) => name.toLowerCase()));
    let extraNumber = 1;
    for (let index = 0; index < extraDuckCount; index += 1) {
      while (playerNames.has(`extra${extraNumber}`)) extraNumber += 1;
      racers.push({ name: `extra${extraNumber}`, color: getPlayerColorByIndex([], extraNumber) });
      extraNumber += 1;
    }
    const customDucks = racers.map(({ name, color }, index) => {
      const lane = classicDucks[0].lane.cloneNode(true);
      lane.className = 'duck-race-lane duck-race-lane--player';
      lane.querySelector('.duck-race-name').textContent = name;
      lane.style.setProperty('--duck-color', color);
      customHats[index] ??= hatBag.next();
      const hat = document.createElement('span');
      hat.className = 'duck-race-hat';
      hat.dataset.hat = customHats[index];
      const duck = lane.querySelector('.duck-race-duck');
      if (hat.dataset.hat === 'tiny-duck') {
        const tinyDuck = duck.cloneNode(true);
        tinyDuck.classList.add('duck-race-duck--tiny');
        hat.append(tinyDuck);
      } else if (hat.dataset.hat === 'viking-helmet') {
        const shell = document.createElement('span');
        shell.className = 'duck-race-viking-shell';
        hat.append(shell);
      }
      duck.append(hat);
      return makeDuck(lane);
    });
    playerLanes.replaceChildren(...customDucks.map(({ lane }) => lane));
    modal.style.setProperty('--duck-count', String(customDucks.length));
    return customDucks;
  }

  function prepareRace() {
    resetRace();
    start.textContent = 'Start race';
    start.disabled = ducks.length === 0;
    status.textContent = ducks.length ? 'Ready' : 'Add a duck to start a race.';
  }

  function changeExtraDuckCount(change) {
    const nextCount = extraDuckCount + change;
    if (!isOpen() || selectedTab === 0 || frameId !== null || winnerDialog.open || nextCount < 0) return;
    extraDuckCount = nextCount;
    ducks = makeCustomDucks();
    prepareRace();
    updateExtraButtons();
    if (removeExtra.disabled) addExtra.focus();
  }

  function selectTab(index) {
    stopRace();
    selectedTab = index;
    tabs.forEach((tab, tabIndex) => {
      const selected = tabIndex === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      courses[tabIndex].hidden = !selected;
    });
    extraControls.hidden = index === 0;
    lanes = index === 0 ? classicLanes : playerLanes;
    ducks = index === 0 ? classicDucks : makeCustomDucks();
    courses[index].scrollTop = 0;
    prepareRace();
  }

  function frame(now) {
    const elapsed = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const raceElapsedMs = Math.max(0, now - raceStartedAt);
    const tenths = Math.floor(raceElapsedMs / 100);
    const timerText = `${(tenths / 10).toFixed(1)} s`;
    if (timer.textContent !== timerText) timer.textContent = timerText;
    const hadWinner = finishOrder.length > 0;
    advanceRace(ducks, finishOrder, elapsed, raceElapsedMs / 1000);
    renderPositions();

    if (!hadWinner && finishOrder.length > 0) {
      const [{ duck: winner }] = finishOrder;
      winner.lane.classList.add('is-winner');
      status.textContent = `${winner.name} wins!`;
    }

    if (finishOrder.length === ducks.length) {
      stopRace();
      for (const { duck, finishTime } of finishOrder) {
        const place = document.createElement('li');
        const row = document.createElement('span');
        row.className = 'duck-race-placement';
        const name = document.createElement('span');
        name.textContent = duck.name;
        const time = document.createElement('span');
        time.className = 'duck-race-finish-time';
        time.textContent = `${finishTime.toFixed(2)} s`;
        row.append(name, ' ', time);
        place.append(row);
        placements.append(place);
      }
      start.textContent = 'Race again';
      winnerDialog.showModal();
      return;
    }
    frameId = requestAnimationFrame(frame);
  }

  function startRace() {
    if (!isOpen() || frameId !== null || winnerDialog.open || ducks.length === 0) return;
    resetRace();
    lanes.dataset.racing = 'true';
    status.textContent = 'Racing…';
    panel.focus();
    start.disabled = true;
    raceStartedAt = performance.now();
    lastFrame = raceStartedAt;
    frameId = requestAnimationFrame(frame);
    updateExtraButtons();
  }

  function open() {
    hatBag.reset();
    customHats.length = 0;
    selectTab(0);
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
  tabs.forEach((tab, index) => {
    bindTap(tab, () => {
      if (index !== selectedTab) selectTab(index);
      tab.focus();
    });
    tab.addEventListener('keydown', (event) => {
      const nextTab = { ArrowLeft: 1 - index, ArrowRight: 1 - index, Home: 0, End: 1 }[event.key];
      if (nextTab === undefined) return;
      event.preventDefault();
      if (nextTab !== selectedTab) selectTab(nextTab);
      tabs[nextTab].focus();
    });
  });
  bindTap(addExtra, () => changeExtraDuckCount(1));
  bindTap(removeExtra, () => changeExtraDuckCount(-1));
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

import test from 'node:test';
import assert from 'node:assert/strict';

import { initDuckRaceModal } from '../js/ui/duckRaceModal.js';
import { DUCK_RACE_HATS } from '../js/ui/duckRaceHats.js';
import { systemRng } from '../js/utils/rng.js';
import { installDom } from './domHarness.js';

function setupRace(t, state = { players: [] }) {
  const dom = installDom();
  t.after(dom.cleanup);
  const { document } = dom;

  function addElement(parent, tag, { id = '', className = '', text = '' } = {}) {
    const element = document.createElement(tag);
    element.id = id;
    element.className = className;
    element.textContent = text;
    parent?.append(element);
    return element;
  }

  const toggle = addElement(document.body, 'button', { id: 'duck-race-toggle' });
  const modal = addElement(document.body, 'div', { id: 'duck-race-modal' });
  const panel = addElement(modal, 'div', { className: 'modal__panel' });
  const classicTab = addElement(panel, 'button', { id: 'duck-race-classic-tab' });
  const playersTab = addElement(panel, 'button', { id: 'duck-race-players-tab' });
  const classicCourse = addElement(panel, 'div', { id: 'duck-race-classic-course' });
  const playerCourse = addElement(panel, 'div', { id: 'duck-race-players-course' });
  const classicLanes = addElement(classicCourse, 'ul', { className: 'duck-race-lanes' });
  const playerLanes = addElement(playerCourse, 'ul', { className: 'duck-race-lanes' });
  const start = addElement(panel, 'button', { id: 'duck-race-start' });
  const extraControls = addElement(panel, 'div', { id: 'duck-race-extra-controls' });
  const addExtra = addElement(extraControls, 'button', { id: 'duck-race-add-extra' });
  const removeExtra = addElement(extraControls, 'button', { id: 'duck-race-remove-extra' });
  const status = addElement(panel, 'p', { id: 'duck-race-status' });
  const timer = addElement(panel, 'span', { id: 'duck-race-timer' });
  const results = addElement(modal, 'dialog', { id: 'duck-race-winner' });
  const placements = addElement(results, 'ol', { id: 'duck-race-placements' });
  const closeResults = addElement(results, 'button');
  results.open = false;
  results.showModal = () => { results.open = true; };
  results.close = () => { results.open = false; };

  function addDuck(parent) {
    const duck = addElement(parent, 'span', { className: 'duck-race-duck' });
    addElement(duck, 'span', { className: 'duck-race-duck__head' });
    addElement(duck, 'span', { className: 'duck-race-duck__wing' });
    duck.cloneNode = () => addDuck(null);
    return duck;
  }

  function addLane(parent, text, speed) {
    const lane = addElement(parent, 'li', { className: 'duck-race-lane' });
    lane.dataset.speedMultiplier = speed;
    addElement(lane, 'span', { className: 'duck-race-name', text });
    const runner = addElement(lane, 'span', { className: 'duck-race-runner' });
    addDuck(runner);
    return lane;
  }

  for (const [text, speed] of [['A', 1], ['B', 1.001], ['C', 0.7], ['D', 0.8]]) {
    const lane = addLane(classicLanes, text, speed);
    lane.cloneNode = () => addLane(null, text, speed);
  }

  const animation = { nextFrame: null, clock: 1000 };
  t.mock.method(systemRng, 'nextFloat', () => 0.5);
  t.mock.method(performance, 'now', () => animation.clock);
  t.mock.method(globalThis, 'requestAnimationFrame', (callback) => {
    animation.nextFrame = callback;
    return 1;
  });
  t.mock.method(globalThis, 'cancelAnimationFrame', () => { animation.nextFrame = null; });

  initDuckRaceModal({ state });
  dom.click(toggle);
  return {
    dom, modal, toggle, classicTab, playersTab, classicCourse, playerCourse, playerLanes,
    start, status, timer, results, placements, closeResults, animation,
    extraControls, addExtra, removeExtra
  };
}

test('Duck Race reports individual crossing times and resets on replay', (t) => {
  const { dom, start, status, timer, results, placements, closeResults, animation } = setupRace(t);
  const advance = (elapsed) => animation.nextFrame(animation.clock + elapsed);

  dom.click(start);
  assert.equal(timer.textContent, '0.0 s');
  for (let elapsed = 100; elapsed < 5000; elapsed += 100) advance(elapsed);
  advance(4999);
  assert.equal(timer.textContent, '4.9 s');
  advance(5000);
  assert.equal(timer.textContent, '5.0 s');

  // The two fastest ducks cross in the same frame, in reverse lane order.
  for (let elapsed = 5100; elapsed <= 11200; elapsed += 100) advance(elapsed);
  assert.equal(status.textContent, 'B wins!');
  assert.equal(results.open, false);
  assert.equal(start.disabled, true);

  for (let elapsed = 11300; elapsed <= 16000 && !results.open; elapsed += 100) advance(elapsed);
  assert.equal(results.open, true);
  const resultRows = Array.from(placements.children, (place) =>
    Array.from(place.firstElementChild.children, (cell) => cell.textContent)
  );
  assert.deepEqual(resultRows, [
    ['B', '11.10 s'],
    ['A', '11.11 s'],
    ['D', '13.89 s'],
    ['C', '15.87 s']
  ]);
  assert.equal(timer.textContent, '15.9 s');
  assert.equal(animation.nextFrame, null);

  dom.click(closeResults);
  animation.clock = 20000;
  dom.click(start);
  assert.equal(placements.childElementCount, 0);
  assert.equal(timer.textContent, '0.0 s');
  advance(300);
  assert.equal(timer.textContent, '0.3 s');
  dom.keydown(dom.document, 'Escape');
  assert.equal(animation.nextFrame, null);
});

test('Custom Mode races the current roster and Duck Race reopens in Classic', (t) => {
  const state = { players: [] };
  const { dom, modal, toggle, classicTab, playersTab, classicCourse, playerCourse, playerLanes,
    start, status, results, placements, closeResults, animation } = setupRace(t, state);
  const getLaneNames = () => Array.from(playerLanes.children, (lane) =>
    lane.querySelector('.duck-race-name').textContent
  );

  assert.equal(classicTab.getAttribute('aria-selected'), 'true');
  assert.equal(playerCourse.hidden, true);
  dom.keydown(classicTab, 'ArrowRight');
  assert.equal(playersTab.getAttribute('aria-selected'), 'true');
  assert.equal(classicCourse.hidden, true);
  assert.equal(start.disabled, true);

  dom.click(classicTab);
  dom.click(start);
  const names = ['Aino', 'Örn', 'Lee & Kai', '<Ada>', 'Sam'];
  state.players = names.map((name) => ({ name }));
  dom.click(playersTab);
  assert.equal(animation.nextFrame, null);
  assert.equal(start.disabled, false);
  assert.deepEqual(getLaneNames(), names);
  assert.equal(modal.style.getPropertyValue('--duck-count'), '5');

  dom.click(start);
  for (let elapsed = 100; elapsed <= 12000 && !results.open; elapsed += 100) {
    animation.nextFrame(animation.clock + elapsed);
  }
  assert.equal(results.open, true);
  assert.equal(status.textContent, 'Aino wins!');
  assert.deepEqual(Array.from(placements.children, (place) =>
    place.firstElementChild.firstElementChild.textContent
  ), names);

  dom.click(closeResults);
  dom.click(toggle);
  state.players.pop();
  dom.click(toggle);
  assert.equal(classicTab.getAttribute('aria-selected'), 'true');
  dom.click(playersTab);
  assert.deepEqual(getLaneNames(), names.slice(0, -1));
  assert.equal(modal.style.getPropertyValue('--duck-count'), '4');
});

test('Custom Mode adds and removes extra ducks and includes them in the results', (t) => {
  const { dom, modal, classicTab, playersTab, playerLanes, extraControls, addExtra, removeExtra,
    start, results, placements, closeResults, animation } = setupRace(t, { players: [{ name: 'Aino' }] });
  const getLaneNames = () => Array.from(playerLanes.children, (lane) =>
    lane.querySelector('.duck-race-name').textContent
  );

  assert.equal(extraControls.hidden, true);
  dom.click(playersTab);
  assert.equal(extraControls.hidden, false);
  assert.equal(removeExtra.disabled, true);
  assert.equal(modal.style.getPropertyValue('--duck-count'), '1');
  dom.click(addExtra);
  dom.click(addExtra);
  assert.deepEqual(getLaneNames(), ['Aino', 'extra1', 'extra2']);
  assert.equal(modal.style.getPropertyValue('--duck-count'), '3');
  dom.click(removeExtra);
  assert.deepEqual(getLaneNames(), ['Aino', 'extra1']);
  assert.equal(modal.style.getPropertyValue('--duck-count'), '2');

  dom.click(classicTab);
  dom.click(playersTab);
  assert.deepEqual(getLaneNames(), ['Aino', 'extra1']);
  dom.click(start);
  assert.equal(addExtra.disabled, true);
  assert.equal(removeExtra.disabled, true);
  for (let elapsed = 100; elapsed <= 12000 && !results.open; elapsed += 100) {
    animation.nextFrame(animation.clock + elapsed);
  }
  assert.equal(results.open, true);
  assert.deepEqual(Array.from(placements.children, (place) =>
    place.firstElementChild.firstElementChild.textContent
  ), ['Aino', 'extra1']);

  dom.click(closeResults);
  dom.click(removeExtra);
  assert.equal(removeExtra.disabled, true);
  assert.deepEqual(getLaneNames(), ['Aino']);
});

test('Duck Race deals hats to Custom ducks once per opening', (t) => {
  const players = ['Aino', 'Kai'].map((name) => ({ name }));
  const { dom, toggle, classicTab, playersTab, classicCourse, playerLanes, addExtra,
    start } = setupRace(t, { players });
  const hats = () => Array.from(playerLanes.children, (lane) =>
    lane.querySelector('.duck-race-hat').dataset.hat
  );

  assert.equal(classicCourse.querySelector('.duck-race-hat'), null);
  dom.click(playersTab);
  const initial = hats();
  dom.click(addExtra);
  const withExtra = hats();
  assert.deepEqual(withExtra.slice(0, 2), initial);
  assert.equal(new Set(withExtra).size, 3);
  assert.ok(withExtra.every((hat) => DUCK_RACE_HATS.includes(hat)));
  dom.click(classicTab);
  dom.click(playersTab);
  assert.deepEqual(hats(), withExtra);
  dom.click(start);
  assert.deepEqual(hats(), withExtra);

  systemRng.nextFloat.mock.mockImplementation(() => 0);
  dom.click(toggle);
  dom.click(toggle);
  assert.equal(classicCourse.querySelector('.duck-race-hat'), null);
  dom.click(playersTab);
  assert.notDeepEqual(hats(), withExtra);

  for (let index = withExtra.length; index < DUCK_RACE_HATS.length; index += 1) {
    dom.click(addExtra);
  }
  assert.deepEqual(new Set(hats()), new Set(DUCK_RACE_HATS));
  const tinyDuck = playerLanes.querySelector('.duck-race-duck--tiny');
  assert.equal(tinyDuck.parentNode.dataset.hat, 'tiny-duck');
  assert.ok(tinyDuck.querySelector('.duck-race-duck__head'));
  assert.equal(tinyDuck.querySelector('.duck-race-hat'), null);
});

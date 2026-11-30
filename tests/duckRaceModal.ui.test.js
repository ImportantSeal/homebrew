import test from 'node:test';
import assert from 'node:assert/strict';

import { initDuckRaceModal } from '../js/ui/duckRaceModal.js';
import { systemRng } from '../js/utils/rng.js';
import { installDom } from './domHarness.js';

test('Duck Race reports individual crossing times and resets on replay', (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  const { document } = dom;

  function addElement(parent, tag, { id = '', className = '', text = '' } = {}) {
    const element = document.createElement(tag);
    element.id = id;
    element.className = className;
    element.textContent = text;
    parent.append(element);
    return element;
  }

  const toggle = addElement(document.body, 'button', { id: 'duck-race-toggle' });
  const modal = addElement(document.body, 'div', { id: 'duck-race-modal' });
  const panel = addElement(modal, 'div', { className: 'modal__panel' });
  const lanes = addElement(panel, 'ul', { className: 'duck-race-lanes' });
  const start = addElement(panel, 'button', { id: 'duck-race-start' });
  const status = addElement(panel, 'p', { id: 'duck-race-status' });
  const timer = addElement(panel, 'span', { id: 'duck-race-timer' });
  const results = addElement(modal, 'dialog', { id: 'duck-race-winner' });
  const placements = addElement(results, 'ol', { id: 'duck-race-placements' });
  const closeResults = addElement(results, 'button');
  results.open = false;
  results.showModal = () => { results.open = true; };
  results.close = () => { results.open = false; };

  for (const [text, speed] of [['A', 1], ['B', 1.001], ['C', 0.7], ['D', 0.8]]) {
    const lane = addElement(lanes, 'li', { className: 'duck-race-lane' });
    lane.dataset.speedMultiplier = speed;
    addElement(lane, 'span', { className: 'duck-race-name', text });
    addElement(lane, 'span', { className: 'duck-race-runner' });
  }

  let nextFrame;
  let clock = 1000;
  t.mock.method(systemRng, 'nextFloat', () => 0.5);
  t.mock.method(performance, 'now', () => clock);
  t.mock.method(globalThis, 'requestAnimationFrame', (callback) => {
    nextFrame = callback;
    return 1;
  });
  t.mock.method(globalThis, 'cancelAnimationFrame', () => { nextFrame = null; });

  initDuckRaceModal();
  dom.click(toggle);
  dom.click(start);
  assert.equal(timer.textContent, '0.0 s');
  for (let elapsed = 100; elapsed < 5000; elapsed += 100) nextFrame(clock + elapsed);
  nextFrame(clock + 4999);
  assert.equal(timer.textContent, '4.9 s');
  nextFrame(clock + 5000);
  assert.equal(timer.textContent, '5.0 s');

  // The two fastest ducks cross in the same frame, in reverse lane order.
  for (let elapsed = 5100; elapsed <= 11200; elapsed += 100) nextFrame(clock + elapsed);
  assert.equal(status.textContent, 'B wins!');
  assert.equal(results.open, false);
  assert.equal(start.disabled, true);

  for (let elapsed = 11300; elapsed <= 16000 && !results.open; elapsed += 100) nextFrame(clock + elapsed);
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
  assert.equal(nextFrame, null);

  dom.click(closeResults);
  clock = 20000;
  dom.click(start);
  assert.equal(placements.childElementCount, 0);
  assert.equal(timer.textContent, '0.0 s');
  nextFrame(clock + 300);
  assert.equal(timer.textContent, '0.3 s');
  dom.keydown(document, 'Escape');
  assert.equal(nextFrame, null);
});

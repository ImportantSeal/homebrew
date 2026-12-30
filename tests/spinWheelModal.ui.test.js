import test from 'node:test';
import assert from 'node:assert/strict';
import { Wheel } from '../js/spin-wheel-esm.js';
import { importFresh, installDom } from './domHarness.js';

test('Bombur spins once for everyone and normal openings reset to the classic wheel', async (t) => {
  const dom = installDom();
  t.after(dom.cleanup);
  for (const name of ['Element', 'HTMLImageElement']) {
    const previous = globalThis[name];
    globalThis[name] = HTMLElement;
    t.after(() => {
      if (previous === undefined) delete globalThis[name];
      else globalThis[name] = previous;
    });
  }
  window.getComputedStyle = () => ({ getPropertyValue: () => '' });
  window.requestAnimationFrame = globalThis.requestAnimationFrame = () => 1;
  for (const method of ['add', 'resize', 'refreshCursor', 'refreshAriaLabel', 'spinToItem']) {
    t.mock.method(Wheel.prototype, method, () => {});
  }
  function add(parent, id) {
    const element = document.createElement('button');
    element.id = id;
    parent.appendChild(element);
    return element;
  }
  add(document.body, 'card-history');
  const toggle = add(document.body, 'spin-wheel-toggle');
  const modal = add(document.body, 'spin-wheel-modal');
  add(modal, 'spin-wheel-box');
  const classic = add(modal, 'classic');
  classic.dataset.wheel = 'classic';
  const bombur = add(modal, 'bombur-wheel-toggle');
  bombur.dataset.wheel = 'bombur';
  const spin = add(modal, 'spin-wheel-spin');
  const result = add(modal, 'spin-wheel-result');
  const state = { players: [], cardHistory: [], rng: { nextFloat: () => 0.99 } };
  const { initSpinWheelModal } = await importFresh('../js/ui/spinWheelModal.js', import.meta.url);
  initSpinWheelModal({ state });
  dom.click(toggle);
  assert.equal(classic.getAttribute('aria-pressed'), 'true');
  dom.click(bombur);
  dom.click(spin);
  assert.equal(classic.disabled, true);
  const call = Wheel.prototype.spinToItem.mock.calls[0];
  assert.equal(call.arguments[0], 5);
  assert.equal(modal.dataset.wheelMode, 'bombur');
  const wheel = call.this;
  assert.deepEqual(wheel.items.map(item => item.label),
    ['Shot', 'Drink 6', 'Safe', 'Shotgun', 'Drink 6', 'Shot + Shotgun']);
  wheel.onRest();
  assert.equal(result.textContent, 'Everyone: Shot + Shotgun');
  assert.deepEqual(state.cardHistory, ['Wheel of Bombur: Everyone: Shot + Shotgun']);
  state.rng.nextFloat = () => 0.4;
  dom.click(spin);
  wheel.onRest();
  assert.equal(result.textContent, 'Everyone: Safe');
  dom.keydown(document, 'Escape');
  dom.click(toggle);
  assert.equal(wheel.items.length, 12);
  assert.equal(modal.dataset.wheelMode, 'classic');
  dom.keydown(document, 'Escape');
  dom.click(bombur);
  assert.equal(wheel.items.length, 6);
  assert.equal(modal.getAttribute('aria-hidden'), 'false');
});

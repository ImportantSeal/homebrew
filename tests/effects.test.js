import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createEffect,
  tickEffects,
  applyDrinkEvent,
  beginTargetedEffectSelection,
  onDittoActivated
} from '../js/logic/effects.js';

function createState() {
  return {
    players: [{ name: 'A' }, { name: 'B' }, { name: 'C' }],
    effects: [],
    stats: { players: [], updatedAt: 0 }
  };
}

function createLogCollector() {
  const lines = [];
  const log = (msg) => lines.push(String(msg));
  return { lines, log };
}

test('createEffect sets expected base fields', () => {
  const eff = createEffect('DRINK_BUDDY', 6, { sourceIndex: 0, targetIndex: 1 });
  assert.equal(eff.type, 'DRINK_BUDDY');
  assert.equal(eff.totalTurns, 6);
  assert.equal(eff.remainingTurns, 6);
  assert.equal(eff.sourceIndex, 0);
  assert.equal(eff.targetIndex, 1);
  assert.match(eff.id, /^eff_/);
});

test('tickEffects decrements timers and removes expired effects', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(
    { id: 'e1', type: 'LEFT_HAND', remainingTurns: 1 },
    { id: 'e2', type: 'NO_NAMES', remainingTurns: 2 }
  );

  tickEffects(state, log);

  assert.equal(state.effects.length, 1);
  assert.equal(state.effects[0].id, 'e2');
  assert.equal(state.effects[0].remainingTurns, 1);
  assert.ok(lines.some((line) => line.includes('Effect ended: Left Hand Rule')));
});

test('newly activated effects do not lose duration on the same turn-end tick', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(createEffect('LEFT_HAND', 2));

  tickEffects(state, log);
  assert.equal(state.effects.length, 1);
  assert.equal(state.effects[0].remainingTurns, 2);

  tickEffects(state, log);
  assert.equal(state.effects[0].remainingTurns, 1);

  tickEffects(state, log);
  assert.equal(state.effects.length, 0);
  assert.ok(lines.some((line) => line.includes('Effect ended: Left Hand Rule')));
});

test('applyDrinkEvent records drinks and logs self action', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  applyDrinkEvent(state, 0, 3, 'Drink card', log);

  assert.equal(state.stats.players[0].drinksTaken, 3);
  assert.ok(lines.some((line) => line.includes('A: Drink 3 (Drink card)')));
});

test('applyDrinkEvent supports Shot/Shotgun text amounts', () => {
  const state = createState();
  const { log } = createLogCollector();

  applyDrinkEvent(state, 0, 'Shot', 'Test', log);
  applyDrinkEvent(state, 0, 'Shotgun', 'Test', log);

  assert.equal(state.stats.players[0].drinksTaken, 3);
});

test('applyDrinkEvent triggers Drink Buddy for active effects', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(
    createEffect('DRINK_BUDDY', 6, { sourceIndex: 0, targetIndex: 1 }),
    { id: 'expired', type: 'DRINK_BUDDY', sourceIndex: 0, targetIndex: 2, remainingTurns: 0 }
  );

  applyDrinkEvent(state, 0, 2, 'Drink card', log);

  assert.equal(state.stats.players[0].drinksTaken, 2);
  assert.equal(state.stats.players[1].drinksTaken, 2);
  assert.ok(lines.some((line) => line.includes('B: Drink 2 (Drink Buddy with A)')));
  assert.ok(!lines.some((line) => line.includes('C: Drink 2 (Drink Buddy with A)')));
  assert.equal(state.stats.players[2].drinksTaken, 0);
});

test('applyDrinkEvent skipBuddy and suppressSelfLog options work', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(createEffect('DRINK_BUDDY', 6, { sourceIndex: 0, targetIndex: 1 }));

  applyDrinkEvent(state, 0, 1, 'Silent', log, { skipBuddy: true, suppressSelfLog: true });

  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(lines.length, 0);
});

test('applyDrinkEvent triggers Domino Curse for all other players', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(createEffect('DOMINO_CURSE', 6, { sourceIndex: 0, targetIndex: 1 }));

  applyDrinkEvent(state, 1, 2, 'Test', log);

  assert.equal(state.stats.players[1].drinksTaken, 2);
  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(state.stats.players[2].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('A: Drink 1 (Domino Curse)')));
  assert.ok(lines.some((line) => line.includes('C: Drink 1 (Domino Curse)')));
});

test('Drink Buddy triggers Domino Curse and Nemesis Mark without a recursive loop', () => {
  const state = createState();
  const { lines, log } = createLogCollector();
  state.effects.push(
    createEffect('DRINK_BUDDY', 6, { sourceIndex: 0, targetIndex: 1 }),
    createEffect('DRINK_BUDDY', 6, { sourceIndex: 1, targetIndex: 0 }),
    createEffect('DOMINO_CURSE', 6, { targetIndex: 1 }),
    createEffect('NEMESIS_MARK', 3, { sourceIndex: 2, targetIndex: 1 })
  );
  applyDrinkEvent(state, 0, 3, 'Test', log);
  assert.deepEqual(state.stats.players.map(player => player.drinksTaken), [4, 3, 1]);
  assert.ok(lines.includes('C: may give 1 (Nemesis Mark on B).'));
});

test('applyDrinkEvent logs Nemesis Mark reminder when marked player drinks', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  state.effects.push(createEffect('NEMESIS_MARK', 3, { sourceIndex: 2, targetIndex: 1 }));

  applyDrinkEvent(state, 1, 1, 'Test', log);

  assert.equal(state.stats.players[1].drinksTaken, 1);
  assert.ok(lines.some((line) => line.includes('C: may give 1 (Nemesis Mark on B).')));
});

test('onDittoActivated applies shot and consumes magnet on trigger', () => {
  const state = createState();
  const { lines, log } = createLogCollector();

  onDittoActivated(state, 0, log);
  assert.equal(state.stats.players[0], undefined);

  state.effects.push(
    createEffect('DITTO_MAGNET', 5, { sourceIndex: 2, targetIndex: 0 }),
    createEffect('DITTO_MAGNET', 5, { sourceIndex: 1, targetIndex: 1 })
  );
  onDittoActivated(state, 0, log);

  assert.equal(state.stats.players[0].drinksTaken, 1);
  assert.equal(state.effects.some((e) => e?.type === 'DITTO_MAGNET' && e.targetIndex === 0), false);
  assert.equal(state.effects.some((e) => e?.type === 'DITTO_MAGNET' && e.targetIndex === 1), true);
  assert.ok(lines.some((line) => line.includes('A got Ditto while magnetized')));
  assert.ok(lines.some((line) => line.includes('A: Shot (Ditto Magnet)')));
  assert.ok(lines.some((line) => line.includes('Ditto Magnet ended for A.')));
});

test('beginTargetedEffectSelection uses UI adapter and creates effect on pick', () => {
  const state = createState();
  const { log } = createLogCollector();
  let cleared = false;
  let cleanupCalled = false;
  let capturedPick = null;
  let capturedDetails = null;

  const ui = {
    clearPickMode: () => { cleared = true; },
    enablePlayerNameSelection: (innerState, onPick, details) => {
      capturedPick = onPick;
      capturedDetails = details;
      return () => { cleanupCalled = true; };
    }
  };

  let doneTarget = null;
  beginTargetedEffectSelection(
    state,
    { type: 'DRINK_BUDDY', turns: 2 },
    0,
    log,
    (target) => { doneTarget = target; },
    undefined,
    ui
  );

  assert.equal(state.effectSelection.active, true);
  assert.ok(typeof capturedPick === 'function');
  assert.equal(capturedDetails.title, 'Pick a Player');
  assert.match(capturedDetails.message, /Choose a player for Drink Buddy/);

  capturedPick(1, () => { cleanupCalled = true; });

  assert.equal(cleared, true);
  assert.equal(cleanupCalled, true);
  assert.equal(state.effectSelection.active, false);
  assert.equal(state.effects.length, 1);
  assert.equal(state.effects[0].type, 'DRINK_BUDDY');
  assert.equal(state.effects[0].targetIndex, 1);
  assert.equal(doneTarget, 1);
});

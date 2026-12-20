import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../js/state.js';

import {
  drawObjectSubcard,
  getAvailableObjectParentCards,
  getObjectCardPool
} from '../js/logic/objectCardCycle.js';

function makeState() {
  const challenge = {
    name: 'Challenge',
    subcategories: [
      { name: 'Challenge A', instruction: 'Do A.' },
      { name: 'Challenge B', instruction: 'Do B.' }
    ]
  };
  const crowdChallenge = {
    name: 'Crowd Challenge',
    subcategories: [
      { name: 'Crowd A', instruction: 'Do crowd A.' }
    ]
  };
  const special = {
    name: 'Special Card',
    subcategories: [
      { name: 'Special A', instruction: 'Do special A.' }
    ]
  };

  return {
    includeItems: true,
    socialCards: [challenge],
    crowdChallenge,
    special,
    objectCardCycle: { seenKeys: [] }
  };
}

function pickFirst(candidates) {
  return candidates[0];
}

test('object card cycle blocks repeats across challenge, crowd, and special pools', () => {
  const state = makeState();
  const challenge = state.socialCards[0];

  const first = drawObjectSubcard(state, challenge, pickFirst);
  const second = drawObjectSubcard(state, challenge, pickFirst);

  assert.equal(first.event.name, 'Challenge A');
  assert.equal(second.event.name, 'Challenge B');
  assert.notEqual(second.event.name, first.event.name);

  const availableNames = getAvailableObjectParentCards(state).map(card => card.name);
  assert.deepEqual(availableNames, ['Crowd Challenge', 'Special Card']);
});

test('exhausted requested category falls back to another unseen object category', () => {
  const state = makeState();
  const challenge = state.socialCards[0];

  drawObjectSubcard(state, challenge, pickFirst);
  drawObjectSubcard(state, challenge, pickFirst);

  const third = drawObjectSubcard(state, challenge, pickFirst);

  assert.equal(third.event.name, 'Crowd A');
  assert.equal(third.parentCard, state.crowdChallenge);
});

test('object card cycle resets only after all tracked object cards have appeared', () => {
  const state = makeState();
  const challenge = state.socialCards[0];

  drawObjectSubcard(state, challenge, pickFirst);
  drawObjectSubcard(state, challenge, pickFirst);
  drawObjectSubcard(state, state.crowdChallenge, pickFirst);
  drawObjectSubcard(state, state.special, pickFirst);

  assert.equal(state.objectCardCycle.seenKeys.length, 4);

  const availableNames = getAvailableObjectParentCards(state).map(card => card.name);

  assert.deepEqual(availableNames, ['Challenge', 'Crowd Challenge', 'Special Card']);
  assert.deepEqual(state.objectCardCycle.seenKeys, []);
});

test('object card cycle ignores item-only special cards when items are disabled', () => {
  const state = makeState();
  state.includeItems = false;
  state.special.subcategories = [
    { name: 'Regular Special', instruction: 'No bonus needed.' },
    { name: 'Shield Check', instruction: 'If you hold any item, give 2.', itemRelated: true }
  ];

  const draw = drawObjectSubcard(state, state.special, pickFirst);
  assert.equal(draw.event.name, 'Regular Special');

  drawObjectSubcard(state, state.socialCards[0], pickFirst);
  drawObjectSubcard(state, state.socialCards[0], pickFirst);
  drawObjectSubcard(state, state.crowdChallenge, pickFirst);

  const availableNames = getAvailableObjectParentCards(state).map(card => card.name);
  assert.deepEqual(availableNames, ['Challenge', 'Crowd Challenge', 'Special Card']);
});

test('a restored cycle recognizes renamed cards, duration suffixes, and revised instructions', () => {
  const state = createInitialState();
  state.players = [{ name: 'A' }, { name: 'B' }];
  state.objectCardCycle.seenKeys = [
    'social:0:challenge::name:explain yourselves|instruction:old prompt',
    'social:0:challenge::name:first impression: tonight|instruction:old prompt',
    'social:0:challenge::name:which hand|instruction:old prompt',
    'crowd::name:this or that?|instruction:old prompt',
    'special::name:double or nothing (d6)|instruction:old prompt|action:double_or_nothing_d6',
    'special::name:notification curse|instruction:old prompt|effect:notification_curse|turns:10'
  ];

  const restored = structuredClone(state);
  for (const [parent, alreadySeen] of [
    [restored.socialCards[0], ['Make It Make Sense', 'Fresh Eyes', 'Which Hand']],
    [restored.crowdChallenge, ['Pick a Side']],
    [restored.special, ['Double Down', 'Notification Curse']]
  ]) {
    drawObjectSubcard(restored, parent, candidates => {
      const eligibleNames = candidates.map(card => card.name);
      for (const name of alreadySeen) assert.ok(!eligibleNames.includes(name), name);
      if (parent === restored.special) assert.ok(eligibleNames.includes('Double or Nothing'));
      return candidates[0];
    });
  }
});

test('whole-table turn cards only appear up to their player limit', () => {
  const limits = {
    'Drinking Pot': 6,
    'High Roller': 6,
    Mulligan: 6,
    'Hit Me Baby One More Time': 5,
    'Wheel Party': 8,
    'Loaded Hot Potato': 8
  };
  const state = createInitialState();
  const namesFor = (count) => {
    state.players = Array.from({ length: count }, (_, i) => ({ name: `P${i + 1}`, inventory: [] }));
    return new Set([state.crowdChallenge, state.special]
      .flatMap(parent => getObjectCardPool(state, parent))
      .map(entry => entry.name));
  };

  for (const [name, limit] of Object.entries(limits)) {
    assert.ok(namesFor(limit).has(name), `${name} should appear with ${limit} players`);
    assert.ok(!namesFor(limit + 1).has(name), `${name} should not appear with ${limit + 1} players`);
  }
  assert.ok(namesFor(20).has('Waterfall'));
});

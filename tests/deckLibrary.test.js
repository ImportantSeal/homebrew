import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LIBRARY_KEY, LEGACY_KEY, deckName, uniqueDeckName, exportDeck, importDeck, loadLibrary
} from '../js/logic/deckLibrary.js';
import { deckRows, deckSettings } from '../js/logic/deckSettings.js';
import { createInitialState, resetStateForNewGame } from '../js/state.js';

const sample = readFileSync(new URL('../examples/mokkipeli.json', import.meta.url), 'utf8');

test('the example file builds a playable deck with overrides, copies, custom cards and chances', () => {
  const { name, settings } = importDeck(sample);
  assert.equal(name, 'Mökkipeli');
  const state = createInitialState();
  state.deckSettings = settings;
  resetStateForNewGame(state);
  assert.equal(state.normalDeck.some(card => card.id === 'shot'), false);
  assert.equal(state.socialCards[0].subcategories.filter(card => card.name === 'Dare').length, 2);
  const added = state.crowdChallenge.subcategories.find(card => card.custom);
  assert.equal(added.name, 'Yksi sana');
  assert.equal(added.countdownSeconds, 30);
  assert.equal(state.deckSettings.mix.Crowd, 20);
});

test('export and reimport keep advanced settings and omit other game data', () => {
  const deck = importDeck(sample);
  Object.assign(deck.settings.custom[0], {
    category: 'Normal', behavior: 'rule', target: 'random', turns: 4, minPlayers: 3,
    maxPlayers: 7, tool: 'dice', tint: 'mint', copies: 3, frequency: 0.5
  });
  const json = exportDeck({ ...deck, players: ['Alice'], history: ['Bob'] });
  assert.doesNotMatch(json, /Alice|Bob/);
  const imported = importDeck('\uFEFF' + json);
  assert.deepEqual(imported, deck);
  imported.settings.custom[0].name = 'Changed';
  assert.equal(deck.settings.custom[0].name, 'Yksi sana');
});

test('legacy settings become a named deck and the saved library takes precedence', () => {
  const data = new Map();
  const storage = { getItem: key => data.get(key) ?? null };
  const initial = loadLibrary(storage);
  assert.deepEqual(initial.decks[0].settings, { changes: {}, custom: [] });
  const deck = importDeck(sample);
  data.set(LEGACY_KEY, JSON.stringify(deck.settings));
  const migrated = loadLibrary(storage);
  assert.deepEqual(migrated.decks, [{ name: 'My deck', settings: deck.settings }]);
  const saved = { active: 1, decks: [...initial.decks, deck] };
  data.set(LIBRARY_KEY, JSON.stringify(saved));
  assert.deepEqual(loadLibrary(storage), saved);
});

test('imported names are distinct, including case differences and long names', () => {
  const decks = [{ name: 'Party' }, { name: 'Party (2)' }];
  assert.equal(uniqueDeckName(decks, 'party'), 'party (3)');
  assert.equal(deckName('  My   deck '), 'My deck');
  const name = 'x'.repeat(40);
  assert.equal(uniqueDeckName([{ name }], name).length, 40);
  assert.throws(() => deckName('   '));
});

test('invalid files, unsupported versions and incompatible cards are rejected', () => {
  for (const invalid of ['{', 'null', '[]', '{}']) assert.throws(() => importDeck(invalid));
  const data = JSON.parse(sample);
  assert.throws(() => importDeck(JSON.stringify({ ...data, version: 2 })));
  const card = data.settings.custom[0];
  const penalties = deckRows().filter(row => row.group === 'Penalty');
  for (const row of penalties) row.enabled = false;
  for (const override of [
    { changes: { 'Normal:missing': { copies: 2 } } },
    { changes: { 'Normal:shot': { copies: 10000 } } },
    { changes: { 'Normal:shot': { enabled: 'true' } } },
    { custom: [card, card] },
    { custom: [{ ...card, action: 'BAD' }] },
    { custom: [{ ...card, minPlayers: 8, maxPlayers: 3 }] },
    { mix: { ...data.settings.mix, Special: -1 } },
    { changes: deckSettings(penalties).changes }
  ]) {
    const settings = { ...data.settings, ...override };
    assert.throws(() => importDeck(JSON.stringify({ ...data, settings })));
  }
});

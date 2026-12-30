import { deckRows, deckSettings, deckError, readMix, TURN_GROUPS } from './deckSettings.js';

export const LIBRARY_KEY = 'homebrew.decks.v1';
export const LEGACY_KEY = 'homebrew.deck.v1';
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
const FILE_FORMAT = 'homebrew-deck';
const FILE_VERSION = 1;
const NAME_LIMIT = 40;

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function deckName(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > NAME_LIMIT) {
    throw new Error('Enter a deck name of 1–40 characters.');
  }
  return value.trim().replace(/\s+/g, ' ');
}

export function uniqueDeckName(decks, base) {
  const names = new Set(decks.map(deck => deck.name.toLowerCase()));
  let candidate = base.slice(0, NAME_LIMIT).trim();
  for (let n = 2; names.has(candidate.toLowerCase()); n++) {
    const suffix = ` (${n})`;
    candidate = base.slice(0, NAME_LIMIT - suffix.length).trimEnd() + suffix;
  }
  return candidate;
}

function cleanSettings(settings, importing = false) {
  if (!record(settings) || !record(settings.changes) || !Array.isArray(settings.custom)) {
    throw new Error('The deck must contain card changes and a custom card list.');
  }
  const rows = deckRows(settings);
  const mix = readMix(settings);
  const clean = deckSettings(rows, mix);
  if (importing) {
    // The local reader tolerates old data. Never silently drop a card or
    // substitute defaults when someone imports an incompatible deck.
    if (settings.mix !== undefined && (mix !== settings.mix ||
      Object.keys(mix).some(key => !TURN_GROUPS.includes(key)))) {
      throw new Error('Invalid deal chances. The four percentages must total 100.');
    }
    const originals = new Map(rows.filter(row => !row.card.custom).map(row => [row.key, row]));
    for (const [key, values] of Object.entries(settings.changes)) {
      const row = originals.get(key);
      if (!row) throw new Error('This deck refers to a card this game version does not recognize.');
      if (!record(values) || Object.keys(values).some(field =>
        !['enabled', 'copies', 'frequency'].includes(field) || values[field] !== row[field])) {
        throw new Error('Invalid card status, copies or frequency.');
      }
    }
    if (settings.custom.length !== clean.custom.length) {
      throw new Error('Check custom card names, instructions, player limits and unique IDs.');
    }
    clean.custom.forEach((card, i) => {
      const input = settings.custom[i];
      if (Object.keys(input).some(field => !Object.hasOwn(card, field) || input[field] !== card[field])
        || (card.behavior && !card.target) || (card.behavior === 'bonus' && card.target === 'everyone')) {
        throw new Error(`Invalid settings for custom card ${i + 1}.`);
      }
    });
  }
  const error = deckError(rows, mix);
  if (error) throw new Error(error);
  return clean;
}

export function exportDeck({ name, settings }) {
  return JSON.stringify({ format: FILE_FORMAT, version: FILE_VERSION, name, settings }, null, 2);
}

export function importDeck(text) {
  let data;
  try {
    data = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Could not read the file. Choose a valid JSON file.');
  }
  if (data?.format !== FILE_FORMAT) throw new Error('Choose a Homebrew deck exported from My Decks.');
  if (data.version !== FILE_VERSION) throw new Error('This deck file version is not supported.');
  return { name: deckName(data.name), settings: cleanSettings(data.settings, true) };
}

export function loadLibrary(storage) {
  const saved = storage.getItem(LIBRARY_KEY);
  if (saved === null) {
    const previous = storage.getItem(LEGACY_KEY);
    const settings = previous ? cleanSettings(JSON.parse(previous)) : { changes: {}, custom: [] };
    return { active: 0, decks: [{ name: previous ? 'My deck' : 'Homebrew', settings }] };
  }
  const { active, decks } = JSON.parse(saved);
  if (!Array.isArray(decks) || !decks.length) throw new Error('Missing deck list.');
  return {
    active: Number.isInteger(active) && decks[active] ? active : 0,
    decks: decks.map(deck => ({ name: deckName(deck.name), settings: cleanSettings(deck.settings) }))
  };
}

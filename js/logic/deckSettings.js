import { gameData } from '../gameData.js';
import { isItemRelatedSpecialSubcategory } from './objectCardCycle.js';

export const MAX_COPIES = 10;
export const CUSTOM_TOOLS = ['dice', 'coin-flip', 'spin-wheel', 'duck-race', 'roulette'];
const defaults = { enabled: true, copies: 1, frequency: 1 };

function entries(group, cards, parent = null) {
  return cards.map(card => ({
    key: `${group}:${card.id || card.name}`,
    group, card, parent,
    needsItems: group === 'Items' || (group === 'Special' && isItemRelatedSpecialSubcategory(card))
  }));
}

const catalog = [
  ...entries('Normal', gameData.normalDeck),
  ...gameData.socialCards.flatMap(parent => entries(parent.name, parent.subcategories, parent)),
  ...entries('Crowd', gameData.crowdChallenge.subcategories, gameData.crowdChallenge),
  ...entries('Special', gameData.special.subcategories, gameData.special),
  ...entries('Items', gameData.itemCards),
  ...entries('Penalty', gameData.penaltyDeck)
];

export function newCustomCard(id) {
  return {
    key: id, group: 'Custom', ...defaults,
    card: { id, type: 'plain', custom: true, name: '', setup: '', tool: '' }
  };
}

function readOptions(value) {
  const copies = value?.copies;
  return {
    enabled: value?.enabled !== false,
    copies: Number.isInteger(copies) && copies >= 1 && copies <= MAX_COPIES ? copies : 1,
    frequency: [0.5, 1, 2, 3].includes(value?.frequency) ? value.frequency : 1
  };
}

export function customCardError(card) {
  const title = card.name.trim().replace(/\s+/g, ' ');
  if (!title || !card.setup.trim()) return 'Enter a card name and instructions.';
  if (title === '???' || gameData.itemCards.some(item => item.name.toLowerCase() === title.toLowerCase())) {
    return 'Choose a name other than an item name or ???.';
  }
  return '';
}

// Persist only overrides and user text. Built-in actions always come from gameData.
export function deckRows(settings) {
  const rows = catalog.map(entry => ({ ...entry, ...readOptions(settings?.changes?.[entry.key]) }));
  const ids = new Set();
  for (const data of Array.isArray(settings?.custom) ? settings.custom : []) {
    if (typeof data?.id !== 'string' || !/^custom-[\w-]+$/.test(data.id) || ids.has(data.id)) continue;
    if (typeof data.name !== 'string' || typeof data.setup !== 'string') continue;
    const row = newCustomCard(data.id);
    row.card.name = data.name.trim().slice(0, 40);
    row.card.setup = data.setup.trim().slice(0, 500);
    if (customCardError(row.card)) continue;
    if (CUSTOM_TOOLS.includes(data.tool)) row.card.tool = data.tool;
    ids.add(data.id);
    rows.push({ ...row, ...readOptions(data) });
  }
  return rows;
}

export function deckSettings(rows) {
  const changes = {};
  const custom = [];
  for (const row of rows) {
    const { card, enabled, copies, frequency } = row;
    if (card.custom) {
      custom.push({
        id: card.id, name: card.name.trim(), setup: card.setup.trim(), tool: card.tool,
        enabled, copies, frequency
      });
    } else if (!enabled || copies !== 1 || frequency !== 1) {
      changes[row.key] = { enabled, copies, frequency };
    }
  }
  return { changes, custom };
}

export function deckError(rows) {
  if (!rows.some(row => row.enabled && row.group === 'Penalty')) {
    return 'Enable at least one Penalty card for penalty draws.';
  }
  // Players can join or leave during a game, and items are optional.
  if (!rows.some(({ enabled, group, needsItems, card }) =>
    enabled && group !== 'Penalty' && !needsItems && !(card.minPlayers > 2) && !card.maxPlayers
  )) {
    return 'Enable a turn card that works for any group size without items, such as a Normal card.';
  }
  return '';
}

export function buildDeck(settings) {
  if (!settings) return gameData;
  const rows = deckRows(settings);
  if (deckError(rows)) return gameData;
  const pools = new Map();
  for (const { group, parent, enabled, copies, frequency, card } of rows) {
    if (!enabled) continue;
    const key = parent || (card.custom ? 'Normal' : group);
    if (!pools.has(key)) pools.set(key, []);
    for (let copy = 0; copy < copies; copy++) {
      pools.get(key).push(copy || frequency !== 1 ? { ...card, copy, frequency } : card);
    }
  }
  const withPool = parent => ({ ...parent, subcategories: pools.get(parent) || [] });
  return {
    normalDeck: pools.get('Normal') || [],
    penaltyDeck: pools.get('Penalty'),
    itemCards: pools.get('Items') || [],
    socialCards: gameData.socialCards.map(withPool),
    crowdChallenge: withPool(gameData.crowdChallenge),
    special: withPool(gameData.special)
  };
}

export function getCardDisplayValue(card) {
  if (typeof card === 'object' && card !== null) {
    return card.label || card.name || card.title || card.text || "";
  }
  return card;
}

const CARD_POPUP_TOOLS = {
  dice: 'Dice',
  'coin-flip': 'Coin Flip',
  'spin-wheel': 'Spin Wheel',
  'bombur-wheel': 'Wheel of Bombur',
  plinko: 'Plinko',
  'duck-race': 'Duck Race',
  roulette: 'Russian Roulette'
};

export function getCardPopupToolLabel(tool) {
  return Object.hasOwn(CARD_POPUP_TOOLS, tool) ? CARD_POPUP_TOOLS[tool] : '';
}

const OUTCOME_LABELS = {
  drink: 'Drink',
  give: 'Give',
  shot: 'Shot',
  shotgun: 'Shotgun',
  shot_combo: 'Shot + Shotgun'
};

const SHOT_KINDS = {
  shot: 'shot',
  shotgun: 'shotgun',
  'shot+shotgun': 'shot_combo'
};

/** Outcome row for a drink amount: a number, or Shot / Shotgun / Shot+Shotgun. */
export function drinkOutcome(who, amount) {
  if (typeof amount === 'number') return { who, kind: 'drink', amount };
  const kind = SHOT_KINDS[String(amount ?? '').replace(/\s+/g, '').toLowerCase()];
  return kind ? { who, kind } : { who, kind: 'drink', text: String(amount ?? '') };
}

export function getCardOutcomeLabel({ who, kind, amount, text }) {
  const outcome = text || [OUTCOME_LABELS[kind], amount].filter(value => value != null).join(' ');
  return [who, outcome].filter(Boolean).join(' · ');
}

export function getCardDurationLabel(duration) {
  if (!duration) return '';
  if (/^\d+$/.test(duration)) return `${duration} ${Number(duration) === 1 ? 'Turn' : 'Turns'}`;
  return String(duration);
}

export function getCardInstruction(card) {
  const setup = Array.isArray(card.setup) ? card.setup.join(' ') : card.setup;
  const outcomes = card.outcomes?.map(outcome => {
    const label = getCardOutcomeLabel(outcome);
    return outcome.condition ? `${outcome.condition}: ${label}.` : `${label}.`;
  });
  const duration = getCardDurationLabel(card.duration);
  return [
    setup || card.instruction,
    duration ? `Duration · ${duration}` : '',
    ...(outcomes || []),
    card.note
  ].filter(Boolean).join('\n');
}

export function findItemCard(itemCards, name) {
  return itemCards?.find(card => getCardDisplayValue(card) === name);
}

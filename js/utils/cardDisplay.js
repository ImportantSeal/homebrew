export function getCardDisplayValue(card) {
  if (typeof card === 'object' && card !== null) {
    return card.label || card.name || card.title || card.text || "";
  }
  return card;
}

const OUTCOME_LABELS = {
  drink: 'Drink',
  give: 'Give',
  shot: 'Shot',
  shotgun: 'Shotgun',
  shot_combo: 'Shot + Shotgun'
};

export function getCardOutcomeLabel({ who, kind, amount, text }) {
  const outcome = text || [OUTCOME_LABELS[kind], amount].filter(value => value != null).join(' ');
  return [who, outcome].filter(Boolean).join(' · ');
}

export function getCardInstruction(card) {
  const setup = Array.isArray(card.setup) ? card.setup.join(' ') : card.setup;
  const outcomes = card.outcomes?.map(outcome => {
    const label = getCardOutcomeLabel(outcome);
    return outcome.condition ? `${outcome.condition}: ${label}.` : `${label}.`;
  });
  return [setup || card.instruction, ...(outcomes || []), card.note].filter(Boolean).join('\n');
}

export function findItemCard(itemCards, name) {
  return itemCards?.find(card => getCardDisplayValue(card) === name);
}

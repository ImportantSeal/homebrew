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
  shotgun: 'Shotgun'
};

export function getCardOutcomeLabel({ who, kind, amount }) {
  const outcome = [OUTCOME_LABELS[kind], amount].filter(value => value != null).join(' ');
  return [who, outcome].filter(Boolean).join(' · ');
}

export function getCardInstruction(card) {
  const setup = Array.isArray(card.setup) ? card.setup.join(' ') : card.setup;
  const outcomes = card.outcomes?.map(outcome => `${outcome.condition}: ${getCardOutcomeLabel(outcome)}.`);
  return [setup || card.instruction, ...(outcomes || []), card.note].filter(Boolean).join('\n');
}

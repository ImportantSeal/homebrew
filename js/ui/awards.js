export function resolveLeader(snapshot, key) {
  const leaders = [];
  let bestValue = 0;

  snapshot.forEach((entry) => {
    const value = Number(entry?.[key] || 0);
    if (value <= 0) return;

    if (value > bestValue) {
      bestValue = value;
      leaders.length = 0;
      leaders.push(String(entry.playerName || ''));
      return;
    }

    if (value === bestValue) {
      leaders.push(String(entry.playerName || ''));
    }
  });

  if (!leaders.length || bestValue <= 0) return null;
  return {
    playerNames: leaders,
    value: bestValue
  };
}

const common = [
  ['bossDamage', '⚔️', 'Damage Dealer', 'Dealt the most damage to Krapula.'],
  ['drinksTaken', '🛡️', 'The Tank', 'Took the most drinks.'],
  ['drinksGiven', '🍹', 'The Bartender', 'Handed out the most drinks.']
];
const fightAwards = [
  ['combos', '🔥', 'Combo Closer', 'Finished the most team combos.'],
  ['assists', '🤝', 'Backstage Hero', 'Boosted the team most often.']
];
const gameAwards = [
  ['mysteryCardsSelected', '🔮', 'Wild Card', 'Picked the most mystery cards.'],
  ['penaltiesTaken', '🧲', 'Trouble Magnet', 'Found the penalty deck most often.']
];

function add(parent, tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  parent.appendChild(node);
  return node;
}

export function createAwards(scores, scope) {
  const list = document.createElement('ul');
  list.className = 'awards';
  list.setAttribute('aria-label', scope === 'fight' ? 'Fight awards' : 'Game awards');
  const categories = [...common, ...(scope === 'fight' ? fightAwards : gameAwards)];
  for (const [key, icon, title, reason] of categories) {
    const leader = resolveLeader(scores, key);
    if (!leader) continue;
    const item = add(list, 'li', 'award', '');
    add(item, 'span', 'award__icon', icon).setAttribute('aria-hidden', 'true');
    const copy = add(item, 'div', 'award__copy', '');
    add(copy, 'span', 'award__title', title);
    add(copy, 'strong', 'award__winner', leader.playerNames.join(' & '));
    add(copy, 'span', 'award__reason', reason);
  }
  return list;
}

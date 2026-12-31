import {
  BOSS_TURNS, FAIL_SHOTS, SUMMON_TARGET, COMBO_TYPES, COMBO_BONUS, bossCardPlay, bossWeakness
} from '../logic/bossFight.js';
import { restartClassAnimation } from '../utils/restartClassAnimation.js';

export function showBossHit(damage) {
  const portrait = document.querySelector('.boss-portrait');
  if (!portrait || !damage) return;
  portrait.dataset.hit = `−${damage}`;
  restartClassAnimation(portrait, 'boss-portrait--hit');
}

export function renderBoss(state) {
  const meter = document.getElementById('boss-meter');
  if (!meter) return;
  if (!state.bossEnabled && meter.hidden) return;
  const { charge, fight, gain, wins, escapes } = state.boss;
  const active = Boolean(fight);
  document.getElementById('game-container')?.classList.toggle('boss-fight', active);
  document.querySelectorAll('[data-boss-toggle]').forEach(toggle => {
    toggle.disabled = charge >= SUMMON_TARGET;
  });
  const last = document.getElementById('boss-last-play');
  last.hidden = !fight?.lastPlay;
  last.textContent = fight?.lastPlay || '';
  meter.hidden = !state.bossEnabled;
  if (meter.hidden) return;

  const name = document.getElementById('boss-name');
  const turn = document.getElementById('boss-turn');
  const value = document.getElementById('boss-value');
  const move = document.getElementById('boss-move');
  const modifiers = document.getElementById('boss-modifiers');
  const weakness = document.getElementById('boss-weakness');
  const weak = active && bossWeakness(fight);
  weakness.hidden = !weak;
  weakness.replaceChildren();
  if (weak) {
    const title = document.createElement('strong');
    title.textContent = weak.name;
    const effect = document.createElement('span');
    effect.textContent = `${weak.type} ${weak.effect} · ${fight.turn % 4 === 0 ? '2 turns' : 'this turn'}`;
    weakness.appendChild(title);
    weakness.appendChild(effect);
  }
  const progress = active ? fight.hp / fight.maxHP : charge / SUMMON_TARGET;
  document.getElementById('boss-fill').style.width = `${100 * progress}%`;
  meter.classList.toggle('boss-meter--low', active && progress <= 0.25);

  if (!active) {
    name.textContent = 'Krapula';
    turn.textContent = gain ? `+${gain}` : '';
    value.textContent = `${charge} / ${SUMMON_TARGET}`;
    move.classList.remove('boss-combo');
    turn.classList.remove('is-due');
    move.textContent = charge === SUMMON_TARGET ? 'Krapula arrives after this card!' : '';
    modifiers.textContent = wins || escapes ? `Cured ${wins} · Krapula won ${escapes}` : '';
    return;
  }

  const left = BOSS_TURNS - fight.turn + 1;
  name.textContent = 'Krapula';
  turn.textContent = left === 1 ? 'Last turn!' : `${left} turns left`;
  turn.classList.toggle('is-due', left === 1);
  value.textContent = `${fight.hp} HP`;
  move.classList.add('boss-combo');
  move.replaceChildren();
  const counter = document.createElement('strong');
  counter.textContent = `Combo ${fight.combo.length}/${COMBO_TYPES.length}`;
  move.appendChild(counter);
  for (const type of COMBO_TYPES) {
    const chip = document.createElement('span');
    const used = fight.combo.includes(type);
    chip.classList.toggle('is-used', used);
    const label = type === 'Everybody Drinks' ? 'Everybody' : type;
    chip.textContent = used ? `✓ ${label}` : label;
    move.appendChild(chip);
  }
  const reward = document.createElement('strong');
  reward.textContent = `+${COMBO_BONUS}`;
  reward.setAttribute('aria-label', `Combo bonus: ${COMBO_BONUS} damage`);
  move.appendChild(reward);
  const effects = [];
  if (fight.bonusPick) effects.push('Coffee · 2 picks');
  if (fight.powered) effects.push('Power Up ×2');
  if (fight.foodHits) effects.push(`Greasy Food +2 (${fight.foodHits} ${fight.foodHits === 1 ? 'hit' : 'hits'})`);
  if (left === 1) effects.push(`Defeat: ${FAIL_SHOTS} shots each`);
  modifiers.replaceChildren();
  for (const effect of effects) {
    const item = document.createElement('span');
    item.textContent = effect;
    modifiers.appendChild(item);
  }
}

export function bossCardDisplay(fight, card, playerCount) {
  if (card.special) return { label: card.name, hint: card.hint };
  const play = bossCardPlay(fight, card, playerCount);
  if (play.powerUp) return { label: 'Power Up', hint: 'Next hit ×2' };
  const label = play.all ? `Everybody drinks ${play.drink}` : play.drink ? `Drink ${play.drink}` : `Give ${play.give}`;
  if (play.bonus) return { label, hint: `Combo · ${play.damage} damage` };
  if (play.resisted) return { label, hint: `Resisted · ${play.damage} dmg` };
  if (play.weak && play.all) return { label, hint: `${play.damage} damage (+2)` };
  return { label, hint: `${play.damage} damage${play.doubled ? ' (×2)' : ''}` };
}

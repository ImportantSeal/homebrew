import { BOSS_HP, BOSS_TURNS, FAIL_SHOTS, SUMMON_TARGET, bossCardPlay } from '../logic/bossFight.js';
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
  last.hidden = !active;
  last.textContent = active ? fight.lastPlay || 'Pick a card to hit the boss.' : '';
  meter.hidden = !state.bossEnabled;
  if (meter.hidden) return;

  const name = document.getElementById('boss-name');
  const turn = document.getElementById('boss-turn');
  const value = document.getElementById('boss-value');
  const move = document.getElementById('boss-move');
  const modifiers = document.getElementById('boss-modifiers');
  const progress = active ? fight.hp / BOSS_HP : charge / SUMMON_TARGET;
  document.getElementById('boss-fill').style.width = `${100 * progress}%`;
  meter.classList.toggle('boss-meter--low', active && progress <= 0.25);

  if (!active) {
    name.textContent = 'Boss';
    turn.textContent = gain ? `+${gain}` : '';
    value.textContent = `${charge} / ${SUMMON_TARGET}`;
    move.classList.remove('is-due');
    move.textContent = charge === SUMMON_TARGET ? 'The boss comes after this card!' : '';
    modifiers.textContent = wins || escapes ? `Wins ${wins} · Losses ${escapes}` : '';
    return;
  }

  const left = BOSS_TURNS - fight.turn + 1;
  name.textContent = 'Varkhos';
  turn.textContent = left === 1 ? 'Last turn!' : `${left} turns left`;
  value.textContent = `${fight.hp} HP`;
  move.classList.toggle('is-due', left === 1);
  move.textContent = 'Drink or give. Every drink = 1 damage.';
  modifiers.textContent = `Boss alive at the end? Everyone drinks ${FAIL_SHOTS} shots.`;
}

export function bossCardDisplay(card) {
  const { drink, give, damage } = bossCardPlay(card);
  return { label: drink ? `Drink ${drink}` : `Give ${give}`, hint: `${damage} damage` };
}

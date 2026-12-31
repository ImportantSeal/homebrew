import {
  BOSS_HP, BOSS_TURNS, FAIL_SHOTS, SUMMON_TARGET, bossCardPlay, strikeOn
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
  last.hidden = !active;
  last.textContent = active ? fight.lastPlay || 'Pick a card to hit Krapula.' : '';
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
    name.textContent = 'Krapula';
    turn.textContent = gain ? `+${gain}` : '';
    value.textContent = `${charge} / ${SUMMON_TARGET}`;
    move.classList.remove('is-due');
    move.textContent = charge === SUMMON_TARGET ? 'Krapula arrives after this card!' : '';
    modifiers.textContent = wins || escapes ? `Cured ${wins} · Krapula won ${escapes}` : '';
    return;
  }

  const left = BOSS_TURNS - fight.turn + 1;
  name.textContent = 'Krapula';
  turn.textContent = left === 1 ? 'Last turn!' : `${left} turns left`;
  value.textContent = `${fight.hp} HP`;
  const warning = strikeWarning(state);
  move.classList.toggle('is-due', left === 1 || Boolean(warning?.now));
  move.textContent = left === 1
    ? `Last turn! Beat Krapula or everyone drinks ${FAIL_SHOTS} shots.`
    : warning?.text || 'Drink or give. Every drink = 1 damage.';
  modifiers.textContent = fight.powered
    ? 'Powered up! This hit does ×2.'
    : `Krapula still here at the end? Everyone drinks ${FAIL_SHOTS} shots.`;
}

function strikeWarning(state) {
  const { fight } = state.boss;
  const { players, currentPlayerIndex } = state;
  for (const [offset, when] of [[0, 'This turn'], [1, 'Next turn']]) {
    const strike = strikeOn(fight, fight.turn + offset);
    if (!strike) continue;
    let who = 'everyone';
    if (strike.target === 'one') who = offset ? players[(currentPlayerIndex + 1) % players.length].name : 'you';
    return { now: offset === 0, text: `${when}: Krapula hits ${who} – drink ${strike.drinks}` };
  }
  return null;
}

export function bossCardDisplay(fight, card) {
  const play = bossCardPlay(fight, card);
  if (play.powerUp) return { label: 'Power Up', hint: 'Next hit ×2' };
  const label = play.drink ? `Drink ${play.drink}` : `Give ${play.give}`;
  return { label, hint: `${play.damage} damage${play.doubled ? ' (×2)' : ''}` };
}

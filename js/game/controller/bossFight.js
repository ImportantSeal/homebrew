import {
  BOSS_HP, BOSS_TURNS, FAIL_SHOTS, STRIKE_MIN, STRIKE_MAX,
  beginBossFight, playBossCard, endBossFight
} from '../../logic/bossFight.js';
import { recordDrinkTaken, recordGiveDrinks } from '../../stats.js';
import { showBossHit } from '../../ui/bossFight.js';

const HEADACHES = ['Pounding headache!', 'The room is spinning!', 'Who turned the lights on?!', 'Ugh, the sun!'];

export function createBossController({ state, log, openActionScreen, finishTurn }) {
  const write = message => log(message, { kind: 'boss' });

  function show(title, card, options = {}) {
    openActionScreen(title, card.setup, {
      variant: 'boss', category: 'Boss Fight', card, closeLabel: 'OK', ...options
    });
  }

  function summon() {
    if (!beginBossFight(state)) return false;
    write(`Krapula is here! Drink it away (${BOSS_HP} HP) in ${BOSS_TURNS} turns.`);
    show('Krapula is here!', {
      setup: `Tomorrow's hangover showed up early. Krapula has ${BOSS_HP} HP. Drink it away together in ${BOSS_TURNS} turns.`,
      outcomes: [
        { text: 'Drink or give. Every drink = 1 damage.' },
        { text: 'Power Up: no damage now, but the next hit does ×2.' },
        { text: `Krapula hits back every 1–5 turns: one player or everyone drinks ${STRIKE_MIN}–${STRIKE_MAX}. The top bar warns you a turn early.` },
        { text: `Krapula still here after ${BOSS_TURNS} turns? Everyone drinks ${FAIL_SHOTS} shots.` }
      ]
    }, { deferIfOpen: true, closeLabel: 'Drink it away!' });
    return true;
  }

  function advance() {
    state.boss.fight.turn++;
    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    state.uiLocked = false;
    finishTurn();
  }

  function finishFight(fight) {
    const won = fight.hp === 0;
    const result = won
      ? `Krapula is gone! You drank it away in ${fight.turn} turns.`
      : `Krapula is still here with ${fight.hp} HP. Everyone drinks ${FAIL_SHOTS} shots!`;
    write(result);
    endBossFight(state);
    show(won ? 'Hangover cured!' : 'Krapula wins!', {
      setup: result,
      outcomes: won ? [] : [{ who: 'Everyone', kind: 'drink', text: `${FAIL_SHOTS} shots` }]
    }, { closeLabel: 'Back to the game' });
    state.uiLocked = false;
    finishTurn();
  }

  function strikeBack({ target, drinks }, index) {
    const hits = target === 'all' ? state.players.map((_, i) => i) : [index];
    hits.forEach(i => recordDrinkTaken(state, i, drinks));
    const who = target === 'all' ? 'Everyone' : state.players[index].name;
    const headache = HEADACHES[state.boss.fight.turn % HEADACHES.length];
    write(`Krapula hits back! ${headache} ${who} drinks ${drinks}.`);
    show('Krapula hits back!', {
      setup: `${headache} ${who} drinks ${drinks}.`,
      outcomes: [{ who, kind: 'drink', amount: drinks }]
    });
  }

  function select(card) {
    const fight = state.boss.fight;
    const index = state.currentPlayerIndex;
    const player = state.players[index].name;
    const { play, finished, strike } = playBossCard(fight, card, player);
    if (play.drink) recordDrinkTaken(state, index, play.drink);
    if (play.give) recordGiveDrinks(state, index, play.give);
    const action = play.powerUp ? 'Power Up' : play.drink ? `Drink ${play.drink}` : `Give ${play.give}`;
    write(`${action} — ${fight.lastPlay}`);
    if (finished) return finishFight(fight);
    showBossHit(play.damage);
    if (strike) strikeBack(strike, index);
    advance();
  }

  return { summon, select };
}

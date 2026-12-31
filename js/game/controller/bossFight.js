import {
  BOSS_TURNS, FAIL_SHOTS, COMBO_BONUS,
  beginBossFight, playBossCard, endBossFight
} from '../../logic/bossFight.js';
import { recordDrinkTaken, recordGiveDrinks } from '../../stats.js';
import { showBossHit } from '../../ui/bossFight.js';

export function createBossController({ state, log, openActionScreen, finishTurn }) {
  const write = message => log(message, { kind: 'boss' });

  function show(title, card, options = {}) {
    openActionScreen(title, card.setup, {
      variant: 'boss', category: 'Boss Fight', card, closeLabel: 'OK', ...options
    });
  }

  function summon() {
    if (!beginBossFight(state)) return false;
    const { maxHP, maxDrink } = state.boss.fight;
    write(`Krapula is here! Drink it away (${maxHP} HP) in ${BOSS_TURNS} turns.`);
    show('Krapula is here!', {
      setup: `Tomorrow's hangover showed up early. Krapula has ${maxHP} HP. Drink it away together in ${BOSS_TURNS} turns.`,
      outcomes: [
        { text: `Drink 1–${maxDrink} or give 1–3. Every drink = 1 damage.` },
        { text: 'Everybody Drinks: 1 each, 1 damage per player.' },
        { text: `Team combo: use all three attack types in any order for +${COMBO_BONUS} damage. Repeating a type restarts the combo.` },
        { text: 'Power Up keeps the combo and doubles the next hit’s base damage.' },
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

  function finishFight(fight, play) {
    const won = fight.hp === 0;
    const result = won
      ? `Krapula is gone! You drank it away in ${fight.turn} turns.`
      : `Krapula is still here with ${fight.hp} HP. Everyone drinks ${FAIL_SHOTS} shots!`;
    write(result);
    endBossFight(state);
    show(won ? 'Hangover cured!' : 'Krapula wins!', {
      setup: play.bonus ? [fight.lastPlay, result] : result,
      outcomes: won ? [] : [{ who: 'Everyone', kind: 'drink', text: `${FAIL_SHOTS} shots` }]
    }, { closeLabel: 'Back to the game' });
    state.uiLocked = false;
    finishTurn();
  }

  function select(card) {
    const fight = state.boss.fight;
    const index = state.currentPlayerIndex;
    const player = state.players[index].name;
    const { play, finished } = playBossCard(fight, card, player, state.players.length);
    if (play.all) state.players.forEach((_, i) => recordDrinkTaken(state, i, play.drink));
    else if (play.drink) recordDrinkTaken(state, index, play.drink);
    if (play.give) recordGiveDrinks(state, index, play.give);
    const action = play.powerUp ? 'Power Up' : play.drink ? `Drink ${play.drink}` : `Give ${play.give}`;
    write(play.all ? fight.lastPlay : `${action} — ${fight.lastPlay}`);
    if (finished) return finishFight(fight, play);
    showBossHit(play.damage);
    advance();
  }

  return { summon, select };
}

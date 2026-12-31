import {
  BOSS_HP, BOSS_TURNS, FAIL_SHOTS, beginBossFight, playBossCard, endBossFight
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
    write(`Boss fight! Kill Varkhos (${BOSS_HP} HP) in ${BOSS_TURNS} turns.`);
    show('Boss fight!', {
      setup: `Varkhos has ${BOSS_HP} HP. Kill it together in ${BOSS_TURNS} turns.`,
      outcomes: [
        { text: 'Drink or give. Every drink = 1 damage.' },
        { text: `Boss still alive after ${BOSS_TURNS} turns? Everyone drinks ${FAIL_SHOTS} shots.` }
      ]
    }, { deferIfOpen: true, closeLabel: 'Fight!' });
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
      ? `Varkhos is dead! You won in ${fight.turn} turns.`
      : `Varkhos survived with ${fight.hp} HP. Everyone drinks ${FAIL_SHOTS} shots!`;
    write(result);
    endBossFight(state);
    show(won ? 'You won!' : 'You lost!', {
      setup: result,
      outcomes: won ? [] : [{ who: 'Everyone', kind: 'drink', text: `${FAIL_SHOTS} shots` }]
    }, { closeLabel: 'Back to the game' });
    state.uiLocked = false;
    finishTurn();
  }

  function select(card) {
    const fight = state.boss.fight;
    const index = state.currentPlayerIndex;
    const player = state.players[index].name;
    const { play, finished } = playBossCard(fight, card, player);
    if (play.drink) recordDrinkTaken(state, index, play.drink);
    if (play.give) recordGiveDrinks(state, index, play.give);
    write(`${play.drink ? `Drink ${play.drink}` : `Give ${play.give}`} — ${fight.lastPlay}`);
    if (finished) return finishFight(fight);
    showBossHit(play.damage);
    advance();
  }

  return { summon, select };
}

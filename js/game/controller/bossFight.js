import {
  BOSS_TURNS, FAIL_SHOTS,
  beginBossFight, playBossCard, endBossFight
} from '../../logic/bossFight.js';
import { recordBossPlay, recordDrinkTaken, recordGiveDrinks } from '../../stats.js';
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
    const { maxHP } = state.boss.fight;
    write(`Krapula is here! Drink it away (${maxHP} HP) in ${BOSS_TURNS} turns.`);
    show('Krapula is here!', {
      setup: `Deal ${maxHP} damage together in ${BOSS_TURNS} turns. Mix up your attacks or Krapula learns to block them.`,
      note: `If Krapula survives, everyone takes ${FAIL_SHOTS} shots.`
    }, { deferIfOpen: true, closeLabel: 'Start fight' });
    return true;
  }

  function advance(keepTurn) {
    if (!keepTurn) {
      state.boss.fight.turn++;
      state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    }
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
      setup: won ? result : `Krapula survived with ${fight.hp} HP.`,
      awards: fight.scores,
      outcomes: won ? [] : [{ who: 'Everyone', kind: 'drink', text: `${FAIL_SHOTS} shots` }]
    }, { closeLabel: 'Back to the game' });
    state.uiLocked = false;
    finishTurn();
  }

  function select(card) {
    const fight = state.boss.fight;
    const index = state.currentPlayerIndex;
    const player = state.players[index].name;
    const hpBefore = fight.hp;
    const { play, finished, keepTurn } = playBossCard(fight, card, player, state.players.length, state.rng);
    recordBossPlay(state, play, hpBefore - fight.hp);
    if (play.all) state.players.forEach((_, i) => recordDrinkTaken(state, i, play.drink));
    else if (play.drink) recordDrinkTaken(state, index, play.drink);
    if (play.give) recordGiveDrinks(state, index, play.give);
    const action = play.powerUp ? 'Power Up' : play.drink ? `Drink ${play.drink}` : `Give ${play.give}`;
    write(play.all || play.special ? fight.lastPlay : `${action} — ${fight.lastPlay}`);
    if (finished) return finishFight(fight);
    showBossHit(play.damage);
    if (keepTurn && !fight.bonusPick) fight.lastPlay += ` Coffee: ${player} picks again!`;
    advance(keepTurn);
  }

  return { summon, select };
}

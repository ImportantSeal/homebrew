import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildStatsLeaderboardMessage,
  getStatsLeaderboardButtonLabel,
  resolveStatsLeaderboardTopic
} from '../js/statsLeaderboard.js';
import { getCardInstruction } from '../js/utils/cardDisplay.js';
import { gameData } from '../js/gameData.js';

function createMockState() {
  return {
    players: [
      { name: 'Aino' },
      { name: 'Beni' },
      { name: 'Caro' }
    ],
    stats: {
      players: [
        {
          playerName: 'Aino',
          cardsSelected: 8,
          mysteryCardsSelected: 1,
          drinksTaken: 5,
          drinksGiven: 2,
          penaltiesTaken: 1,
          kindCounts: {}
        },
        {
          playerName: 'Beni',
          cardsSelected: 9,
          mysteryCardsSelected: 4,
          drinksTaken: 2,
          drinksGiven: 7,
          penaltiesTaken: 2,
          kindCounts: {}
        },
        {
          playerName: 'Caro',
          cardsSelected: 6,
          mysteryCardsSelected: 0,
          drinksTaken: 0,
          drinksGiven: 1,
          penaltiesTaken: 5,
          kindCounts: {}
        }
      ],
      updatedAt: 0
    }
  };
}

test('resolveStatsLeaderboardTopic maps known stats cards and mystery pick wording', () => {
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Most Drinks Guess',
      'Everyone guesses who has taken the most drinks. Check Stats.'
    ),
    'drinks_taken_max'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Untouched Tank',
      'Check the Stats page. If your Drinks taken is 0, drink 9.'
    ),
    'player_drinks_taken'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Least Drunk Drinks',
      'The player with the fewest drinks so far drinks 1.'
    ),
    'drinks_taken_min'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Mystery Hunter',
      'Player with most mystery picks gives 2.'
    ),
    'mystery_picks_max'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Clean Sheet Punishment',
      'If your Penalties are 0, draw a Penalty Card.'
    ),
    'player_penalties'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'Give Count Guess',
      'Guess how many drinks you have given so far.'
    ),
    'player_drinks_given'
  );
  assert.equal(
    resolveStatsLeaderboardTopic(
      'No-Show Giver',
      'If your Drinks given is 0, drink 9.'
    ),
    'player_drinks_given'
  );
  assert.equal(resolveStatsLeaderboardTopic('Random Card', 'Everyone drinks 1.'), null);
});

test('Challenge cards with unrelated uses of mystery and pick have no mystery leaderboard', () => {
  const cards = gameData.socialCards.flatMap(deck => deck.subcategories);
  for (const name of ['Mystery Taste', 'Mystery Price']) {
    const card = cards.find(entry => entry.name === name);
    assert.equal(resolveStatsLeaderboardTopic(name, getCardInstruction(card)), null);
  }
});

test('buildStatsLeaderboardMessage prints related leaders', () => {
  const state = createMockState();

  const mystery = buildStatsLeaderboardMessage(state, 'mystery_picks_max');
  assert.match(mystery, /^Leaderboard \(Most mystery picks\): Beni \(4\)\.$/);

  const leastTaken = buildStatsLeaderboardMessage(state, 'drinks_taken_min');
  assert.match(leastTaken, /^Leaderboard \(Least drinks taken\): Caro \(0\)\.$/);

  const mix = buildStatsLeaderboardMessage(state, 'mix_total_max');
  assert.match(mix, /^Leaderboard \(Highest Drink \+ Give total\): Beni \(9\)\.$/);
});

test('Two-Horse Race reveals the two highest drink counts in descending order', () => {
  const state = createMockState();
  state.stats.players[2].drinksTaken = 6;
  const topic = 'drinks_taken_top_two';

  assert.equal(getStatsLeaderboardButtonLabel(topic), 'Show top 2 drinkers');
  assert.equal(buildStatsLeaderboardMessage(state, topic), 'Two-Horse Race: Caro (6), Aino (5).');

  state.stats.players[0].drinksTaken = 0;
  state.stats.players[1].drinksTaken = 0;
  assert.equal(buildStatsLeaderboardMessage(state, topic), 'Two-Horse Race: Caro (6), Aino (0).');
});

test('buildStatsLeaderboardMessage prints player-specific stat counts', () => {
  const state = createMockState();

  assert.equal(
    buildStatsLeaderboardMessage(state, 'player_drinks_taken', { playerIndex: 1 }),
    'Drink count: Beni has taken 2 drinks.'
  );

  assert.equal(
    buildStatsLeaderboardMessage(state, 'player_drinks_given', { playerIndex: 0 }),
    'Give count: Aino has given 2 drinks.'
  );

  assert.equal(
    buildStatsLeaderboardMessage(state, 'player_drinks_given', { playerIndex: 2 }),
    'Give count: Caro has given 1 drink.'
  );

  assert.equal(
    buildStatsLeaderboardMessage(state, 'player_penalties', { playerIndex: 0 }),
    'Penalty count: Aino has 1 penalty.'
  );
});

test('buildStatsLeaderboardMessage supports quickboard fallback', () => {
  const state = createMockState();
  const overview = buildStatsLeaderboardMessage(state, 'stats_overview');

  assert.match(overview, /^Stats quickboard:/);
  assert.match(overview, /Most drinks taken: Aino \(5\)/);
  assert.match(overview, /Most mystery picks: Beni \(4\)/);
  assert.match(overview, /Most penalties: Caro \(5\)/);
});

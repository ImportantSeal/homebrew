import { gameData } from './gameData.js';
import { buildDeck } from './logic/deckSettings.js';
import { createMirrorState } from './logic/mirror.js';
import { createFlowState } from './logic/flowMachine.js';
import { createBossState } from './logic/bossFight.js';
import { createObjectCardCycleState } from './logic/objectCardCycle.js';
import { ensurePlayerColor } from './utils/playerColors.js';

function createEffectSelectionState() {
  return {
    active: false,
    pending: null,
    cleanup: null,
    ui: null
  };
}

function createChoiceSelectionState() {
  return {
    active: false,
    pending: null
  };
}

function createPlayerState(player = {}, index = 0) {
  const normalizedName = typeof player?.name === 'string' ? player.name.trim() : '';
  const normalizedColor = typeof player?.color === 'string' ? player.color.trim() : '';

  const nextPlayer = {
    name: normalizedName || `Player ${index + 1}`,
    inventory: []
  };

  if (normalizedColor) {
    nextPlayer.color = normalizedColor;
  }

  return nextPlayer;
}

export function appendPlayer(state, rawName) {
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  if (!name) return { error: 'Enter a player name.' };
  if (state.players.some((player) => player.name === name)) {
    return { error: 'A player with this name is already in the game.' };
  }

  const player = createPlayerState({ name });
  ensurePlayerColor(player, state.players.length, state.players);
  state.players.push(player);
  return { player };
}

export function createInitialState() {
  return {
    players: [],
    includeItems: false,
    currentPlayerIndex: 0,
    pendingExtraTurns: [],
    resumeTurnIndex: null,
    bags: {},
    objectCardCycle: createObjectCardCycleState(),

    // UI / flow guards
    uiLocked: false,
    flow: createFlowState(),
    historyLogKind: null,
    backgroundScene: 'normal',
    reducedEffects: false,

    // Lights Out mode: 1-3 Mystery cards per deal instead of one
    lightsOut: false,
    bossEnabled: false,
    boss: createBossState(),

    // Penalty deck: 1st click reveals, 2nd click confirms (+ ends turn unless reset manually)
    penaltyConfirmArmed: false,

    // why penalty is currently shown (affects behavior)
    // 'deck' | 'card' | 'card_pending' | 'group' | 'group_pending' | 'redraw' | 'redraw_hold' | null
    penaltySource: null,

    // prevent log spam when player clicks cards while penalty must be confirmed
    penaltyHintShown: false,

    // which player the currently shown penalty belongs to
    penaltyRollPlayerIndex: null,

    // manual group-penalty queue (everyone/selected players roll one by one)
    penaltyGroup: null,

    // Ditto: pending effect per card index
    dittoPending: [null, null, null],

    // timed effects
    // Each effect: { id, type, remainingTurns, sourceIndex?, targetIndex?, createdBy? }
    effects: [],

    // when an effect needs a target pick
    effectSelection: createEffectSelectionState(),

    // when a card action needs a forced option pick
    choiceSelection: createChoiceSelectionState(),

    // card-bound Plinko keeps the current turn active until its session completes
    plinkoPending: null,

    // static game data
    ...gameData,

    // game-runtime state
    currentCards: [],
    revealed: [true, true, true],
    dittoActive: [false, false, false],
    hiddenIndexes: [],
    redrawUsed: false,
    cardHistory: [],
    historyEntryCount: 0,
    penaltyCard: null,
    penaltyShown: false,
    stats: {
      players: [],
      updatedAt: 0
    },

    mirror: createMirrorState()
  };
}

export function resetStateForNewGame(stateObj, options = {}) {
  if (!stateObj || typeof stateObj !== 'object') return createInitialState();

  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(options, key);
  const freshState = createInitialState();
  const sourcePlayers = hasOwn('players') ? options.players : stateObj.players;
  const includeItems = hasOwn('includeItems') ? options.includeItems : stateObj.includeItems;
  const reducedEffects = hasOwn('reducedEffects') ? options.reducedEffects : stateObj.reducedEffects;
  const lightsOut = hasOwn('lightsOut') ? options.lightsOut : stateObj.lightsOut;
  const bossEnabled = hasOwn('bossEnabled') ? options.bossEnabled : stateObj.bossEnabled;
  const rng = hasOwn('rng') ? options.rng : stateObj.rng;
  const deckSettings = stateObj.deckSettings;

  const players = Array.isArray(sourcePlayers)
    ? sourcePlayers.map((player, index) => createPlayerState(player, index))
    : [];

  Object.keys(stateObj).forEach((key) => {
    delete stateObj[key];
  });

  Object.assign(stateObj, freshState, {
    players,
    includeItems: Boolean(includeItems),
    reducedEffects: Boolean(reducedEffects),
    lightsOut: Boolean(lightsOut),
    bossEnabled: Boolean(bossEnabled)
  });

  if (rng !== undefined) {
    stateObj.rng = rng;
  }

  if (deckSettings) {
    Object.assign(stateObj, buildDeck(deckSettings), { deckSettings });
  }

  return stateObj;
}

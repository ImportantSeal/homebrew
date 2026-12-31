// homebrew/js/game/controller.js

import { appendPlayer, createInitialState, resetStateForNewGame } from '../state.js';
import { addHistoryEntry, clearHistoryEntries } from '../cardHistory.js';
import { addPlayerStats, resetStats } from '../stats.js';

import { createBag } from '../utils/random.js';
import { resolveRng } from '../utils/rng.js';
import { ensurePlayerColors, getPlayerColorByIndex } from '../utils/playerColors.js';

import { dealTurnCards } from '../logic/deck.js';
import { chargeBoss, SUMMON_TARGET } from '../logic/bossFight.js';
import { renderBoss } from '../ui/bossFight.js';
import { advanceTurnOrder } from '../logic/turnOrder.js';
import { hidePenaltyCard } from '../logic/penalty.js';
import { tickEffects, expireEffectsAtTurnStart, cancelTargetedEffectSelection, applyDrinkEvent } from '../logic/effects.js';
import { EFFECT_TYPES } from '../logic/actionEffectRegistry.js';
import {
  isChoiceSelectionActive,
  isCardPenaltyPending,
  isEffectSelectionActive,
  isGroupPenaltyPending,
  isPenaltyConfirmRequired,
  isPenaltyFlowActive as isUnifiedPenaltyFlowActive,
  isPenaltyOpen,
  isPenaltySource,
  isRedrawHoldPenaltyOpen,
  PENALTY_SOURCES
} from '../logic/flowMachine.js';
import { enableLeaveGuard } from '../navigationGuard.js';

import { initCards, renderCards } from '../ui/cards.js';
import { renderTurnOrder } from '../ui/turnOrder.js';
import { isCardActionModalOpen, showCardActionModal } from '../ui/cardActionModal.js';
import { setBaseBackgroundScene, syncBackgroundScene } from '../ui/backgroundScene.js';
import { createDvdBouncer, isDvdBouncerAvailable } from '../ui/dvdBouncer.js';
import { createUiSounds } from '../ui/sounds.js';
import { playSaviorEffect } from '../ui/saviorEffect.js';

import {
  showGameContainer,
  focusCurrentTurnPlayer,
  setUndoTurnAvailable,
  bindUndoTurnClick,
  setPenaltyDrawIndicator,
  setNextActionNotification,
  getCardContainerEl,
  getPrimaryCardEl,
  bindRedrawClick,
  bindPenaltyRefreshClick,
  bindPenaltyDeckClick,
  bindTurnOrderPlayerClick,
  bindTurnOrderRemoveClick,
  bindAddPlayerForm,
  bindAudioMuteToggle,
  bindAudioVolumeChange,
  initModeToggles,
  bindBomburToggleChange,
  bindBomburMuteToggle,
  bindBomburVolumeChange,
  setAudioMuteState,
  setAudioVolumeValue,
  getAudioVolumeValue,
  setBomburAvailability,
  setBomburToggleState,
  getBomburToggleState,
  setBomburMuteState,
  setBomburVolumeValue,
  getBomburVolumeValue,
  getPenaltyDeckEl,
  setItemsPanelVisibility
} from '../ui/uiFacade.js';

import { createEffectsPanelController } from './controller/effectsPanel.js';
import { createCardHandlers } from './controller/cardHandlers.js';
import { createItemsController } from './controller/itemsController.js';
import { createPlayerRemovalController } from './controller/playerRemoval.js';
import { createTurnUndo } from './controller/turnUndo.js';
import { createBossController } from './controller/bossFight.js';
import { buildEffectEndNotice } from './controller/effectNotices.js';
import { guardPendingDitto } from './controller/cardHandlers/guards.js';

const TIMING = {
  PENALTY_UNLOCK_MS: 350,
  MYSTERY_REVEAL_UNLOCK_MS: 700,
  DITTO_DOUBLECLICK_GUARD_MS: 1000,
  REDRAW_REFRESH_MS: 1000
};

const AUDIO_STORAGE_KEYS = {
  muted: 'homebrew.audio.muted',
  volume: 'homebrew.audio.volume'
};
const LIGHTS_OUT_STORAGE_KEY = 'homebrew.lightsOut';
const BOMBUR_STORAGE_KEY = 'homebrew.bombur.enabled';
const BOMBUR_AUDIO_STORAGE_KEYS = {
  muted: 'homebrew.bombur.audio.muted',
  volume: 'homebrew.bombur.audio.volume'
};

function clamp01(value) {
  if (!Number.isFinite(value)) return 1;
  return Math.min(1, Math.max(0, value));
}

function loadAudioPrefs() {
  if (typeof localStorage === 'undefined') {
    return { muted: false, volume: 1 };
  }

  try {
    const mutedRaw = localStorage.getItem(AUDIO_STORAGE_KEYS.muted);
    const volumeRaw = Number.parseFloat(localStorage.getItem(AUDIO_STORAGE_KEYS.volume) || '1');
    const muted = mutedRaw === 'true';
    const volume = clamp01(volumeRaw);
    return { muted, volume };
  } catch {
    return { muted: false, volume: 1 };
  }
}

function saveAudioPrefs({ muted, volume }) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(AUDIO_STORAGE_KEYS.muted, muted ? 'true' : 'false');
    localStorage.setItem(AUDIO_STORAGE_KEYS.volume, String(clamp01(volume)));
  } catch {
    // Ignore persistence failures (private mode, storage disabled, etc.)
  }
}

function loadLightsOut() {
  if (typeof localStorage === 'undefined') return false;

  try {
    return localStorage.getItem(LIGHTS_OUT_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveLightsOut(enabled) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(LIGHTS_OUT_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore persistence failures (private mode, storage disabled, etc.)
  }
}

function loadBomburEnabled() {
  if (typeof localStorage === 'undefined') return false;

  try {
    return localStorage.getItem(BOMBUR_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function saveBomburEnabled(enabled) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(BOMBUR_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // Ignore persistence failures (private mode, storage disabled, etc.)
  }
}

function loadBomburAudioPrefs() {
  if (typeof localStorage === 'undefined') return { muted: false, volume: 1 };

  try {
    const muted = localStorage.getItem(BOMBUR_AUDIO_STORAGE_KEYS.muted) === 'true';
    const volumeRaw = Number.parseFloat(localStorage.getItem(BOMBUR_AUDIO_STORAGE_KEYS.volume) || '1');
    return { muted, volume: clamp01(volumeRaw) };
  } catch {
    return { muted: false, volume: 1 };
  }
}

function saveBomburAudioPrefs({ muted, volume }) {
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(BOMBUR_AUDIO_STORAGE_KEYS.muted, muted ? 'true' : 'false');
    localStorage.setItem(BOMBUR_AUDIO_STORAGE_KEYS.volume, String(clamp01(volume)));
  } catch {
    // Ignore persistence failures (private mode, storage disabled, etc.)
  }
}

function formatCornerLabel(corner) {
  return String(corner || '')
    .trim()
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase()) || 'Corner';
}

export function createGameController({ initialState = createInitialState() } = {}) {
  const state = initialState && typeof initialState === 'object'
    ? initialState
    : createInitialState();
  let penaltyDeckSizeSyncBound = false;
  let penaltyDeckSizeSyncFrame = 0;
  let lastPenaltyDeckWidth = '';
  const turnUndo = createTurnUndo(state, setUndoTurnAvailable);

function resolveHistoryLogKind(options = {}) {
  if (options && typeof options === 'object' && typeof options.kind === 'string') {
    const explicitKind = options.kind.trim();
    if (explicitKind) return explicitKind;
  }

  if (typeof state.historyLogKind === 'string') {
    const contextualKind = state.historyLogKind.trim();
    if (contextualKind) return contextualKind;
  }

  return null;
}

function log(message, options = {}) {
  const safeOptions = options && typeof options === 'object' ? { ...options } : {};
  const kind = resolveHistoryLogKind(safeOptions);
  if (kind) {
    safeOptions.kind = kind;
  } else {
    delete safeOptions.kind;
  }
  return addHistoryEntry(state, message, safeOptions);
}

function currentPlayer() {
  return state.players[state.currentPlayerIndex];
}

function playerName(index) {
  const p = state.players?.[index];
  if (p && p.name) return p.name;
  const safeIndex = Number.isFinite(index) ? index : 0;
  return `Player ${safeIndex + 1}`;
}

function getValidQueuedPenaltyEntries(group) {
  const playerCount = Array.isArray(state.players) ? state.players.length : 0;
  if (!group?.active || group.mode === 'shared' || !Array.isArray(group.queue)) return [];

  return group.queue
    .map((playerIndex, queueIndex) => ({ playerIndex, queueIndex }))
    .filter(({ playerIndex }) => (
      Number.isInteger(playerIndex)
      && playerIndex >= 0
      && playerIndex < playerCount
    ));
}

function getPendingGroupPenaltyQueueIndex(group, entries) {
  const cursor = Number.isInteger(group?.cursor) && group.cursor >= 0 ? group.cursor : 0;
  const entry = entries.find(({ queueIndex }) => queueIndex >= cursor);
  return entry?.queueIndex ?? null;
}

function getOpenGroupPenaltyQueueIndex(group, entries) {
  const targetIndex = state.penaltyRollPlayerIndex;
  if (!Number.isInteger(targetIndex)) return null;

  const cursor = Number.isInteger(group?.cursor) && group.cursor >= 0 ? group.cursor : 0;
  const entryFromCursor = entries.find(({ playerIndex, queueIndex }) => (
    playerIndex === targetIndex && queueIndex >= cursor
  ));
  if (entryFromCursor) return entryFromCursor.queueIndex;

  const fallbackEntry = entries.find(({ playerIndex }) => playerIndex === targetIndex);
  return fallbackEntry?.queueIndex ?? null;
}

function getActivePenaltyDrawDetails() {
  const group = state.penaltyGroup;
  const entries = getValidQueuedPenaltyEntries(group);
  if (!entries.length) return null;

  const queueIndex = state.penaltyShown && isPenaltySource(state, PENALTY_SOURCES.GROUP)
    ? getOpenGroupPenaltyQueueIndex(group, entries)
    : (isGroupPenaltyPending(state) ? getPendingGroupPenaltyQueueIndex(group, entries) : null);
  if (!Number.isInteger(queueIndex)) return null;

  const activeEntry = entries.find((entry) => entry.queueIndex === queueIndex);
  if (!activeEntry) return null;

  const position = entries.findIndex((entry) => entry.queueIndex === queueIndex) + 1;
  return {
    name: playerName(activeEntry.playerIndex),
    color: getPlayerColorByIndex(state.players, activeEntry.playerIndex),
    position,
    total: entries.length
  };
}

function getPenaltyRollTargetName() {
  const targetIndex = Number.isInteger(state.penaltyRollPlayerIndex)
    ? state.penaltyRollPlayerIndex
    : state.currentPlayerIndex;
  return playerName(targetIndex);
}

function isSharedPenaltyPending() {
  return (
    isCardPenaltyPending(state)
    && state.penaltyGroup?.active
    && state.penaltyGroup.mode === 'shared'
  );
}

function getNextActionNotification(penaltyDraw = null) {
  if (isChoiceSelectionActive(state)) {
    return {
      meta: 'Next action',
      message: 'Choose an option in the card action window to continue.',
      variant: 'choice'
    };
  }

  if (isEffectSelectionActive(state)) {
    return {
      meta: 'Next action',
      message: 'Pick a target player from the player list to continue.',
      variant: 'choice'
    };
  }

  if (state.plinkoPending) {
    return {
      meta: 'Next action',
      message: 'Complete the card\'s Plinko action to continue.',
      variant: 'choice'
    };
  }

  if (isRedrawHoldPenaltyOpen(state)) {
    return {
      meta: 'Next action',
      message: 'Close the Redraw penalty window to continue.',
      variant: 'penalty'
    };
  }

  if (isGroupPenaltyPending(state)) {
    const targetName = penaltyDraw?.name || getPenaltyRollTargetName();
    return {
      meta: penaltyDraw ? `Penalty ${penaltyDraw.position}/${penaltyDraw.total}` : 'Next action',
      message: `Click the Penalty Deck to roll ${targetName}'s penalty card.`,
      variant: 'penalty'
    };
  }

  if (isSharedPenaltyPending()) {
    return {
      meta: 'Next action',
      message: `Click the Penalty Deck to roll one penalty for ${state.penaltyGroup.targetLabel || 'everyone'}.`,
      variant: 'penalty'
    };
  }

  if (isCardPenaltyPending(state)) {
    const targetName = getPenaltyRollTargetName();
    return {
      meta: 'Next action',
      message: `Click the Penalty Deck to roll ${targetName}'s penalty card.`,
      variant: 'penalty'
    };
  }

  if (state.penaltyShown && isPenaltyConfirmRequired(state)) {
    const targetName = penaltyDraw?.name || getPenaltyRollTargetName();
    return {
      meta: 'Next action',
      message: `Click the Penalty Deck again to confirm ${targetName}'s penalty and continue.`,
      variant: 'penalty'
    };
  }

  if (state.penaltyShown && isPenaltySource(state, PENALTY_SOURCES.REDRAW)) {
    return {
      meta: 'Next action',
      message: 'Click the Penalty Deck again to close this preview.',
      variant: 'penalty'
    };
  }

  if (state.penaltyShown && isPenaltyOpen(state)) {
    return {
      meta: 'Next action',
      message: 'Click the Penalty Deck again to confirm and continue.',
      variant: 'penalty'
    };
  }

  const player = currentPlayer();
  if (player?.dittoExtraTurn && !state.boss?.fight && !state.dittoActive.some(Boolean)) {
    return {
      meta: 'Ditto · Hijacked Turn',
      message: `${player.name}, play one card. You get a bonus turn after this one.`,
      variant: 'ditto'
    };
  }

  return null;
}

function renderFlowStatus() {
  const penaltyDraw = getActivePenaltyDrawDetails();
  setPenaltyDrawIndicator(penaltyDraw);
  setNextActionNotification(getNextActionNotification(penaltyDraw));
}

function renderTurnHeader() {
  renderFlowStatus();
  renderTurnOrder(state);
  renderBoss(state);
}

function isPenaltyFlowActive() {
  return isUnifiedPenaltyFlowActive(state);
}

function lockUI() {
  state.uiLocked = true;
}

function unlockUI() {
  state.uiLocked = false;
}

function unlockAfter(ms) {
  setTimeout(() => {
    state.uiLocked = false;
  }, ms);
}

function openActionScreen(title, message = "", options = {}) {
  showCardActionModal({
    title,
    message,
    fallbackMessage: "Check Card History for details.",
    ...options
  });
}

function syncPenaltyDeckSizeToCards() {
  penaltyDeckSizeSyncFrame = 0;

  const penaltyDeckEl = getPenaltyDeckEl();
  const cardEl = getPrimaryCardEl();
  if (!penaltyDeckEl || !cardEl) return;

  const cardRect = cardEl.getBoundingClientRect();
  const panel = penaltyDeckEl.closest(".left-panel");
  const panelStyles = panel ? window.getComputedStyle(panel) : null;
  const panelPaddingX = panelStyles
    ? (parseFloat(panelStyles.paddingLeft || "0") + parseFloat(panelStyles.paddingRight || "0"))
    : 0;
  const panelClientWidth = panel ? Number(panel.clientWidth || 0) : 0;
  const panelInnerWidth = panel ? Math.max(0, panelClientWidth - panelPaddingX) : 0;

  if (cardRect.width > 0) {
    const targetWidth = panelInnerWidth > 0
      ? Math.min(cardRect.width, panelInnerWidth)
      : cardRect.width;
    const nextWidth = `${Math.round(targetWidth)}px`;
    if (nextWidth === lastPenaltyDeckWidth && penaltyDeckEl.style.width === nextWidth) return;
    penaltyDeckEl.style.width = nextWidth;
    lastPenaltyDeckWidth = nextWidth;
  }
}

function schedulePenaltyDeckSizeSync() {
  if (penaltyDeckSizeSyncFrame) return;
  penaltyDeckSizeSyncFrame = requestAnimationFrame(syncPenaltyDeckSizeToCards);
}

function bindPenaltyDeckSizeSync() {
  if (penaltyDeckSizeSyncBound) return;
  penaltyDeckSizeSyncBound = true;

  window.addEventListener("resize", schedulePenaltyDeckSizeSync);

  if (typeof ResizeObserver !== "undefined") {
    const cardContainer = getCardContainerEl();
    if (cardContainer) {
      const observer = new ResizeObserver(schedulePenaltyDeckSizeSync);
      observer.observe(cardContainer);
    }
  }
}

const effectsPanelController = createEffectsPanelController({
  state,
  log,
  playerName,
  onManualChange: turnUndo.forgetPreviousTurn
});

function renderEffectsPanel() {
  renderFlowStatus();
  effectsPanelController.renderEffectsPanel();
}

const { renderItems } = createItemsController({
  state,
  log,
  renderTurnHeader,
  renderEffectsPanel,
  updateTurn: (expiredEffects, lastPlayerIndex) => {
    expiredEffects.forEach(effect => showEffectEnded(effect, lastPlayerIndex));
    finishTurn();
  },
  onItemUsed: turnUndo.forgetPreviousTurn
});

const { onTurnOrderPlayerRemoveClick } = createPlayerRemovalController({
  state,
  log,
  playerName,
  renderTurnHeader,
  renderItems,
  renderEffectsPanel,
  updateTurn,
  onPlayersChanged: resetUndoAfterRosterChange,
  syncPenaltyDeckSizeToCards: schedulePenaltyDeckSizeSync,
  isPenaltyFlowActive
});

const { rng } = turnUndo;

const uiSounds = createUiSounds();
const savedAudioPrefs = loadAudioPrefs();
const savedBomburAudioPrefs = loadBomburAudioPrefs();
uiSounds.setMuted(savedAudioPrefs.muted);
uiSounds.setMasterVolume(savedAudioPrefs.volume);
uiSounds.setBomburMuted(savedBomburAudioPrefs.muted);
uiSounds.setBomburVolume(savedBomburAudioPrefs.volume);
setAudioMuteState(savedAudioPrefs.muted);
setAudioVolumeValue(savedAudioPrefs.volume * 100);
setBomburMuteState(savedBomburAudioPrefs.muted);
setBomburVolumeValue(savedBomburAudioPrefs.volume * 100);
state.lightsOut = loadLightsOut();
// Applies from the next deal, so cards already on the table stay as they are.
initModeToggles('[data-lights-out-toggle]', state.lightsOut, (enabled) => {
  state.lightsOut = enabled;
  saveLightsOut(enabled);
});
initModeToggles('[data-boss-toggle]', state.bossEnabled, (enabled) => {
  if (state.boss.charge === SUMMON_TARGET) return;
  state.bossEnabled = enabled;
  turnUndo.forgetPreviousTurn();
  renderBoss(state);
});
const bossController = createBossController({ state, log, openActionScreen, finishTurn });
let bomburEnabled = loadBomburEnabled();
setBomburAvailability(isDvdBouncerAvailable());
setBomburToggleState(bomburEnabled);

const { onRedrawClick, onPenaltyRefreshClick, onPenaltyDeckClick, onCardClick } = createCardHandlers({
  state,
  timing: TIMING,
  createBag,
  rng,
  log,
  currentPlayer,
  playerName,
  nextPlayer,
  lockUI,
  unlockUI,
  unlockAfter,
  renderEffectsPanel,
  renderItems,
  renderTurnOrder,
  resetCards,
  openActionScreen,
  onBossCard: bossController.select,
  onCardSelected: ({ phase }) => {
    turnUndo.forgetPreviousTurn();
    uiSounds.playSelect();
    if (state.bossEnabled && (phase === 'plain' || phase === 'object-draw')) {
      chargeBoss(state);
      renderBoss(state);
    }
  },
  onPenaltyDeckAction: turnUndo.forgetPreviousTurn,
  onDittoTriggered: () => uiSounds.playDitto(),
  onSaviorTriggered: ({ playerIndex, everybody = false } = {}) => {
    playSaviorEffect({
      playerName: everybody || !Number.isInteger(playerIndex) ? '' : playerName(playerIndex),
      everybody
    });
    uiSounds.playSavior();
  }
});

const dvdBouncer = createDvdBouncer({
  containerSelector: '#game-container',
  imageSrc: 'images/dvd.png',
  imageAlt: 'DVD logo',
  onWallHit: () => {
    uiSounds.playWallHit();
  },
  onCornerHit: ({ corner }) => {
    uiSounds.playCornerHit();
    if (!Array.isArray(state.players) || state.players.length < 1) return;

    const cornerLabel = formatCornerLabel(corner);
    const spin = corner === 'top-left' || corner === 'top-right';
    const kind = corner === 'bottom-left' ? 'shotgun' : 'shot';
    const instruction = spin
      ? 'Spin the Wheel of Bombur once for everyone.'
      : kind === 'shotgun' ? 'Everyone does a shotgun.' : 'Everyone takes 1 shot.';
    log(`Bombur corner hit (${cornerLabel}): ${instruction}`, { kind: spin ? 'special' : 'shot' });
    openActionScreen(
      'Corner Hit',
      `Bombur landed perfectly on ${cornerLabel}. ${instruction}`,
      {
        card: {
          setup: `Bombur landed perfectly on ${cornerLabel}.`,
          ...(spin
            ? { tool: 'bombur-wheel', note: instruction }
            : { outcomes: [{ who: 'Everyone', kind }] })
        },
        variant: 'penalty',
        deferIfOpen: true,
        closeLabel: spin ? 'Close' : 'Cheers'
      }
    );
  }
});

function syncBomburBouncer() {
  if (!isDvdBouncerAvailable()) {
    setBomburAvailability(false);
    setBomburToggleState(false);
    dvdBouncer.remove();
    return;
  }

  setBomburAvailability(true);
  setBomburToggleState(bomburEnabled);

  if (bomburEnabled) {
    dvdBouncer.start();
  } else {
    dvdBouncer.remove();
  }
}

function startGame() {
  cancelTargetedEffectSelection(state);
  turnUndo.reset(state.rng === rng ? undefined : resolveRng(state.rng));
  resetStateForNewGame(state, { rng });
  enableLeaveGuard();
  ensurePlayerColors(state.players);
  clearHistoryEntries(state);
  resetStats(state);

  initGameView();
  setupEventListeners();
  updateTurn();
}

function initGameView() {
  uiSounds.arm();
  showGameContainer();
  initCards((index, event) => {
    if (!state.bossEnabled || !isCardActionModalOpen()) onCardClick(index, event);
  });
  syncBackgroundScene(state);
  syncBomburBouncer();
  bindPenaltyDeckSizeSync();
  schedulePenaltyDeckSizeSync();
  hidePenaltyCard(state);
}

function setupEventListeners() {
  bindUndoTurnClick(undoTurn);
  bindRedrawClick(() => !state.boss.fight && onRedrawClick());
  bindPenaltyRefreshClick(() => !state.boss.fight && onPenaltyRefreshClick());
  bindPenaltyDeckClick(() => !state.boss.fight && onPenaltyDeckClick());
  bindTurnOrderPlayerClick(onTurnOrderPlayerClick);
  bindTurnOrderRemoveClick(onTurnOrderPlayerRemoveClick);
  bindAddPlayerForm(addPlayerToGame);
  bindAudioMuteToggle(() => {
    const nextMuted = !uiSounds.getMuted();
    uiSounds.setMuted(nextMuted);
    setAudioMuteState(nextMuted);
    saveAudioPrefs({ muted: nextMuted, volume: uiSounds.getMasterVolume() });
  });
  bindAudioVolumeChange(() => {
    const volumePercent = getAudioVolumeValue();
    const volume = clamp01(volumePercent / 100);
    uiSounds.setMasterVolume(volume);

    if (volumePercent === 0 && !uiSounds.getMuted()) {
      uiSounds.setMuted(true);
    } else if (volumePercent > 0 && uiSounds.getMuted()) {
      uiSounds.setMuted(false);
    }

    const nextMuted = uiSounds.getMuted();

    setAudioMuteState(nextMuted);
    saveAudioPrefs({ muted: nextMuted, volume });
  });
  bindBomburToggleChange(() => {
    if (!isDvdBouncerAvailable()) {
      syncBomburBouncer();
      return;
    }

    bomburEnabled = getBomburToggleState();
    saveBomburEnabled(bomburEnabled);
    syncBomburBouncer();
  });
  bindBomburMuteToggle(() => {
    const nextMuted = !uiSounds.getBomburMuted();
    uiSounds.setBomburMuted(nextMuted);
    setBomburMuteState(nextMuted);
    saveBomburAudioPrefs({ muted: nextMuted, volume: uiSounds.getBomburVolume() });
  });
  bindBomburVolumeChange(() => {
    const volumePercent = getBomburVolumeValue();
    const volume = clamp01(volumePercent / 100);
    uiSounds.setBomburVolume(volume);

    if (volumePercent === 0 && !uiSounds.getBomburMuted()) {
      uiSounds.setBomburMuted(true);
    } else if (volumePercent > 0 && uiSounds.getBomburMuted()) {
      uiSounds.setBomburMuted(false);
    }

    const nextMuted = uiSounds.getBomburMuted();
    setBomburMuteState(nextMuted);
    saveBomburAudioPrefs({ muted: nextMuted, volume });
  });
}

function addPlayerToGame(name) {
  if (state.boss.fight && state.uiLocked) return 'Finish the boss move first.';
  const { player, error } = appendPlayer(state, name);
  if (error) return error;

  addPlayerStats(state, state.players.length - 1);
  log(`${player.name} joined the game.`);
  resetUndoAfterRosterChange();
  renderTurnHeader();
  renderItems();
  schedulePenaltyDeckSizeSync();
  return '';
}

function onTurnOrderPlayerClick(playerBtn) {
  if (state.boss.fight) return;
  const rawIndex = Number(playerBtn?.dataset?.index);
  if (!Number.isInteger(rawIndex)) return;

  if (state.uiLocked) return;
  if (guardPendingDitto(state, log)) return;
  if (isPenaltyFlowActive()) return;
  if (isChoiceSelectionActive(state)) return;
  if (isEffectSelectionActive(state)) return;

  jumpToPlayerTurn(rawIndex);
}

function jumpToPlayerTurn(targetIndex) {
  const playerCount = state.players.length;
  if (playerCount === 0) return;
  if (targetIndex < 0 || targetIndex >= playerCount) return;
  if (targetIndex === state.currentPlayerIndex) return;
  if (state.uiLocked || isPenaltyFlowActive()) return;
  if (Number.isInteger(state.resumeTurnIndex)) {
    log("Finish the Drawing Straws extra turn before switching players.");
    return;
  }

  const fromName = playerName(state.currentPlayerIndex);
  const toName = playerName(targetIndex);

  // Manual switch should not stay locked from previous animation flow.
  state.uiLocked = false;
  state.currentPlayerIndex = targetIndex;

  log(`Turn manually switched: ${fromName} -> ${toName}.`);
  finishTurn();
}

function showEffectEnded(effect, lastPlayerIndex) {
  const { title, card } = buildEffectEndNotice(state, effect, lastPlayerIndex);
  if (effect.type === EFFECT_TYPES.PRESSURE_COOKER) {
    const outcome = card.outcomes[0];
    const drink = applyDrinkEvent(state, lastPlayerIndex, outcome.amount, title, log);
    if (drink) outcome.amount = drink.amount;
  }
  openActionScreen(title, card.setup, {
    category: 'Effect Ended',
    card,
    deferIfOpen: true
  });
}

function nextPlayer() {
  // End-of-turn timing: tick active effects once per finished turn.
  const lastPlayerIndex = state.currentPlayerIndex;
  tickEffects(state, log).forEach(effect => showEffectEnded(effect, lastPlayerIndex));

  const p = currentPlayer();
  const repeat = p.dittoExtraTurn ? 'dittoExtraTurn' : p.extraLife ? 'extraLife' : null;
  if (repeat) {
    const message = repeat === 'dittoExtraTurn'
      ? `${p.name} takes their Ditto bonus turn.`
      : `${p.name} uses Extra Life to keep their turn.`;
    const nextExtraTurn = state.pendingExtraTurns[0];
    delete p[repeat];
    if (!nextExtraTurn || nextExtraTurn.message) {
      log(message);
      finishTurn();
      return;
    }
    state.pendingExtraTurns.splice(1, 0, { playerIndex: state.currentPlayerIndex, message });
  }

  advanceTurnOrder(state, log);
  finishTurn();
}

function finishTurn() {
  turnUndo.finishTurn();
  updateTurn();
}

function undoTurn() {
  if (state.uiLocked || isCardActionModalOpen() || !turnUndo.restore()) return;

  syncBackgroundScene(state);
  renderTurnHeader();
  renderItems();
  renderEffectsPanel();
  renderCards(state);
  schedulePenaltyDeckSizeSync();
  focusCurrentTurnPlayer();
}

function resetUndoAfterRosterChange() {
  turnUndo.forgetTurnStart();
  if (isChoiceSelectionActive(state) || isEffectSelectionActive(state)
      || isPenaltyFlowActive() || state.plinkoPending || state.dittoActive.some(Boolean)) return;
  turnUndo.captureTurnStart();
}

function updateTurn() {
  // The fight borrows the table for a separate rotation. Keep the next
  // regular player's reserved hand and effect timers until the fight ends.
  const fighting = state.boss.charge === SUMMON_TARGET;
  if (!fighting) expireEffectsAtTurnStart(state, log);
  setBaseBackgroundScene(state, 'normal');
  renderTurnHeader();
  updateItemsPanelVisibility();
  renderItems();
  renderEffectsPanel();
  const player = currentPlayer();
  const swapped = !fighting && player?.swappedHand;
  if (swapped) {
    delete player.swappedHand;
    log(`${player.name} draws their reserved hand from Card Swap with ${swapped.from}.`);
  }
  resetCards({ hand: swapped?.hand, startTurn: true });
  schedulePenaltyDeckSizeSync();
}

function updateItemsPanelVisibility() {
  setItemsPanelVisibility(state.includeItems);
}

function resetCards({ keepPenaltyOpen = false, hand = null, startTurn = false } = {}) {
  setBaseBackgroundScene(state, 'normal');
  // Start only once the summoning card has finished, including any pending
  // choices, Ditto confirmation or penalties. Draw-again cards also land here.
  const summoned = bossController.summon();
  if (summoned) renderBoss(state);
  dealTurnCards(state, rng, hand);
  renderCards(state);
  if (!keepPenaltyOpen) {
    hidePenaltyCard(state);
  }
  renderEffectsPanel();
  if (startTurn || summoned) turnUndo.captureTurnStart();
  schedulePenaltyDeckSizeSync();
}

  return {
    state,
    startGame,
    playRouletteClick: uiSounds.playRouletteClick,
    playRouletteShot: uiSounds.playRouletteShot
  };
}

export const gameController = createGameController();
export const startGame = () => gameController.startGame();

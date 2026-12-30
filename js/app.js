import { gameData } from './gameData.js';
import { gameController } from './game.js';
import { validateGameDataActionEffectCodes } from './logic/actionEffectRegistry.js';
import { initSetup } from './setup.js';
import { initDeckEditor } from './ui/deckEditor.js';
import { initSettingsMenu } from './ui/settingsMenu.js';
import { initRulesModal } from './ui/rulesModal.js';
import { initDiceModal } from './ui/diceModal.js';
import { initCardActionModal } from './ui/cardActionModal.js';
import { initStatsModal } from './ui/statsModal.js';
import { initSpinWheelModal } from './ui/spinWheelModal.js';
import { initTimerModal } from './ui/timerModal.js';
import { initCoinFlipModal } from './ui/coinFlipModal.js';
import { initPlinkoModal } from './ui/plinkoModal.js';
import { initDuckRaceModal } from './ui/duckRaceModal.js';
import { initRouletteModal } from './ui/rouletteModal.js';
import { initReducedEffects } from './ui/effectsProfile.js';
import { initThemes } from './ui/themes.js';
import { initCommitBanner } from './ui/commitBanner.js';
import { initLegacyMode } from './ui/legacyMode.js';

document.addEventListener('DOMContentLoaded', () => {
  const { state, startGame } = gameController;

  initThemes();
  initReducedEffects(state);
  validateGameDataActionEffectCodes(gameData);
  initSetup({ state, startGame });
  initLegacyMode();
  initDeckEditor(state);
  initSettingsMenu();
  initRulesModal();
  initDiceModal({ state });
  initCardActionModal();
  initStatsModal({ state });
  initSpinWheelModal({ state });
  initTimerModal();
  initCoinFlipModal({ state });
  initPlinkoModal({ state });
  initDuckRaceModal({ state });
  initRouletteModal({
    playClick: gameController.playRouletteClick,
    playShot: gameController.playRouletteShot
  });
  initCommitBanner();
});

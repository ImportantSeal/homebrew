import { appendPlayer } from './state.js';
import { applyPlayerColor, ensurePlayerColor, ensurePlayerColors } from './utils/playerColors.js';

export function initSetup({ state, startGame } = {}) {
  if (!state || typeof startGame !== 'function') {
    throw new Error('initSetup requires state and startGame.');
  }

  const MIN_PLAYERS = 2;

  const setupContainer = document.getElementById('setup-container');
  const playerError = document.getElementById('setup-player-error');
  const playerInput = document.getElementById('player-input');
  const addPlayerButton = document.getElementById('add-player-button');
  const playerList = document.getElementById('player-list');
  const includeItemsCheckbox = document.getElementById('include-items-checkbox');
  const includeItemsMenuToggle = document.getElementById('include-items-menu-toggle');
  const itemsInfoMenu = document.getElementById('items-info-menu');
  const startGameButton = document.getElementById('start-game-button');
  const themeWarnings = Array.from(document.querySelectorAll('[data-theme-start-warning]'));

  if (includeItemsCheckbox) includeItemsCheckbox.checked = false;
  state.includeItems = false;


  function openItemsMenu() {
    if (!itemsInfoMenu) return;
    itemsInfoMenu.hidden = false;
    includeItemsMenuToggle?.setAttribute('aria-expanded', 'true');
  }

  function closeItemsMenu(restoreFocus = false) {
    if (!itemsInfoMenu) return;
    itemsInfoMenu.hidden = true;
    includeItemsMenuToggle?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) includeItemsMenuToggle?.focus?.();
  }

  includeItemsMenuToggle?.addEventListener('click', (event) => {
    event.stopPropagation();
    if (itemsInfoMenu?.hidden) openItemsMenu();
    else closeItemsMenu();
  });

  itemsInfoMenu?.addEventListener('click', (event) => {
    event.stopPropagation();
  });

  document.addEventListener('click', (event) => {
    if (!itemsInfoMenu || itemsInfoMenu.hidden) return;
    const target = event.target;
    if (includeItemsMenuToggle?.contains(target)) return;
    if (target && target.closest && target.closest('#items-info-menu')) return;
    closeItemsMenu();
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && itemsInfoMenu && !itemsInfoMenu.hidden) {
      event.preventDefault?.();
      closeItemsMenu(true);
    }
  });

  // Lisää pelaaja kun Add Player -nappia klikataan
  addPlayerButton.addEventListener('click', addPlayer);

  // Lisää pelaaja, kun Enter-näppäintä painetaan syötekentässä
  playerInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      addPlayer();
    }
  });

  function canStartGame() {
    return state.players.length >= MIN_PLAYERS && setupContainer.style.display !== 'none';
  }

  function startFromSetup() {
    if (!canStartGame()) return;

    ensurePlayerColors(state.players);
    state.includeItems = Boolean(includeItemsCheckbox?.checked);
    if (itemsInfoMenu && !itemsInfoMenu.hidden) closeItemsMenu();
    setupContainer.style.display = 'none';
    startGame();
  }

  themeWarnings.forEach((warning) => {
    warning.addEventListener('close', () => {
      if (warning.returnValue === 'start') startFromSetup();
    });
  });

  startGameButton.addEventListener('click', () => {
    if (!canStartGame()) return;

    const activeTheme = document.documentElement?.dataset.theme;
    const warning = themeWarnings.find((dialog) => dialog.dataset.themeStartWarning === activeTheme);
    if (!warning) {
      startFromSetup();
      return;
    }

    if (warning.open) return;
    warning.returnValue = '';
    warning.showModal();
  });

  function addPlayer() {
    const { player, error } = appendPlayer(state, playerInput.value);
    if (playerError) {
      playerError.textContent = error || '';
      playerError.hidden = !error;
    }
    if (!player) {
      playerInput.focus();
      return;
    }

    updatePlayerList(state.players.length - 1);
    playerInput.value = "";
    playerInput.focus();
    startGameButton.disabled = state.players.length < MIN_PLAYERS;
    playerList.scrollTop = playerList.scrollHeight;
  }

  function updatePlayerList(addedIndex = -1) {
    playerList.innerHTML = "";
    state.players.forEach((player, index) => {
      const color = ensurePlayerColor(player, index, state.players);
      const li = document.createElement('li');
      li.classList.add('player-name-token');
      if (index === addedIndex) li.classList.add('player-list-item--added');
      applyPlayerColor(li, color);
      li.textContent = player.name;
      playerList.appendChild(li);
    });
  }
}

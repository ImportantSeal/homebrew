const STORAGE_KEY = 'homebrew.theme';
const BASE_THEME = 'base';
const THEME_ALIASES = new Map([['testi', 'chromatic-preview']]);

function readTheme(fallback, availableThemes) {
  try {
    const storedTheme = window.localStorage.getItem(STORAGE_KEY);
    if (storedTheme !== null) {
      const theme = THEME_ALIASES.get(storedTheme) ?? storedTheme;
      return theme === BASE_THEME || availableThemes.has(theme) ? theme : fallback;
    }

    // Preserve the saved preference from before the game supported multiple themes.
    const christmasPreference = window.localStorage.getItem('homebrew.christmasTheme');
    if (christmasPreference === 'true' && availableThemes.has('christmas')) return 'christmas';
    if (christmasPreference === 'false') return BASE_THEME;
  } catch {
    // Fall back to the default when browser storage is unavailable.
  }
  return fallback;
}

export function initThemes() {
  const root = document.documentElement;
  // A theme is available when it has a switch. Its styles match the same ID on <html>.
  const toggles = Array.from(document.querySelectorAll('[data-theme-toggle]'));
  const availableThemes = new Set(toggles.map((toggle) => toggle.dataset.themeToggle));
  const defaultTheme = availableThemes.has(root.dataset.theme) ? root.dataset.theme : BASE_THEME;

  function applyTheme(theme) {
    root.dataset.theme = theme;
    toggles.forEach((toggle) => {
      toggle.checked = toggle.dataset.themeToggle === theme;
    });
  }

  function selectTheme(theme) {
    applyTheme(theme);
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Keep the current selection for this page.
    }
  }

  toggles.forEach((toggle) => {
    toggle.addEventListener('change', () => selectTheme(toggle.checked ? toggle.dataset.themeToggle : BASE_THEME));
  });

  applyTheme(readTheme(defaultTheme, availableThemes));
}

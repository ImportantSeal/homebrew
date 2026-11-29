const STORAGE_KEY = 'homebrew.christmasTheme';
const THEME_ATTRIBUTE = 'data-christmas-theme';
const root = document.documentElement;

function initChristmasTheme() {
  const toggles = document.querySelectorAll('[data-christmas-theme-toggle]');
  let enabled = root.getAttribute(THEME_ATTRIBUTE) === 'on';

  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored !== null) enabled = stored === 'true';
  } catch {
    // The theme still works when storage is unavailable.
  }

  function applyTheme() {
    root.setAttribute(THEME_ATTRIBUTE, enabled ? 'on' : 'off');
    toggles.forEach((toggle) => {
      toggle.checked = enabled;
    });
  }

  toggles.forEach((toggle) => {
    toggle.addEventListener('change', () => {
      enabled = toggle.checked;
      applyTheme();

      try {
        window.localStorage.setItem(STORAGE_KEY, String(enabled));
      } catch {
        // Keep the current selection for this page.
      }
    });
  });

  applyTheme();
}

if (root.hasAttribute(THEME_ATTRIBUTE)) initChristmasTheme();

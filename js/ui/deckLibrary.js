import {
  LIBRARY_KEY, MAX_FILE_BYTES, deckName, uniqueDeckName, exportDeck, importDeck, loadLibrary
} from '../logic/deckLibrary.js';

function describeSettings(settings) {
  const count = Object.keys(settings.changes).length;
  const custom = settings.custom.length;
  return [
    settings.mix && 'Custom chances',
    count && `${count} edited`,
    custom && `${custom} custom`
  ].filter(Boolean).join(' · ');
}

function download(deck) {
  const blob = new Blob([exportDeck(deck)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = (deck.name.replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'homebrew') + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function initDeckLibrary({ state, readDraft, openDraft, showView, showError }) {
  const get = name => document.getElementById('deck-' + name);
  const naming = get('naming');
  const input = get('naming-input');
  const message = get('library-message');
  const list = get('library-list');
  const fileInput = get('file');
  let saved;
  let draft;
  let storageWarning = '';
  let unreadable = false;
  let namingMode;

  try {
    saved = loadLibrary(window.localStorage);
  } catch {
    // Keep an unreadable library intact so a new save cannot overwrite it.
    unreadable = true;
    saved = loadLibrary({ getItem: () => null });
    storageWarning = 'Could not load saved decks. Changes are temporary. Export JSON to keep a copy.';
  }

  function updateSetup() {
    state.deckSettings = saved.decks[saved.active].settings;
    const status = get('status');
    status.textContent = storageWarning;
    status.hidden = !storageWarning;
  }

  function persist(library) {
    saved = library;
    if (!unreadable) {
      try {
        window.localStorage.setItem(LIBRARY_KEY, JSON.stringify(saved));
        storageWarning = '';
      } catch {
        storageWarning = 'Storage unavailable or full. Changes are temporary. Export JSON to keep a copy.';
      }
    }
    updateSetup();
  }

  updateSetup();

  function current() {
    return draft.decks[draft.active];
  }

  function begin() {
    draft = structuredClone(saved);
    openDraft(current());
  }

  function changed() {
    const decks = draft.decks.map((deck, i) =>
      i === draft.active ? { ...deck, settings: readDraft(false) } : deck);
    return draft.active !== saved.active || JSON.stringify(decks) !== JSON.stringify(saved.decks);
  }

  function stage() {
    showError();
    const settings = readDraft(true);
    if (!settings) return false;
    current().settings = settings;
    return true;
  }

  function save() {
    if (!stage()) return;
    persist(draft);
    get('editor').close();
  }

  function select(index, notice = '') {
    draft.active = index;
    openDraft(current());
    showView('library');
    message.textContent = notice || storageWarning;
    list.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  function render() {
    message.textContent = storageWarning;
    get('current').textContent = current().name;
    get('remove').disabled = draft.decks.length === 1;
    list.replaceChildren(...draft.decks.map((deck, index) => {
      const active = draft.active === index;
      const button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-pressed', String(active));
      const title = document.createElement('strong');
      title.textContent = deck.name;
      const info = document.createElement('small');
      info.textContent = describeSettings(active ? readDraft(false) : deck.settings) || 'Original cards';
      button.append(title, info);
      button.addEventListener('click', () => {
        if (active || !stage()) return;
        select(index);
        list.children[index].focus();
      });
      return button;
    }));
  }

  function append(deck) {
    draft.decks.push(deck);
    select(draft.decks.length - 1, `“${deck.name}” added. Press Save deck to keep it.`);
  }

  function askName(mode) {
    namingMode = mode;
    const labels = { create: 'New deck', rename: 'Rename deck', copy: 'Duplicate deck' };
    get('naming-title').textContent = labels[mode];
    get('naming-submit').textContent = mode === 'rename' ? 'Rename' : 'Create';
    get('naming-error').textContent = '';
    input.value = mode === 'rename' ? current().name
      : uniqueDeckName(draft.decks, mode === 'copy' ? 'Copy of ' + current().name : 'New deck');
    naming.showModal();
    input.select();
  }

  get('naming-cancel').addEventListener('click', () => naming.close());
  get('naming-form').addEventListener('submit', event => {
    event.preventDefault();
    let name;
    try {
      name = deckName(input.value);
      if (draft.decks.some((deck, index) =>
        (namingMode !== 'rename' || index !== draft.active) && deck.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('That name is already in use. Choose another name.');
      }
    } catch (error) {
      get('naming-error').textContent = error.message;
      input.focus();
      return;
    }
    naming.close();
    if (namingMode === 'rename') {
      current().name = name;
      showView('library');
      return;
    }
    const settings = namingMode === 'copy' ? structuredClone(current().settings) : { changes: {}, custom: [] };
    append({ name, settings });
  });

  get('edit-current').addEventListener('click', () => showView('cards'));
  get('create').addEventListener('click', () => { if (stage()) askName('create'); });
  get('copy').addEventListener('click', () => { if (stage()) askName('copy'); });
  get('rename').addEventListener('click', () => askName('rename'));
  get('remove').addEventListener('click', () => {
    if (draft.decks.length < 2 || !window.confirm(`Delete “${current().name}” and its changes? Save deck to confirm.`)) return;
    draft.decks.splice(draft.active, 1);
    select(Math.min(draft.active, draft.decks.length - 1), 'Deck removed. Cancel to undo unsaved changes.');
  });

  get('export').addEventListener('click', () => {
    if (!stage()) return;
    download(current());
    message.textContent = 'Export includes this deck and its custom cards. Save deck to keep edits in this browser.';
  });
  get('import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const session = draft;
    message.textContent = '';
    showError();
    try {
      if (file.size > MAX_FILE_BYTES) throw new Error('Choose a deck file smaller than 5 MB.');
      const text = await file.text();
      if (session !== draft || !get('editor').open) return;
      const imported = importDeck(text);
      if (!stage()) return;
      imported.name = uniqueDeckName(draft.decks, imported.name);
      append(imported);
    } catch (error) {
      showError(error.message || 'Could not import that file.');
    }
  });

  return { begin, changed, save, render, current };
}

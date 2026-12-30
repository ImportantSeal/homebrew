import {
  CUSTOM_TOOLS, MAX_COPIES, customCardError, deckError, deckRows, deckSettings, newCustomCard,
  DEFAULT_MIX, TURN_GROUPS, GROUP_PARENTS, balanceMix, readMix, turnGroup
} from '../logic/deckSettings.js';
import { getCardInstruction, getCardPopupToolLabel } from '../utils/cardDisplay.js';
import { setFrontContent } from '../animations.js';
import { setCardKind } from './cards.js';

const STORAGE_KEY = 'homebrew.deck.v1';

function loadDeck() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY));
    if (!saved) return null;
    const rows = deckRows(saved);
    const mix = readMix(saved);
    return deckError(rows, mix) ? null : deckSettings(rows, mix);
  } catch {
    return null;
  }
}

function describeSettings(settings) {
  const count = Object.keys(settings?.changes ?? {}).length;
  const custom = settings?.custom.length || 0;
  return [
    settings?.mix && 'Custom chances',
    count && `${count} edited`,
    custom && `${custom} custom`
  ].filter(Boolean).join(' · ');
}

export function initDeckEditor(state) {
  const get = name => document.getElementById(`deck-${name}`);
  const dialog = get('editor');
  const list = get('list');
  const group = get('group');
  const search = get('search');
  const detail = dialog.querySelector('.deck-detail');
  const face = get('face');
  const front = face.querySelector('.card__front');
  const rowsByKey = new Map();
  let rows;
  let matches;
  let selected;
  let mix;
  let selecting = false;
  const selection = new Set();
  const fields = ['enabled', 'copies', 'frequency'];
  for (let i = 1; i <= MAX_COPIES; i++) get('many-copies').add(new Option(String(i), String(i)));
  for (const option of get('frequency').options) get('many-frequency').add(option.cloneNode(true));

  function setSelecting(active) {
    selecting = active;
    selection.clear();
    dialog.classList.toggle('selecting', active);
    get('multi').setAttribute('aria-pressed', String(active));
    get('multi').textContent = active ? 'Done' : 'Bulk edit';
    get('selection').hidden = get('edit-selection').hidden = !active;
    get('selection-feedback').textContent = '';
  }

  function updateSelection() {
    const count = selection.size;
    const hidden = count - matches.filter(row => selection.has(row)).length;
    const first = selection.values().next().value;
    get('selected-count').textContent = count + ' selected';
    get('edit-selection').textContent = `Edit selected (${count})`;
    get('edit-selection').disabled = get('clear').disabled = get('selection-fields').disabled = !count;
    get('selection-hint').textContent = !count
      ? 'Pick individual cards or filter the list and choose Select shown.'
      : (hidden ? `${hidden} outside the current filter. ` : '') +
        'Each change applies to all selected cards. Save deck to keep your changes.';
    get('bulk').textContent = matches.every(row => selection.has(row)) ? 'Deselect shown' : 'Select shown';
    for (const field of fields) {
      const same = first && [...selection].every(row => row[field] === first[field]);
      get('many-' + field).value = same ? String(first[field]) : '';
    }
  }

  function changeSelection(values) {
    for (const row of selection) Object.assign(row, values);
    showError();
    const editing = dialog.classList.contains('editing');
    const scroll = list.scrollTop;
    renderList();
    list.scrollTop = scroll;
    dialog.classList.toggle('editing', editing);
    get('selection-feedback').textContent = `Updated ${selection.size} ${selection.size === 1 ? 'card' : 'cards'}.`;
  }

  for (const field of fields) {
    get('many-' + field).addEventListener('change', event => {
      const value = event.target.value;
      changeSelection({ [field]: field === 'enabled' ? value === 'true' : Number(value) });
    });
  }
  get('restore-selection').addEventListener('click', () =>
    changeSelection({ enabled: true, copies: 1, frequency: 1 }));
  get('multi').addEventListener('click', () => {
    setSelecting(!selecting);
    renderList();
  });
  get('edit-selection').addEventListener('click', () => {
    dialog.classList.add('editing');
    detail.scrollTop = 0;
    get('back').focus();
  });
  get('clear').addEventListener('click', () => {
    selection.clear();
    get('selection-feedback').textContent = '';
    renderList();
    search.focus();
  });

  function showOverview(visible) {
    get('overview').hidden = !visible;
    get('cards').hidden = visible;
    get('cards-tab').setAttribute('aria-pressed', String(!visible));
    get('overview-tab').setAttribute('aria-pressed', String(visible));
    if (visible) renderOverview();
  }

  const sliders = TURN_GROUPS.map(name => {
    const label = document.createElement('label');
    const caption = document.createElement('span');
    const title = document.createElement('strong');
    const stats = document.createElement('small');
    const input = document.createElement('input');
    const percent = document.createElement('output');
    const segment = document.createElement('span');
    title.textContent = name;
    caption.append(title, stats);
    input.type = 'range';
    input.setAttribute('aria-label', name + ' deal chance');
    let beforeDrag;
    input.addEventListener('pointerdown', () => { beforeDrag = mix; });
    input.addEventListener('pointerup', () => { beforeDrag = null; });
    input.addEventListener('pointercancel', () => { beforeDrag = null; });
    input.addEventListener('input', () => {
      mix = balanceMix(rows, beforeDrag || mix, name, Number(input.value));
      showError();
      renderOverview();
    });
    label.append(caption, input, percent);
    get('sliders').append(label);
    get('distribution').append(segment);
    return { name, input, stats, percent, segment };
  });

  function renderOverview() {
    const shares = balanceMix(rows, mix);
    const active = new Set(rows.filter(row => row.enabled).map(turnGroup));
    const onlyOne = TURN_GROUPS.filter(name => active.has(name)).length < 2;
    for (const { name, input, stats, percent, segment } of sliders) {
      const all = rows.filter(row => turnGroup(row) === name);
      const enabled = all.filter(row => row.enabled);
      const copies = enabled.reduce((total, row) => total + row.copies, 0);
      stats.textContent = `${enabled.length}/${all.length} enabled · ${copies} ${copies === 1 ? 'copy' : 'copies'}`;
      input.disabled = onlyOne || !enabled.length;
      input.value = shares[name];
      input.setAttribute('aria-valuetext', shares[name] + '%');
      percent.value = segment.style.width = shares[name] + '%';
    }
    const count = group => rows.filter(row => row.enabled && row.group === group).length;
    const items = count('Items');
    const chance = items && document.getElementById('include-items-checkbox').checked ? '3% replacement chance' : 'off';
    get('extras').textContent = `Items · ${items} enabled (${chance})  /  Penalty · ${count('Penalty')} enabled (separate deck)`;
  }

  get('cards-tab').addEventListener('click', () => showOverview(false));
  get('overview-tab').addEventListener('click', () => showOverview(true));
  get('default-mix').addEventListener('click', () => {
    mix = DEFAULT_MIX;
    showError();
    renderOverview();
  });

  state.deckSettings = loadDeck();
  function showStatus(temporary = false) {
    const status = get('status');
    const summary = describeSettings(state.deckSettings);
    status.textContent = [summary, temporary && 'Storage unavailable. Changes apply to this page only.']
      .filter(Boolean).join(' · ');
    status.hidden = !status.textContent;
  }
  showStatus();

  const groups = new Set(deckRows().map(row => row.group));
  for (const name of [...groups, 'Custom']) group.add(new Option(name, name));
  for (const tool of CUSTOM_TOOLS) get('tool').add(new Option(getCardPopupToolLabel(tool), tool));
  for (const name of TURN_GROUPS) get('category-choice').add(new Option(name, name));
  for (let i = 2; i <= 50; i++) {
    get('minPlayers').add(new Option(String(i), String(i)));
    get('maxPlayers').add(new Option(String(i), String(i)));
  }
  for (let i = 1; i <= 20; i++) get('turns').add(new Option(i === 1 ? '1 turn' : i + ' turns', String(i)));
  for (const seconds of [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300]) {
    get('countdownSeconds').add(new Option(seconds + ' seconds', String(seconds)));
  }

  const numericFields = ['minPlayers', 'maxPlayers', 'turns', 'countdownSeconds'];
  const customFields = ['name', 'setup', 'category', 'tint', 'target', 'behavior', 'tool', ...numericFields];
  const customInput = field => get(field === 'category' ? 'category-choice' : field);

  function showOptions(card) {
    const rule = card.behavior === 'rule';
    const bonus = card.behavior === 'bonus';
    get('turns-label').hidden = get('rule-hint').hidden = !rule;
    get('color-label').hidden = card.category !== 'Normal';
    get('group-hint').hidden = card.category === 'Normal';
    for (const option of get('target').options) {
      option.disabled = (!option.value && Boolean(card.behavior)) || (bonus && option.value === 'everyone');
    }
    if (get('target').selectedOptions[0]?.disabled) {
      card.target = rule ? 'everyone' : 'self';
      get('target').value = card.target;
    }
  }

  function showError(message = '') {
    get('error').textContent = message;
    get('error').hidden = !message;
  }

  function updateCounts() {
    const count = rows.filter(row => row.enabled).length;
    get('count').textContent = `${count} of ${rows.length} enabled`;
    get('results').textContent = matches.length
      ? `${matches.length} ${matches.length === 1 ? 'card' : 'cards'}` : 'No matching cards';
    get('bulk').hidden = !matches.length;
    get('bulk').textContent = matches.every(row => row.enabled) ? 'Disable shown' : 'Enable shown';
    if (selecting) updateSelection();
  }

  function updateRow(row) {
    const refs = rowsByKey.get(row.key);
    if (!refs) return;
    refs.button.setAttribute('aria-pressed', String(selecting ? selection.has(row) : row === selected));
    refs.name.textContent = row.card.name.trim() || 'New card';
    refs.info.textContent = [
      row.group, !row.enabled && 'Off',
      row.copies > 1 && `${row.copies} copies`,
      row.frequency !== 1 && `${row.frequency}×`
    ].filter(Boolean).join(' · ');
    refs.toggle.checked = row.enabled;
    refs.toggle.setAttribute('aria-label', `Enable ${refs.name.textContent} (${row.group})`);
  }

  function renderPreview() {
    const { card, group, needsItems } = selected;
    const parent = selected.parent || GROUP_PARENTS[card.category];
    const title = card.name.trim() || 'New card';
    face.className = group === 'Penalty' ? 'penalty-deck show-front' : 'card show-front';
    setCardKind(state, face, parent || card, false);
    setFrontContent(front, parent?.name || title);
    get('category').textContent = card.custom ? `Custom · ${card.category}` : group;
    get('title').textContent = title;
    get('instruction').textContent = getCardInstruction(card) || 'Your instructions will appear here.';
    const tool = getCardPopupToolLabel(card.tool);
    get('requirements').textContent = [
      needsItems && 'Requires “Include items”',
      card.custom && card.target && get('target').selectedOptions[0].textContent,
      card.behavior === 'rule' && `Rule · ${get('turns').selectedOptions[0].textContent}`,
      card.behavior === 'bonus' && 'Extra turn',
      card.custom && card.countdownSeconds > 0 && `${card.countdownSeconds}s timer`,
      card.minPlayers > 2 && `${card.minPlayers}+ players`,
      card.maxPlayers && `Up to ${card.maxPlayers} players`,
      tool && `Tool · ${tool}`
    ].filter(Boolean).join(' · ');
  }

  function updateControls() {
    get('enabled').checked = selected.enabled;
    get('copies').value = selected.copies;
    get('less').disabled = selected.copies === 1;
    get('more').disabled = selected.copies === MAX_COPIES;
    get('frequency').value = String(selected.frequency);
  }

  function select(row, openDetail = false) {
    const previous = selected;
    selected = row;
    if (previous) updateRow(previous);
    get('empty').hidden = selecting || Boolean(row);
    get('fields').hidden = !row;
    dialog.classList.toggle('editing', Boolean(row && openDetail));
    if (!row) return;
    updateRow(row);
    const { card } = row;
    get('custom').hidden = get('delete').hidden = get('options').hidden = !card.custom;
    get('advanced').open = get('advanced-label').hidden = !card.custom;
    get('duplicate').textContent = card.custom ? 'Duplicate card' : 'Use text in new card';
    if (card.custom) {
      for (const field of customFields) customInput(field).value = card[field] ?? '';
      showOptions(card);
    }
    updateControls();
    renderPreview();
    detail.scrollTop = 0;
    if (openDetail && get('back').offsetWidth) get('back').focus();
  }

  function matchesGroup(row) {
    if (group.value === 'disabled') return !row.enabled;
    if (group.value === 'edited') return row.card.custom || !row.enabled || row.copies !== 1 || row.frequency !== 1;
    return !group.value || group.value === row.group;
  }

  function change(row, values) {
    Object.assign(row, values);
    showError();
    if (!matchesGroup(row) && !get('back').offsetWidth) return renderList();
    updateRow(row);
    if (row === selected) updateControls();
    updateCounts();
  }

  function listItem(row) {
    const li = document.createElement('li');
    const button = document.createElement('button');
    const name = document.createElement('strong');
    const info = document.createElement('small');
    const toggle = document.createElement('input');
    toggle.type = 'checkbox';
    toggle.className = 'settings-switch';
    toggle.setAttribute('role', 'switch');
    button.type = 'button';
    button.append(name, info);
    button.addEventListener('click', event => {
      if (selecting) {
        if (selection.has(row)) selection.delete(row);
        else selection.add(row);
        get('selection-feedback').textContent = '';
        updateRow(row);
        updateSelection();
        return;
      }
      select(row, true);
      if (!event.detail && !get('back').offsetWidth) get(row.card.custom ? 'name' : 'enabled').focus();
    });
    toggle.addEventListener('change', () => change(row, { enabled: toggle.checked }));
    li.append(button);
    if (!selecting) li.append(toggle);
    rowsByKey.set(row.key, { button, name, info, toggle });
    updateRow(row);
    return li;
  }

  function renderList(target = null) {
    const term = search.value.trim().toLowerCase();
    matches = rows.filter(row => matchesGroup(row)
      && row.card.name.toLowerCase().includes(term));
    rowsByKey.clear();
    list.replaceChildren(...matches.map(listItem));
    list.scrollTop = 0;
    updateCounts();
    select(selecting ? null : target || matches[0], Boolean(target));
    if (target) rowsByKey.get(target.key)?.button.scrollIntoView({ block: 'nearest' });
  }

  function showCustom(row) {
    setSelecting(false);
    showOverview(false);
    group.value = 'Custom';
    search.value = '';
    renderList(row);
    get('name').focus();
  }

  let savedDeck;

  function hasUnsavedChanges() {
    return dialog.open && JSON.stringify(deckSettings(rows, mix)) !== savedDeck;
  }

  function confirmDiscard() {
    if (!hasUnsavedChanges() || window.confirm('Discard unsaved deck changes? Choose Cancel to keep editing.')) {
      dialog.close();
    }
  }

  function warnBeforeLeaving(event) {
    if (!hasUnsavedChanges()) return;
    event.preventDefault();
    event.returnValue = true;
  }

  function open(rowsToEdit, chances = DEFAULT_MIX) {
    setSelecting(false);
    mix = chances;
    showOverview(false);
    rows = rowsToEdit;
    group.value = search.value = '';
    showError();
    renderList();
    // Reset deck replaces the draft while the dialog is still open.
    if (!dialog.open) {
      savedDeck = JSON.stringify(deckSettings(rows, mix));
      dialog.showModal();
      window.addEventListener('beforeunload', warnBeforeLeaving);
    }
  }

  document.getElementById('open-deck').addEventListener('click', () =>
    open(deckRows(state.deckSettings), readMix(state.deckSettings)));
  search.addEventListener('input', () => renderList());
  group.addEventListener('change', () => renderList());
  get('back').addEventListener('click', () => {
    dialog.classList.remove('editing');
    if (selecting) return get('edit-selection').focus();
    if (!matchesGroup(selected)) return renderList();
    rowsByKey.get(selected.key)?.button.focus();
  });
  get('bulk').addEventListener('click', () => {
    if (selecting) {
      const remove = matches.every(row => selection.has(row));
      for (const row of matches) {
        if (remove) selection.delete(row);
        else selection.add(row);
        updateRow(row);
      }
      get('selection-feedback').textContent = '';
      updateSelection();
      return;
    }
    const enabled = !matches.every(row => row.enabled);
    for (const row of matches) row.enabled = enabled;
    showError();
    renderList();
  });
  get('enabled').addEventListener('change', event => change(selected, { enabled: event.target.checked }));
  get('less').addEventListener('click', () => change(selected, { copies: selected.copies - 1 }));
  get('more').addEventListener('click', () => change(selected, { copies: selected.copies + 1 }));
  get('frequency').addEventListener('change', event => change(selected, { frequency: Number(event.target.value) }));

  function addCustom(source) {
    const row = newCustomCard(`custom-${crypto.getRandomValues(new Uint32Array(4)).join('-')}`);
    if (source) {
      if (source.custom) {
        for (const field of customFields) row.card[field] = source[field];
        row.frequency = selected.frequency;
        row.copies = selected.copies;
      } else {
        row.card.setup = getCardInstruction(source).slice(0, 500);
      }
      row.card.name = ('Copy of ' + source.name).slice(0, 40);
    }
    rows.push(row);
    showError();
    showCustom(row);
    if (source) get('name').select();
  }
  get('new').addEventListener('click', () => addCustom());
  get('duplicate').addEventListener('click', () => addCustom(selected.card));
  for (const field of customFields) {
    customInput(field).addEventListener('input', event => {
      const value = event.target.value;
      selected.card[field] = numericFields.includes(field) ? (value === '' ? null : Number(value)) : value;
      showOptions(selected.card);
      showError();
      updateRow(selected);
      renderPreview();
    });
  }
  get('delete').addEventListener('click', () => {
    rows.splice(rows.indexOf(selected), 1);
    if (!rows.some(row => row.card.custom)) group.value = search.value = '';
    showError();
    renderList();
  });
  get('reset').addEventListener('click', () => {
    if (window.confirm('Restore all original cards and remove custom cards? Save deck to keep this change.')) {
      open(deckRows());
    }
  });
  get('cancel').addEventListener('click', confirmDiscard);
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
    event.preventDefault();
    if (!event.repeat) confirmDiscard();
  });
  let resumeEditing = false;
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    confirmDiscard();
    // Some system close requests cannot be prevented, even if the user declined.
    resumeEditing = !event.cancelable && dialog.open;
  });
  dialog.addEventListener('close', () => {
    if (resumeEditing) {
      resumeEditing = false;
      if (!dialog.open) dialog.showModal();
    }
    if (!dialog.open) window.removeEventListener('beforeunload', warnBeforeLeaving);
  });
  get('save').addEventListener('click', () => {
    const invalid = rows.find(row => row.card.custom && customCardError(row.card));
    if (invalid) {
      showCustom(invalid);
      if (invalid.card.maxPlayers && invalid.card.maxPlayers < invalid.card.minPlayers) {
        get('advanced').open = true;
        get('maxPlayers').focus();
      }
      showError(customCardError(invalid.card));
      return;
    }
    const chances = mix === DEFAULT_MIX ? mix : balanceMix(rows, mix);
    const error = deckError(rows, chances);
    if (error) {
      showError(error);
      return;
    }

    state.deckSettings = deckSettings(rows, chances);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.deckSettings));
      showStatus();
    } catch {
      showStatus(true);
    }
    dialog.close();
  });
}

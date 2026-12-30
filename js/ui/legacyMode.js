// Live Server serves the source HTML without Vite's inline version links.
async function loadLinks(status) {
  try {
    const response = await fetch('./legacy-games/links.html', { cache: 'no-cache' });
    if (!response.ok) throw new Error('Legacy build missing');
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    const links = page.querySelectorAll('a.legacy-version');
    if (!links.length) throw new Error('Legacy list missing');
    status.replaceWith(...links);
    return true;
  } catch {
    status.textContent = 'Legacy versions are not built yet. Run npm run build:legacy and refresh this page.';
    return false;
  }
}

export async function initLegacyMode() {
  const status = document.getElementById('legacy-status');
  if (status && !await loadLinks(status)) return;

  const get = name => document.getElementById('legacy-' + name);
  const list = get('list');
  const links = Array.from(list.querySelectorAll('.legacy-version'));
  const search = get('search');
  const stable = get('stable');
  const hints = {
    main: 'Major changes to the game and its decks.',
    archive: 'Explore the first prototype, new game modes and deck expansions.',
    calendar: 'Pick a highlighted day to see its versions.'
  };
  let view = 'main';
  let oldest = false;
  let period;

  function render() {
    const archive = view === 'archive';
    const query = search.value.trim().toLowerCase();
    const sorted = archive && oldest ? [...links].reverse() : links;
    let count = 0;
    for (const link of sorted) {
      const data = link.dataset;
      if (archive) {
        const text = [link.textContent, data.date, data.commit].join(' ').toLowerCase();
        link.hidden = (stable.checked && data.stable !== 'true') || !text.includes(query);
      } else {
        link.hidden = view === 'main' ? data.main !== 'true' : !data.date.startsWith(period);
      }
      if (!link.hidden) count++;
    }
    if (list.firstElementChild !== sorted[0]) list.replaceChildren(...sorted);
    list.scrollTop = 0;
    const when = view === 'calendar' ? ' · ' + formatPeriod(period) : '';
    get('results').textContent = count
      ? count + (count === 1 ? ' version' : ' versions') + when + ' · Fresh player list'
      : 'No matches. Try a different search or filter.';
  }

  function switchView(next) {
    view = next;
    for (const tab of Object.keys(hints)) get(tab).setAttribute('aria-pressed', String(view === tab));
    get('tools').hidden = view !== 'archive';
    get('dates').hidden = view !== 'calendar';
    list.classList.toggle('show-badges', view !== 'main');
    get('hint').textContent = hints[view];
    render();
  }

  for (const tab of Object.keys(hints)) get(tab).addEventListener('click', () => switchView(tab));
  for (const order of ['oldest', 'newest']) {
    get(order).addEventListener('click', () => {
      oldest = order === 'oldest';
      get('oldest').setAttribute('aria-pressed', String(oldest));
      get('newest').setAttribute('aria-pressed', String(!oldest));
      render();
    });
  }
  search.addEventListener('input', render);
  stable.addEventListener('change', render);
  initCalendar(get, links, selected => {
    period = selected;
    if (view === 'calendar') render();
  });
  switchView('main');
  get('controls').hidden = false;
}

function formatPeriod(value) {
  const fullDate = value.length === 10;
  return new Date(fullDate ? value : value + '-01').toLocaleDateString('en-GB', {
    day: fullDate ? 'numeric' : undefined,
    month: fullDate ? 'short' : 'long',
    year: 'numeric',
    timeZone: 'UTC'
  });
}

function initCalendar(get, links, onSelect) {
  const month = get('month');
  const days = get('days');
  const previous = get('prev');
  const next = get('next');
  const wholeMonth = get('whole-month');
  const counts = new Map();
  for (const { dataset: { date } } of links) counts.set(date, (counts.get(date) || 0) + 1);
  // Newest first, skipping gaps in the release history.
  const months = [...new Set([...counts.keys()].map(date => date.slice(0, 7)))];
  for (const value of months) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = formatPeriod(value);
    month.appendChild(option);
  }

  function select(period) {
    wholeMonth.setAttribute('aria-pressed', String(period === month.value));
    for (const button of days.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.date === period));
    }
    onSelect(period);
  }

  function showMonth(value) {
    month.value = value;
    const index = months.indexOf(value);
    previous.disabled = index === months.length - 1;
    next.disabled = index === 0;
    const first = new Date(value + '-01');
    const offset = (first.getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
    days.replaceChildren();
    for (let day = 1; day <= length; day++) {
      const date = value + '-' + String(day).padStart(2, '0');
      const count = counts.get(date);
      const cell = document.createElement(count ? 'button' : 'span');
      cell.textContent = String(day);
      if (day === 1) cell.style.gridColumnStart = String(offset + 1);
      if (count) {
        cell.type = 'button';
        cell.dataset.date = date;
        cell.setAttribute('aria-label', formatPeriod(date) + ', ' + count + (count === 1 ? ' version' : ' versions'));
        cell.addEventListener('click', () => select(date));
      } else {
        cell.setAttribute('aria-hidden', 'true');
      }
      days.appendChild(cell);
    }
    select(value);
  }

  month.addEventListener('change', () => showMonth(month.value));
  previous.addEventListener('click', () => showMonth(months[months.indexOf(month.value) + 1]));
  next.addEventListener('click', () => showMonth(months[months.indexOf(month.value) - 1]));
  wholeMonth.addEventListener('click', () => select(month.value));
  showMonth(months[0]);
}

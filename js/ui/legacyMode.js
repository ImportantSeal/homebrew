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

  const list = document.getElementById('legacy-list');
  const stable = document.getElementById('legacy-stable');
  const expanded = document.getElementById('legacy-expanded');
  const search = document.getElementById('legacy-search');
  const order = document.getElementById('legacy-order');
  const hint = document.getElementById('legacy-hint');
  const results = document.getElementById('legacy-results');
  const links = Array.from(list.querySelectorAll('.legacy-version'));
  const isStable = link => link.dataset.stable === 'true';
  let showAll = false;

  stable.querySelector('span').textContent = links.filter(isStable).length;
  expanded.querySelector('span').textContent = links.length;

  function filter() {
    const query = search.value.trim().toLowerCase();
    let count = 0;
    for (const link of links) {
      const text = `${link.textContent} ${link.dataset.date} ${link.dataset.commit}`;
      link.hidden = (!showAll && !isStable(link)) || !text.toLowerCase().includes(query);
      if (!link.hidden) count++;
    }
    results.textContent = count
      ? `${count} ${count === 1 ? 'version' : 'versions'} · Each opens with an empty player list.`
      : showAll ? 'No matches. Try another search.' : 'No matches. Try Expanded or another search.';
    list.scrollTop = 0;
  }

  function switchList(all) {
    showAll = all;
    stable.setAttribute('aria-pressed', String(!all));
    expanded.setAttribute('aria-pressed', String(all));
    list.classList.toggle('is-expanded', all);
    hint.textContent = all
      ? 'All milestones, prototypes and early builds. Some features may be unfinished.'
      : 'Selected milestones tested for game start and card selection.';
    filter();
  }

  function sort() {
    const sorted = order.value === 'oldest' ? [...links].reverse() : links;
    list.replaceChildren(...sorted);
    list.scrollTop = 0;
  }

  stable.addEventListener('click', () => switchList(false));
  expanded.addEventListener('click', () => switchList(true));
  search.addEventListener('input', filter);
  order.addEventListener('change', sort);
  sort();
  switchList(false);
  document.getElementById('legacy-controls').hidden = false;
}

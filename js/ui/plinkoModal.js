import { addHistoryEntry } from '../cardHistory.js';
import { applyPlayerColor, getPlayerColorByIndex } from '../utils/playerColors.js';
import { shuffle } from '../utils/random.js';
import { bindTap } from '../utils/tap.js';
import { lockModalScroll, unlockModalScroll } from './modalScrollLock.js';
import { openGameMenu } from './settingsMenu.js';

const MATTER_ASSET_URL = new URL('../matter.min.js', import.meta.url).href;
let matterLoadPromise = null;
let Bodies;
let Composite;
let Engine;
let Events;
let Render;
let Runner;

function loadMatter() {
  if (globalThis.Matter) return Promise.resolve(globalThis.Matter);
  if (matterLoadPromise) return matterLoadPromise;

  matterLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = MATTER_ASSET_URL;
    script.async = true;
    script.addEventListener('load', () => {
      if (globalThis.Matter) resolve(globalThis.Matter);
      else reject(new Error('Matter.js loaded without exposing the Matter API'));
    }, { once: true });
    script.addEventListener('error', () => reject(new Error('Failed to load Matter.js')), { once: true });
    document.head.appendChild(script);
  });

  return matterLoadPromise;
}

function assignMatter(matter) {
  ({ Bodies, Composite, Engine, Events, Render, Runner } = matter);
}

export const PLINKO_SLOTS = [
  { id: 'give-shot-left', label: 'Give a shot', shots: 1 },
  { id: 'drink-8-left', label: 'Drink 8', drink: 8 },
  { id: 'give-4-left', label: 'Give 4', give: 4 },
  { id: 'drink-6-left', label: 'Drink 6', drink: 6 },
  { id: 'give-2-left', label: 'Give 2', give: 2 },
  { id: 'drink-4-left', label: 'Drink 4', drink: 4 },
  { id: 'drink-3', label: 'Drink 3', drink: 3 },
  { id: 'drink-5-right', label: 'Drink 5', drink: 5 },
  { id: 'give-3-right', label: 'Give 3', give: 3 },
  { id: 'drink-7-right', label: 'Drink 7', drink: 7 },
  { id: 'give-5-right', label: 'Give 5', give: 5 },
  { id: 'drink-9-right', label: 'Drink 9', drink: 9 },
  { id: 'give-shot-right', label: 'Give a shot', shots: 1 }
];

const WIDTH = 780;
const HEIGHT = 650;
const SLOT_WIDTH = 60;
const BOARD_LEFT = (WIDTH - SLOT_WIDTH * PLINKO_SLOTS.length) / 2;
const SLOT_TOP = 455;
const FLOOR_Y = 640;
const BALL_RADIUS = 10;
const PEG_RADIUS = 6;
const ROW_COUNT = 12;
const ROW_GAP = 30;
const PEG_GAP = 58;
const BALL_LABEL = 'plinko-ball';
const RESULT_DELAY_MS = 450;
const STORM_DROP_INTERVAL_MS = 400;

let initialized = false;
let runtime = null;
const activeBalls = new Set();
const resolvedBallIds = new Set();
const removalTimers = new Map();
let sessionSummary = { total: 0, drinks: 0, gives: 0, shots: 0 };
let returnFocusEl = null;
let pendingCardRule = null;
let activeCardRule = null;
let sessionPlayerName = 'Someone';
let dropsStarted = 0;
let outcomes = [];
let selectedOutcomeIndex = 0;

function refs() {
  const modal = document.getElementById('plinko-modal');
  return {
    toggle: document.getElementById('plinko-toggle'),
    modal,
    panel: modal?.querySelector('.modal__panel') || null,
    back: modal?.querySelector('[data-back-menu]') || null,
    board: document.getElementById('plinko-board'),
    drop: document.getElementById('plinko-drop'),
    result: document.getElementById('plinko-result'),
    summary: document.getElementById('plinko-summary'),
    cardRule: document.getElementById('plinko-card-rule'),
    stormResults: document.getElementById('ball-storm-results')
  };
}

function createBoard(engine, palette) {
  const bodies = [];
  const staticStyle = { fillStyle: palette.peg, strokeStyle: '#ffffff', lineWidth: 1 };
  const wallStyle = { fillStyle: palette.wall, strokeStyle: palette.edge, lineWidth: 1 };
  const pegOptions = { isStatic: true, restitution: 0.55, friction: 0, render: staticStyle };

  bodies.push(
    Bodies.rectangle(BOARD_LEFT - 8, HEIGHT / 2, 16, HEIGHT, { isStatic: true, render: wallStyle }),
    Bodies.rectangle(WIDTH - BOARD_LEFT + 8, HEIGHT / 2, 16, HEIGHT, { isStatic: true, render: wallStyle }),
    Bodies.rectangle(WIDTH / 2, FLOOR_Y + 8, SLOT_WIDTH * PLINKO_SLOTS.length + 16, 16, { isStatic: true, restitution: 0, render: wallStyle })
  );

  for (let row = 0; row < ROW_COUNT; row += 1) {
    const count = row % 2 === 0 ? 13 : 12;
    const startX = WIDTH / 2 - ((count - 1) * PEG_GAP) / 2;
    const y = 82 + row * ROW_GAP;
    for (let column = 0; column < count; column += 1) {
      bodies.push(Bodies.circle(startX + column * PEG_GAP, y, PEG_RADIUS, pegOptions));
    }
  }

  for (let index = 0; index <= PLINKO_SLOTS.length; index += 1) {
    const x = BOARD_LEFT + index * SLOT_WIDTH;
    bodies.push(Bodies.rectangle(x, (SLOT_TOP + FLOOR_Y) / 2, 5, FLOOR_Y - SLOT_TOP, {
      isStatic: true,
      restitution: 0.05,
      friction: 0.1,
      render: wallStyle
    }));
  }

  PLINKO_SLOTS.forEach((slot, index) => {
    const sensor = Bodies.rectangle(BOARD_LEFT + (index + 0.5) * SLOT_WIDTH, FLOOR_Y - 18, SLOT_WIDTH - 7, 22, {
      isStatic: true,
      isSensor: true,
      label: `plinko-slot-${slot.id}`,
      render: { visible: false }
    });
    sensor.plugin.plinkoSlotIndex = index;
    sensor.plugin.plinkoSlotId = slot.id;
    bodies.push(sensor);
  });

  Composite.add(engine.world, bodies);
}

function drawBoardLabels(event) {
  const context = event.source.context;
  const { palette } = runtime;
  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.font = `800 13px ${palette.font}`;
  PLINKO_SLOTS.forEach((slot, index) => {
    const x = BOARD_LEFT + (index + 0.5) * SLOT_WIDTH;
    context.fillStyle = slot.drink ? palette.drinkLabel : '#edf4ff';
    const lines = slot.label.split(/\s+/);
    const lineHeight = 17;
    const startY = SLOT_TOP + 17;
    lines.forEach((line, lineIndex) => {
      context.fillText(line, x, startY + lineIndex * lineHeight, SLOT_WIDTH - 8);
    });
  });
  drawBallNames(context);
  context.restore();
}

function drawBallNames(context) {
  context.font = `800 28px ${runtime.palette.font}`;
  context.fillStyle = '#ffffff';
  context.strokeStyle = '#101525';
  context.lineWidth = 6;
  context.lineJoin = 'round';
  const labels = [];
  for (const ball of activeBalls) {
    const player = ball.plugin.player;
    if (!player || resolvedBallIds.has(ball.id)) continue;

    const { x, y } = ball.position;
    const width = Math.min(context.measureText(player.name).width, 190);
    const inset = width / 2 + 6;
    const labelX = Math.max(inset, Math.min(WIDTH - inset, x));
    let labelY = y - BALL_RADIUS - 17;
    while (labelY > 44 && labels.some((label) => (
      Math.abs(label.x - labelX) < (label.width + width) / 2 + 6 && Math.abs(label.y - labelY) < 28
    ))) {
      labelY -= 28;
    }
    labels.push({ x: labelX, y: labelY, width });
    context.strokeText(player.name, labelX, labelY, width);
    context.fillText(player.name, labelX, labelY, width);
  }
}

function showBallStormResults() {
  const { stormResults } = refs();
  if (!stormResults) return;

  const rows = [...outcomes].sort((a, b) => a.player.index - b.player.index).map(({ player, label }) => {
    const row = document.createElement('li');
    const name = document.createElement('strong');
    const result = document.createElement('span');
    name.textContent = player.name;
    result.textContent = label;
    applyPlayerColor(row, player.color);
    row.append(name, result);
    return row;
  });
  stormResults.querySelector('ul').replaceChildren(...rows);
  stormResults.showModal();
}

function resolveCollision(event) {
  for (const pair of event.pairs) {
    const ball = pair.bodyA.label === BALL_LABEL ? pair.bodyA : pair.bodyB.label === BALL_LABEL ? pair.bodyB : null;
    const sensor = ball === pair.bodyA ? pair.bodyB : ball === pair.bodyB ? pair.bodyA : null;
    const index = sensor?.plugin?.plinkoSlotIndex;
    if (!ball || !activeBalls.has(ball) || resolvedBallIds.has(ball.id)) continue;
    if (!Number.isInteger(index)) continue;

    const reward = PLINKO_SLOTS[index];
    resolvedBallIds.add(ball.id);
    ball.isSleeping = true;
    const drinks = (reward.drink || 0) * (activeCardRule?.drinkMultiplier || 1);
    const gives = (reward.give || 0) * (activeCardRule?.giveMultiplier || 1);
    const player = ball.plugin.player;
    outcomes.push({ player, label: reward.label, drinks, gives, shots: reward.shots || 0 });
    recomputeSummary();
    const { result } = refs();
    if (player) {
      if (result) result.textContent = `${outcomes.length} of ${dropLimit()} balls landed`;
      if (isCardSessionComplete()) showBallStormResults();
    } else if (result) {
      const modifier = activeCardRule?.giveMultiplier > 1
        ? ` (Give ${gives})`
        : activeCardRule?.drinkMultiplier > 1 ? ` (Drink ${drinks})` : '';
      result.textContent = activeCardRule?.mode === 'd4'
        ? `${reward.label} · ${outcomes.length} of ${dropLimit()} landed`
        : `${reward.label}${modifier}`;
    }
    const timer = window.setTimeout(() => {
      if (runtime) Composite.remove(runtime.engine.world, ball);
      activeBalls.delete(ball);
      resolvedBallIds.delete(ball.id);
      removalTimers.delete(ball.id);
    }, RESULT_DELAY_MS);
    removalTimers.set(ball.id, timer);
  }
}

function renderSummary() {
  const { summary } = refs();
  if (!summary) return;
  const values = {
    total: sessionSummary.total,
    drinks: sessionSummary.drinks,
    gives: sessionSummary.gives,
    shots: sessionSummary.shots
  };
  Object.entries(values).forEach(([key, value]) => {
    const target = summary.querySelector(`[data-plinko-${key}]`);
    if (target) target.textContent = String(value);
  });
}

function resetSummary() {
  sessionSummary = { total: 0, drinks: 0, gives: 0, shots: 0 };
  outcomes = [];
  dropsStarted = 0;
  selectedOutcomeIndex = 0;
  renderOutcomeChoice();
  renderSummary();
}

function renderOutcomeChoice() {
  const { cardRule } = refs();
  const field = cardRule?.querySelector('[data-plinko-outcome]');
  const select = field?.querySelector('[data-plinko-outcome-select]');
  if (!select) return;

  field.hidden = activeCardRule?.mode !== 'choose-one' || outcomes.length < 2;
  select.replaceChildren();
  if (field.hidden) return;

  outcomes.forEach((outcome, index) => {
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = `Ball ${index + 1}: ${outcome.label}`;
    select.appendChild(option);
  });
  select.value = String(selectedOutcomeIndex);
}

function includedOutcomeIndexes() {
  if (activeCardRule?.mode === 'choose-one') return new Set([selectedOutcomeIndex]);
  if (activeCardRule?.mode === 'double-or-nothing' && outcomes.length > 1) {
    return new Set(outcomes.map((_, index) => index).filter((index) => index > 0));
  }
  return new Set(outcomes.map((_, index) => index));
}

function recomputeSummary() {
  const included = includedOutcomeIndexes();
  sessionSummary = outcomes.reduce((summary, outcome, index) => {
    if (included.has(index)) {
      summary.drinks += outcome.drinks;
      summary.gives += outcome.gives;
      summary.shots += outcome.shots;
    }
    return summary;
  }, { total: outcomes.length, drinks: 0, gives: 0, shots: 0 });
  renderOutcomeChoice();
  renderSummary();
}

function logSummary(state) {
  if (sessionSummary.total < 1) return;
  const card = activeCardRule?.name ? ` [${activeCardRule.name}]` : '';
  const targetSelect = refs().cardRule?.querySelector('[data-plinko-target-select]');
  const targetName = targetSelect?.selectedOptions?.[0]?.textContent || '';
  const target = targetName
    ? activeCardRule?.mode === 'shared' ? `, shared with ${targetName}` : `, performed by ${targetName}`
    : '';
  addHistoryEntry(state, `${sessionPlayerName} played Plinko${card}${target}: ${sessionSummary.total} drops, Drink ${sessionSummary.drinks}, Give ${sessionSummary.gives}, Give a shot ${sessionSummary.shots}`);
}

function renderCardRule() {
  const { cardRule, drop, summary } = refs();
  if (!cardRule) return;
  cardRule.hidden = !activeCardRule;
  if (activeCardRule) {
    const name = cardRule.querySelector('[data-plinko-card-name]');
    const instruction = cardRule.querySelector('[data-plinko-card-instruction]');
    if (name) name.textContent = activeCardRule.name;
    if (instruction) instruction.textContent = activeCardRule.instruction;
  }
  const targetField = cardRule.querySelector('[data-plinko-target]');
  const targetSelect = cardRule.querySelector('[data-plinko-target-select]');
  const needsTarget = activeCardRule?.mode === 'target' || activeCardRule?.mode === 'shared';
  if (targetField) targetField.hidden = !needsTarget;
  if (targetSelect) {
    targetSelect.replaceChildren();
    (activeCardRule?.players || [])
      .filter((player) => player.index !== activeCardRule?.playerIndex)
      .forEach((player) => {
        const option = document.createElement('option');
        option.value = String(player.index);
        option.textContent = player.name;
        targetSelect.appendChild(option);
      });
  }
  const isBallStorm = activeCardRule?.mode === 'ball-storm';
  if (drop) drop.textContent = isBallStorm ? 'Drop all' : 'Drop';
  if (summary) summary.hidden = isBallStorm;
}

function dropLimit() {
  if (!activeCardRule) return Infinity;
  if (activeCardRule.mode === 'ball-storm') return activeCardRule.players.length;
  return Number.isFinite(activeCardRule.dropLimit) ? activeCardRule.dropLimit : Infinity;
}

function syncDropButton() {
  const { drop } = refs();
  if (drop) {
    drop.disabled = dropsStarted >= dropLimit() || (activeCardRule?.mode === 'ball-storm' && dropsStarted > 0);
    if (activeCardRule?.mode === 'd4') {
      const remaining = dropLimit() - dropsStarted;
      drop.textContent = remaining > 0 ? `Drop (${remaining} left)` : 'All balls dropped';
    }
  }
}

function isCardSessionComplete() {
  if (!activeCardRule) return true;
  if (outcomes.length === 0 || outcomes.length !== dropsStarted) return false;
  const requiresAllDrops = activeCardRule.mode === 'ball-storm' || activeCardRule.mode === 'd4';
  return !requiresAllDrops || dropsStarted === dropLimit();
}

function createRuntime() {
  const { board } = refs();
  if (!board || runtime) return;
  const style = window.getComputedStyle?.(board);
  const color = (token, fallback) => style?.getPropertyValue(token).trim() || fallback;
  const palette = {
    peg: color('--plinko-peg', '#b8f7ee'),
    wall: color('--plinko-wall', '#34415d'),
    edge: color('--plinko-edge', '#8191b3'),
    drinkLabel: color('--plinko-drink-label', '#ffe09a'),
    ball: color('--plinko-ball', '#ff4fd8'),
    font: color('--plinko-font', 'Montserrat, sans-serif')
  };
  const engine = Engine.create({ gravity: { x: 0, y: 1, scale: 0.001 } });
  createBoard(engine, palette);
  const render = Render.create({
    element: board,
    engine,
    options: { width: WIDTH, height: HEIGHT, wireframes: false, background: 'transparent', pixelRatio: Math.min(window.devicePixelRatio || 1, 2) }
  });
  const runner = Runner.create();
  runtime = { engine, render, runner, palette, stormQueue: [], nextStormDropAt: 0 };
  Events.on(engine, 'beforeUpdate', releaseStormBall);
  Events.on(engine, 'collisionStart', resolveCollision);
  Events.on(render, 'afterRender', drawBoardLabels);
  Render.run(render);
  Runner.run(runner, engine);
}

function destroyRuntime() {
  removalTimers.forEach((timer) => window.clearTimeout(timer));
  removalTimers.clear();
  if (runtime) {
    Events.off(runtime.engine, 'beforeUpdate', releaseStormBall);
    Events.off(runtime.engine, 'collisionStart', resolveCollision);
    Events.off(runtime.render, 'afterRender', drawBoardLabels);
    Runner.stop(runtime.runner);
    Render.stop(runtime.render);
    Composite.clear(runtime.engine.world, false, true);
    Engine.clear(runtime.engine);
    runtime.render.canvas.remove();
    runtime.render.textures = {};
  }
  runtime = null;
  activeBalls.clear();
  resolvedBallIds.clear();
}

function createBall(player = null) {
  const ball = Bodies.circle(WIDTH / 2 + (Math.random() * 8 - 4), 45, BALL_RADIUS, {
    restitution: 0.45,
    friction: 0.001,
    frictionAir: 0.0015,
    density: 0.004,
    label: BALL_LABEL,
    // Storm balls share the center chute and can pass through each other.
    collisionFilter: { group: player ? -1 : 0 },
    render: { fillStyle: player?.color || runtime.palette.ball, strokeStyle: '#ffffff', lineWidth: 2 }
  });
  ball.plugin.player = player;
  return ball;
}

function dropBall(player) {
  const ball = createBall(player);
  activeBalls.add(ball);
  Composite.add(runtime.engine.world, ball);
  dropsStarted += 1;
}

function releaseStormBall({ timestamp }) {
  if (!runtime.stormQueue.length || timestamp < runtime.nextStormDropAt) return;
  dropBall(runtime.stormQueue.shift());
  runtime.nextStormDropAt = timestamp + STORM_DROP_INTERVAL_MS;
}

function handleDrop(state) {
  const { result, drop } = refs();
  if (!runtime || !drop || drop.disabled) return;

  if (activeCardRule?.mode === 'ball-storm') {
    runtime.stormQueue = shuffle(activeCardRule.players).map((player) => ({
      ...player,
      color: getPlayerColorByIndex(state.players, player.index)
    }));
    releaseStormBall(runtime.engine.timing);
    if (result) result.textContent = `0 of ${dropLimit()} balls landed`;
  } else {
    dropBall();
    if (result) result.textContent = `${activeBalls.size} ball${activeBalls.size === 1 ? '' : 's'} falling...`;
  }
  syncDropButton();
}

function openModal(state) {
  const { modal, panel, toggle, drop, result } = refs();
  if (!modal || !toggle || modal.classList.contains('is-open')) return;
  if (pendingCardRule?.flowToken && state.plinkoPending !== pendingCardRule.flowToken) {
    pendingCardRule = null;
  }
  returnFocusEl = document.activeElement instanceof HTMLElement ? document.activeElement : toggle;
  modal.classList.add('is-open');
  modal.setAttribute('aria-hidden', 'false');
  toggle.setAttribute('aria-expanded', 'true');
  lockModalScroll();
  activeCardRule = pendingCardRule;
  pendingCardRule = null;
  sessionPlayerName = activeCardRule?.playerName
    || state.players?.[state.currentPlayerIndex]?.name
    || 'Someone';
  if (drop) drop.disabled = false;
  if (result) result.textContent = 'Ready';
  resetSummary();
  if (activeCardRule?.mode === 'd4' && activeCardRule.landedOutcomes) {
    outcomes = activeCardRule.landedOutcomes;
    dropsStarted = outcomes.length;
    recomputeSummary();
    if (result) result.textContent = `${outcomes.length} of ${dropLimit()} landed`;
  }
  renderCardRule();
  syncDropButton();
  createRuntime();
  panel?.focus?.();
}

function closeModal(state, restoreFocus = true) {
  const { modal, toggle, result, stormResults } = refs();
  if (!modal?.classList.contains('is-open')) return false;
  if (activeCardRule?.mode === 'd4' && outcomes.length < dropsStarted) {
    if (result) result.textContent = 'Wait for the remaining balls to land.';
    return false;
  }

  const completedCardSession = isCardSessionComplete();
  const completionHandler = completedCardSession && typeof activeCardRule?.onComplete === 'function'
    ? activeCardRule.onComplete
    : null;

  if (activeCardRule && !completedCardSession) {
    if (activeCardRule.mode === 'd4') activeCardRule.landedOutcomes = outcomes;
    pendingCardRule = activeCardRule;
  } else {
    logSummary(state);
  }

  if (stormResults?.open) stormResults.close();
  destroyRuntime();
  modal.classList.remove('is-open');
  modal.setAttribute('aria-hidden', 'true');
  toggle?.setAttribute('aria-expanded', 'false');
  unlockModalScroll();
  if (restoreFocus) (returnFocusEl || toggle)?.focus?.();
  returnFocusEl = null;
  activeCardRule = null;
  completionHandler?.();
  return true;
}

export async function initPlinkoModal({ state } = {}) {
  if (initialized || !state) return;
  const { modal, toggle, back, drop, stormResults } = refs();
  if (!modal || !toggle) return;

  const onPlinkoCardActivated = (event) => {
    pendingCardRule = event.detail && typeof event.detail === 'object' ? { ...event.detail } : null;
  };
  window.addEventListener('plinko-card-activated', onPlinkoCardActivated);
  initialized = true;

  try {
    assignMatter(await loadMatter());
  } catch (error) {
    window.removeEventListener('plinko-card-activated', onPlinkoCardActivated);
    initialized = false;
    throw error;
  }

  bindTap(toggle, () => openModal(state));
  bindTap(back, () => {
    if (closeModal(state, false)) openGameMenu();
  });
  bindTap(drop, () => handleDrop(state));
  modal.querySelector('[data-plinko-outcome-select]')?.addEventListener('change', (event) => {
    const index = Number(event.target.value);
    if (activeCardRule?.mode !== 'choose-one' || !Number.isInteger(index) || !outcomes[index]) return;
    selectedOutcomeIndex = index;
    recomputeSummary();
  });
  bindTap(stormResults?.querySelector('button'), () => closeModal(state));
  stormResults?.addEventListener('cancel', (event) => {
    event.preventDefault();
    closeModal(state);
  });
  modal.addEventListener('click', (event) => {
    if (event.target?.closest?.('[data-close-plinko]')) closeModal(state, true);
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !modal.classList.contains('is-open') || stormResults?.open) return;
    closeModal(state, true);
  });
}

// Development-only, headless physical simulation. It deliberately uses the same
// board, start position, ball properties and collision sensors as the live game.
export async function simulatePlinkoDrops(dropCount = 1000) {
  if (!Number.isInteger(dropCount) || dropCount < 1) throw new RangeError('dropCount must be a positive integer');
  if (!Engine) assignMatter(await loadMatter());
  const counts = Array(PLINKO_SLOTS.length).fill(0);
  for (let drop = 0; drop < dropCount; drop += 1) {
    const engine = Engine.create();
    createBoard(engine);
    const ball = createBall();
    Composite.add(engine.world, ball);
    let landed = -1;
    const onCollision = (event) => {
      event.pairs.forEach((pair) => {
        const other = pair.bodyA === ball ? pair.bodyB : pair.bodyB === ball ? pair.bodyA : null;
        if (Number.isInteger(other?.plugin?.plinkoSlotIndex)) landed = other.plugin.plinkoSlotIndex;
      });
    };
    Events.on(engine, 'collisionStart', onCollision);
    for (let step = 0; step < 1200 && landed < 0; step += 1) Engine.update(engine, 1000 / 60);
    Events.off(engine, 'collisionStart', onCollision);
    if (landed >= 0) counts[landed] += 1;
    Engine.clear(engine);
    if (drop % 50 === 49) await new Promise((resolve) => globalThis.setTimeout(resolve, 0));
  }
  return Object.fromEntries(PLINKO_SLOTS.map((slot, index) => [slot.id, counts[index]]));
}

if (import.meta.env?.DEV && typeof window !== 'undefined') {
  window.simulatePlinkoDrops = simulatePlinkoDrops;
}

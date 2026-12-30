import test from 'node:test';
import assert from 'node:assert/strict';

import { gameData } from '../js/gameData.js';
import { importFresh, installDom } from './domHarness.js';

function append(parent, ...children) {
  children.forEach((child) => parent.appendChild(child));
  return parent;
}

function buildHistoryDom(document) {
  const section = document.createElement('section');
  section.className = 'history-section';

  const history = document.createElement('div');
  history.id = 'card-history';
  section.appendChild(history);
  document.body.appendChild(section);
}

function buildPlinkoModalDom(document) {
  const toggle = document.createElement('button');
  toggle.id = 'plinko-toggle';
  toggle.setAttribute('aria-expanded', 'false');

  const modal = document.createElement('div');
  modal.id = 'plinko-modal';
  modal.setAttribute('aria-hidden', 'true');

  const panel = document.createElement('div');
  panel.className = 'modal__panel';

  const back = document.createElement('button');
  back.setAttribute('data-back-menu', '');

  const close = document.createElement('button');
  close.setAttribute('data-close-plinko', '');

  const cardRule = document.createElement('section');
  cardRule.id = 'plinko-card-rule';
  cardRule.hidden = true;

  const cardName = document.createElement('strong');
  cardName.setAttribute('data-plinko-card-name', '');

  const cardInstruction = document.createElement('p');
  cardInstruction.setAttribute('data-plinko-card-instruction', '');

  const target = document.createElement('label');
  target.setAttribute('data-plinko-target', '');
  target.hidden = true;

  const targetSelect = document.createElement('select');
  targetSelect.setAttribute('data-plinko-target-select', '');
  target.appendChild(targetSelect);
  const outcome = document.createElement('label');
  outcome.setAttribute('data-plinko-outcome', '');
  const outcomeSelect = document.createElement('select');
  outcomeSelect.setAttribute('data-plinko-outcome-select', '');
  outcome.appendChild(outcomeSelect);
  append(cardRule, cardName, cardInstruction, target, outcome);

  const board = document.createElement('div');
  board.id = 'plinko-board';

  const drop = document.createElement('button');
  drop.id = 'plinko-drop';

  const result = document.createElement('div');
  result.id = 'plinko-result';

  const summary = document.createElement('div');
  summary.id = 'plinko-summary';
  ['total', 'drinks', 'gives', 'shots'].forEach((key) => {
    const value = document.createElement('strong');
    value.setAttribute(`data-plinko-${key}`, '');
    summary.appendChild(value);
  });

  const stormResults = document.createElement('dialog');
  stormResults.id = 'ball-storm-results';
  stormResults.showModal = () => { stormResults.open = true; };
  stormResults.close = () => { stormResults.open = false; };
  const resultsList = document.createElement('ul');
  const continueButton = document.createElement('button');
  append(stormResults, resultsList, continueButton);

  append(panel, back, close, cardRule, board, drop, result, summary, stormResults);
  modal.appendChild(panel);
  append(document.body, toggle, modal);

  return {
    toggle,
    modal,
    close,
    cardRule,
    cardName,
    outcome,
    outcomeSelect,
    drop,
    result,
    summary,
    stormResults,
    resultsList,
    continueButton
  };
}

function createMatterStub(document) {
  let nextBodyId = 1;
  const engines = [];
  let render;

  function createBody(options = {}) {
    return {
      id: nextBodyId++,
      label: options.label || '',
      plugin: { ...(options.plugin || {}) },
      ...options
    };
  }

  function listenersFor(target) {
    if (!target.__matterListeners) target.__matterListeners = new Map();
    return target.__matterListeners;
  }

  const Matter = {
    Bodies: {
      rectangle: (_x, _y, _width, _height, options) => createBody(options),
      circle: (x, y, _radius, options) => createBody({ ...options, position: { x, y } })
    },
    Composite: {
      add(world, bodies) {
        world.bodies.push(...(Array.isArray(bodies) ? bodies : [bodies]));
      },
      remove(world, body) {
        world.bodies = world.bodies.filter((candidate) => candidate !== body);
      },
      clear(world) {
        world.bodies = [];
      }
    },
    Engine: {
      create(options = {}) {
        const engine = { ...options, timing: { timestamp: 0 }, world: { bodies: [] } };
        engines.push(engine);
        return engine;
      },
      clear() {}
    },
    Events: {
      on(target, type, listener) {
        const listeners = listenersFor(target);
        const entries = listeners.get(type) || [];
        entries.push(listener);
        listeners.set(type, entries);
      },
      off(target, type, listener) {
        const listeners = listenersFor(target);
        const entries = listeners.get(type) || [];
        listeners.set(type, entries.filter((entry) => entry !== listener));
      }
    },
    Render: {
      create({ element, engine }) {
        const canvas = document.createElement('canvas');
        element.appendChild(canvas);
        render = { engine, canvas, textures: {} };
        return render;
      },
      run() {},
      stop() {}
    },
    Runner: {
      create: () => ({}),
      run() {},
      stop() {}
    }
  };

  return {
    Matter,
    advancePhysics(ms) {
      const engine = engines.at(-1);
      engine.timing.timestamp += ms;
      engine.__matterListeners.get('beforeUpdate').forEach((handler) => handler(engine.timing));
    },
    droppedBalls() {
      return engines.at(-1)?.world.bodies.filter((body) => body.label === 'plinko-ball') || [];
    },
    drawBallNames() {
      const names = [];
      render.context = {
        save() {},
        restore() {},
        fillText() {},
        measureText: (text) => ({ width: text.length * 15 }),
        strokeText: (name, x, y) => names.push({ name, x, y })
      };
      render.__matterListeners.get('afterRender').forEach((handler) => handler({ source: render }));
      return names;
    },
    resolveLatestBall(slotIndex = 0, ball = this.droppedBalls()[0]) {
      const engine = engines.at(-1);
      const sensor = engine?.world?.bodies.find(
        (body) => body.plugin?.plinkoSlotIndex === slotIndex
      );
      const collisionHandlers = engine?.__matterListeners?.get('collisionStart') || [];

      assert.ok(ball, 'expected a dropped Plinko ball');
      assert.ok(sensor, `expected Plinko sensor ${slotIndex}`);
      assert.ok(collisionHandlers.length > 0, 'expected a Plinko collision handler');

      collisionHandlers.forEach((handler) => {
        handler({ pairs: [{ bodyA: ball, bodyB: sensor }] });
      });
    }
  };
}

function createState() {
  return {
    players: [{ name: 'Alice', color: '#68EEEE' }, { name: 'Bob', color: '#EEAB68' }],
    currentPlayerIndex: 0,
    cardHistory: [],
    historyEntryCount: 0
  };
}

function activateCardPlinko(dom, onComplete, options = {}) {
  dom.window.dispatchEvent(new CustomEvent('plinko-card-activated', {
    detail: {
      name: 'One Drop',
      instruction: 'Drop exactly one ball.',
      playerName: 'Alice',
      playerCount: 2,
      players: [{ index: 0, name: 'Alice' }, { index: 1, name: 'Bob' }],
      playerIndex: 0,
      mode: 'one',
      dropLimit: 1,
      onComplete,
      ...options
    }
  }));
}

async function createHarness() {
  const dom = installDom();
  const previousMatter = globalThis.Matter;

  dom.window.setTimeout = setTimeout;
  dom.window.clearTimeout = clearTimeout;

  buildHistoryDom(dom.document);
  const refs = buildPlinkoModalDom(dom.document);
  const matter = createMatterStub(dom.document);
  globalThis.Matter = matter.Matter;

  const { initPlinkoModal } = await importFresh('../js/ui/plinkoModal.js', import.meta.url);
  const state = createState();
  await initPlinkoModal({ state });

  return {
    dom,
    refs,
    matter,
    state,
    cleanup() {
      if (previousMatter === undefined) delete globalThis.Matter;
      else globalThis.Matter = previousMatter;
      dom.cleanup();
    }
  };
}

test('closing card Plinko before a result keeps the card pending for reopening', async () => {
  const harness = await createHarness();
  const { dom, refs } = harness;
  let completionCount = 0;

  try {
    activateCardPlinko(dom, () => {
      completionCount += 1;
    });

    dom.click(refs.toggle);
    assert.equal(refs.cardRule.hidden, false);
    assert.equal(refs.cardName.textContent, 'One Drop');

    dom.click(refs.close);
    assert.equal(refs.modal.classList.contains('is-open'), false);
    assert.equal(completionCount, 0);

    dom.click(refs.toggle);
    assert.equal(refs.modal.classList.contains('is-open'), true);
    assert.equal(refs.cardRule.hidden, false);
    assert.equal(refs.cardName.textContent, 'One Drop');

    dom.click(refs.close);
    assert.equal(completionCount, 0);
  } finally {
    harness.cleanup();
  }
});

test('resolved card Plinko completes its turn exactly once when closed', async () => {
  const harness = await createHarness();
  const { dom, refs, matter } = harness;
  let completionCount = 0;

  try {
    activateCardPlinko(dom, () => {
      completionCount += 1;
    });

    dom.click(refs.toggle);
    dom.click(refs.drop);
    matter.resolveLatestBall();

    assert.equal(completionCount, 0);
    assert.equal(refs.summary.querySelector('[data-plinko-total]').textContent, '1');

    dom.click(refs.close);
    assert.equal(completionCount, 1);
    assert.match(harness.state.cardHistory[0], /^Plinko: 1 drop, Drink \d+, Give \d+, Give a shot \d+$/);

    dom.click(refs.close);
    dom.keydown(dom.document, 'Escape');
    assert.equal(completionCount, 1);
  } finally {
    harness.cleanup();
  }
});

test('Ball Pit Party keeps partial progress and requires exactly the rolled drop count', async () => {
  const harness = await createHarness();
  const { dom, refs, matter } = harness;
  let completionCount = 0;
  try {
    activateCardPlinko(dom, () => { completionCount += 1; }, { name: 'Ball Pit Party', mode: 'd4', dropLimit: 3 });
    dom.click(refs.toggle);
    assert.equal(refs.drop.textContent, 'Drop (3 left)');
    dom.click(refs.drop);
    dom.click(refs.close);
    assert.ok(refs.modal.classList.contains('is-open'));
    matter.resolveLatestBall();
    dom.click(refs.close);
    assert.equal(completionCount, 0);

    dom.click(refs.toggle);
    assert.equal(refs.drop.textContent, 'Drop (2 left)');
    assert.equal(refs.summary.querySelector('[data-plinko-total]').textContent, '1');
    dom.click(refs.drop);
    matter.resolveLatestBall();
    dom.click(refs.drop);
    matter.resolveLatestBall(0, matter.droppedBalls().at(-1));
    assert.equal(refs.drop.disabled, true);
    assert.equal(refs.summary.querySelector('[data-plinko-total]').textContent, '3');
    dom.click(refs.close);
    assert.equal(completionCount, 1);
  } finally {
    harness.cleanup();
  }
});

for (const [cardName, ballCount] of [
  ['Plan B', 1],
  ['Double or Nothing', 2]
]) {
  test(`${cardName} can finish after ${ballCount} landed ball(s)`, async () => {
    const harness = await createHarness();
    const { dom, refs, matter } = harness;
    const card = gameData.special.subcategories.find(({ name }) => name === cardName);
    let completionCount = 0;

    try {
      activateCardPlinko(dom, () => {
        completionCount += 1;
      }, { name: card.name, instruction: card.instruction, dropLimit: undefined, ...card.plinko });

      dom.click(refs.toggle);
      for (let index = 0; index < ballCount; index += 1) {
        dom.click(refs.drop);
      }

      const balls = matter.droppedBalls();
      assert.equal(balls.length, ballCount);
      for (const ball of balls) matter.resolveLatestBall(6, ball);
      assert.equal(refs.summary.querySelector('[data-plinko-total]').textContent, String(ballCount));

      dom.click(refs.close);
      assert.equal(completionCount, 1);
    } finally {
      harness.cleanup();
    }
  });
}

test('Plan B lets the player choose either landed result for the summary', async () => {
  const harness = await createHarness();
  const { dom, refs, matter } = harness;
  try {
    activateCardPlinko(dom, () => {}, { name: 'Plan B', mode: 'choose-one', dropLimit: 2 });
    dom.click(refs.toggle);
    dom.click(refs.drop);
    matter.resolveLatestBall(1);
    dom.click(refs.drop);
    matter.resolveLatestBall(2, matter.droppedBalls().at(-1));
    assert.equal(refs.outcome.hidden, false);
    assert.deepEqual(refs.outcomeSelect.children.map(option => option.textContent), ['Ball 1: Drink 8', 'Ball 2: Give 4']);
    refs.outcomeSelect.value = '1';
    refs.outcomeSelect.dispatchEvent({ type: 'change' });
    assert.equal(refs.summary.querySelector('[data-plinko-drinks]').textContent, '0');
    assert.equal(refs.summary.querySelector('[data-plinko-gives]').textContent, '4');
    dom.click(refs.close);
  } finally {
    harness.cleanup();
  }
});

test('a later generic Plinko session does not reuse card completion', async () => {
  const harness = await createHarness();
  const { dom, refs, matter } = harness;
  let completionCount = 0;

  try {
    activateCardPlinko(dom, () => {
      completionCount += 1;
    });

    dom.click(refs.toggle);
    dom.click(refs.drop);
    matter.resolveLatestBall();
    dom.click(refs.close);
    assert.equal(completionCount, 1);

    dom.click(refs.toggle);
    assert.equal(refs.cardRule.hidden, true);
    dom.click(refs.drop);
    matter.resolveLatestBall();
    dom.click(refs.close);

    assert.equal(completionCount, 1);
  } finally {
    harness.cleanup();
  }
});

test('Ball Storm staggers player-colored balls from the center and shows results after all land', async () => {
  const harness = await createHarness();
  const { dom, refs, matter } = harness;
  let completionCount = 0;

  try {
    activateCardPlinko(dom, () => {
      completionCount += 1;
    }, { mode: 'ball-storm', name: 'Ball Storm' });
    dom.click(refs.toggle);
    assert.equal(refs.drop.textContent, 'Drop all');
    assert.equal(refs.summary.hidden, true);

    dom.click(refs.drop);
    assert.equal(refs.drop.disabled, true);
    dom.click(refs.drop);
    assert.equal(matter.droppedBalls().length, 1);
    assert.equal(refs.result.textContent, '0 of 2 balls landed');

    const [firstBall] = matter.droppedBalls();
    assert.equal(firstBall.position.y, 45);
    assert.ok(Math.abs(firstBall.position.x - 390) < 4.01);
    firstBall.position.y = 120;
    matter.advancePhysics(399);
    assert.equal(matter.droppedBalls().length, 1);
    matter.advancePhysics(1);

    const balls = matter.droppedBalls();
    assert.equal(balls.length, 2);
    assert.equal(balls[1].position.y, 45);
    assert.ok(Math.abs(balls[1].position.x - 390) < 4.01);
    assert.ok(balls[0].collisionFilter.group < 0);
    assert.equal(balls[1].collisionFilter.group, balls[0].collisionFilter.group);
    const alice = balls.find((ball) => ball.render.fillStyle === '#68EEEE');
    const bob = balls.find((ball) => ball.render.fillStyle === '#EEAB68');
    assert.ok(alice && bob);
    const labels = matter.drawBallNames();
    assert.equal(labels.length, 2);
    for (const [name, ball] of [['Alice', alice], ['Bob', bob]]) {
      const label = labels.find((entry) => entry.name === name);
      assert.equal(label?.x, ball.position.x);
      assert.ok(label.y < ball.position.y);
    }

    matter.resolveLatestBall(2, bob);
    matter.resolveLatestBall(3, bob);
    assert.equal(refs.result.textContent, '1 of 2 balls landed');
    assert.ok(!refs.stormResults.open);

    matter.resolveLatestBall(1, alice);
    assert.equal(refs.stormResults.open, true);
    assert.deepEqual(refs.resultsList.children.map((row) => (
      row.children.map((cell) => cell.textContent)
    )), [['Alice', 'Drink 8'], ['Bob', 'Give 4']]);
    assert.equal(completionCount, 0);

    dom.click(refs.continueButton);
    assert.equal(refs.stormResults.open, false);
    assert.equal(refs.modal.classList.contains('is-open'), false);
    assert.equal(completionCount, 1);
  } finally {
    harness.cleanup();
  }
});

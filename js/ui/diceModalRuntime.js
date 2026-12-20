import { dieRotation, getDieFaces } from './diceGeometry.js';

const labelSize = { 4: 0.78, 6: 0.82, 8: 0.67, 10: 0.48, 12: 0.51, 20: 0.39 };

function drawDie(ctx, roll, rotate, radius) {
  const { faces, skin } = roll;
  const { name, color, ink } = skin;
  const sides = faces.length;
  const fontSize = radius * labelSize[sides];
  const finish = ctx.createLinearGradient(-radius, -radius, radius, radius);
  const metallic = name === 'gold' || name === 'pearl';
  if (metallic) {
    const gold = name === 'gold';
    finish.addColorStop(0, gold ? '#874109' : '#7395c2');
    finish.addColorStop(0.34, gold ? '#fff7b5cf' : '#ffffffdc');
    finish.addColorStop(0.49, gold ? '#ffbd3066' : '#b0eeff66');
    finish.addColorStop(0.63, gold ? '#ab510938' : '#e8a4ff42');
    finish.addColorStop(0.78, gold ? '#ffe783a8' : '#f6ffff99');
    finish.addColorStop(1, 'rgba(0,5,20,0.32)');
  } else {
    finish.addColorStop(0, 'rgba(255,255,255,0.28)');
    finish.addColorStop(0.46, 'rgba(255,255,255,0)');
    finish.addColorStop(1, 'rgba(0,5,20,0.32)');
  }
  ctx.font = `bold ${fontSize}px Arial, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';

  // Orthographic projection. Only front-facing polygons of a convex die are visible.
  faces.forEach((face, index) => {
    const [nx, ny, nz] = rotate(face.normal);
    if (nz <= 0) return;

    ctx.beginPath();
    for (const corner of face.corners) {
      const [x, y] = rotate(corner);
      ctx.lineTo(x * radius, y * radius);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    const light = Math.max(0, 0.78 * nz - 0.14 * nx - 0.23 * ny);
    ctx.fillStyle = `rgba(4, 12, 24, ${0.85 - 0.82 * light ** 2})`;
    ctx.fill();
    ctx.fillStyle = finish;
    ctx.globalAlpha = metallic ? nz : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1, radius * 0.04);
    ctx.strokeStyle = 'rgba(0, 9, 20, 0.42)';
    ctx.stroke();
    ctx.lineWidth *= 0.46;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.stroke();

    if (nz < 0.12) return;
    const [x, y] = rotate(face.center);
    const [a, b] = rotate(face.right);
    const [c, d] = rotate(face.down);
    ctx.save();
    ctx.transform(a, b, c, d, x * radius, y * radius);
    const prominent = nz > (sides === 20 ? 0.9 : 0.8);
    ctx.fillStyle = prominent ? ink : `rgba(255, 255, 249, ${0.14 + 0.48 * nz ** 3})`;
    const number = index + 1;
    ctx.fillText(String(number), 0, fontSize * 0.06);
    if (sides >= 9 && (number === 6 || number === 9)) {
      ctx.fillRect(-fontSize * 0.18, fontSize * 0.46, fontSize * 0.36, fontSize * 0.05);
    }
    ctx.restore();
  });
}

function layout(width, height, count) {
  let size = 0, columns = 1;
  for (let n = 1; n <= count; n++) {
    const available = Math.min(width / n, height / Math.ceil(count / n));
    if (available > size) {
      size = available;
      columns = n;
    }
  }
  size = Math.min(size, 220);
  return { size, columns, rows: Math.ceil(count / columns) };
}

function drawRoll(ctx, width, height, roll, elapsed) {
  const { dice } = roll;
  const { size, columns, rows } = layout(width, height, dice.length);
  // Leave room to tumble while keeping crowded rolls legible on small screens.
  const radius = Math.min(size * 0.43, Math.max(34, size * 0.36));
  const margin = radius * 1.15;
  ctx.clearRect(0, 0, width, height);

  dice.forEach((die, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, dice.length - row * columns);
    const targetX = width / 2 + size * (i % columns - (inRow - 1) / 2);
    const targetY = height / 2 + size * (row - (rows - 1) / 2);
    const t = Math.min(1, elapsed / die.duration);
    const remaining = (1 - t) ** 2;
    const bounce = Math.abs(Math.sin(Math.PI * 3 * t)) * remaining;
    const startX = margin + die.start * (width - 2 * margin);
    const x = targetX + (startX - targetX) * remaining;
    const y = targetY + (margin - targetY) * remaining ** 2;
    // Zero rotation aligns the result face with the overhead camera.
    const rotate = dieRotation(die.face, 12 * remaining, die.spin * remaining, 4 * remaining);

    ctx.save();
    ctx.translate(x, y);
    // From above, height changes the apparent size and the shadow's offset.
    const offset = radius * (0.08 + 0.5 * bounce);
    const shadow = ctx.createRadialGradient(offset, offset, radius * 0.45, offset, offset, radius);
    shadow.addColorStop(0, `rgba(0, 0, 0, ${0.46 - 0.4 * bounce})`);
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.beginPath();
    ctx.ellipse(offset, offset, radius, radius, 0, 0, 2 * Math.PI);
    ctx.fillStyle = shadow;
    ctx.fill();
    drawDie(ctx, roll, rotate, radius * (1 + 0.18 * bounce));
    ctx.restore();
  });
}

export function createDiceTray(tray) {
  let canvas, ctx, current, frameId;
  let width, height;
  let skin = { name: 'classic', color: '#2e8555', ink: '#fffef9' };

  function setSkin(next) {
    skin = next;
    if (!current) return;
    current.skin = skin;
    if (!current.resolve) drawRoll(ctx, width, height, current, Infinity);
  }

  function resize() {
    if (!ctx) return;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    width = tray.clientWidth;
    height = tray.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (current && !current.resolve) drawRoll(ctx, width, height, current, Infinity);
  }

  function open() {
    if (!tray) return false;
    try {
      if (!ctx) {
        canvas = document.createElement('canvas');
        ctx = canvas.getContext?.('2d');
        if (!ctx) return false;
        tray.replaceChildren(canvas);
      }
      resize();
      return true;
    } catch (error) {
      console.warn('Dice canvas unavailable.', error);
      return false;
    }
  }

  function clear() {
    if (frameId != null) window.cancelAnimationFrame(frameId);
    frameId = null;
    current?.resolve?.(false);
    current = null;
    ctx?.clearRect(0, 0, width, height);
  }

  function roll(sides, values) {
    clear();
    const faces = getDieFaces(sides);
    if (!ctx || !faces || !width || !height) return false;
    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const dice = values.map(value => ({
      face: faces[value - 1],
      start: Math.random(),
      spin: (Math.random() - 0.5) * 22,
      duration: 1150 + Math.random() * 300
    }));

    return new Promise(resolve => {
      current = { faces, skin, dice, resolve };
      let start;
      function frame(now) {
        start ??= now;
        const elapsed = reducedMotion ? Infinity : now - start;
        try {
          drawRoll(ctx, width, height, current, elapsed);
          if (dice.some(die => elapsed < die.duration)) {
            frameId = window.requestAnimationFrame(frame);
            return;
          }
          frameId = null;
          current.resolve = null;
          resolve(true);
        } catch (error) {
          console.warn('Dice animation unavailable.', error);
          clear();
        }
      }
      frameId = window.requestAnimationFrame(frame);
    });
  }

  return { open, roll, clear, resize, setSkin };
}

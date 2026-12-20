import { dieRotation, getDieFaces } from './diceGeometry.js';
import { createLaunch, simulateThrow } from './dicePhysics.js';
import { createFinish, drawFaceDetail } from './diceSkins.js';

const labelSize = { 4: 0.78, 6: 0.82, 8: 0.67, 10: 0.48, 12: 0.51, 20: 0.39 };

function drawDie(ctx, roll, rotate, radius, rotation) {
  const { faces, skin } = roll;
  const { name, color, ink } = skin;
  const sides = faces.length;
  const fontSize = radius * labelSize[sides];
  const finish = createFinish(ctx, name, radius, rotation);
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
    if (name === 'ice') ctx.globalAlpha = 0.72;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
    const light = Math.max(0, 0.78 * nz - 0.14 * nx - 0.23 * ny);
    ctx.fillStyle = `rgba(4, 12, 24, ${0.85 - 0.82 * light ** 2})`;
    ctx.fill();
    ctx.fillStyle = finish.gradient;
    ctx.globalAlpha = finish.reflective ? nz : 1;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.lineWidth = Math.max(1, radius * 0.04);
    ctx.strokeStyle = 'rgba(0, 9, 20, 0.42)';
    ctx.stroke();
    ctx.lineWidth *= 0.46;
    ctx.strokeStyle = finish.edge;
    ctx.stroke();

    if (nz < 0.12) return;
    const [x, y] = rotate(face.center);
    const [a, b] = rotate(face.right);
    const [c, d] = rotate(face.down);
    ctx.save();
    ctx.transform(a, b, c, d, x * radius, y * radius);
    const prominent = nz > (sides === 20 ? 0.9 : 0.8);
    const number = index + 1;
    if (nz > 0.4) drawFaceDetail(ctx, name, fontSize, number, nz);
    ctx.fillStyle = prominent ? ink : `rgba(255, 255, 249, ${0.14 + 0.48 * nz ** 3})`;
    ctx.fillText(String(number), 0, fontSize * 0.06);
    if (sides >= 9 && (number === 6 || number === 9)) {
      ctx.fillRect(-fontSize * 0.18, fontSize * 0.46, fontSize * 0.36, fontSize * 0.05);
    }
    ctx.restore();
  });
}

function drawRoll(ctx, width, height, roll, elapsed) {
  const { motion, dice } = roll;
  const { radius } = motion;
  ctx.clearRect(0, 0, width, height);

  motion.at(elapsed).forEach(({ x, y, z, scale, axes }, i) => {
    const rotate = dieRotation(dice[i], axes);
    ctx.save();
    ctx.translate(x, y);
    // From above, height changes the apparent size and the shadow's offset.
    const offset = radius * (0.08 + 0.5 * z);
    const shadow = ctx.createRadialGradient(offset, offset, radius * 0.45, offset, offset, radius);
    shadow.addColorStop(0, `rgba(0, 0, 0, ${0.46 - 0.4 * z})`);
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.beginPath();
    ctx.ellipse(offset, offset, radius, radius, 0, 0, 2 * Math.PI);
    ctx.fillStyle = shadow;
    ctx.fill();
    const sheen = 3 * (axes[0][2] - axes[1][2] + axes[1][0]);
    drawDie(ctx, roll, rotate, radius * scale, sheen);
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
    const changed = width !== tray.clientWidth || height !== tray.clientHeight;
    if (!changed && canvas.width === Math.round(width * scale) && canvas.height === Math.round(height * scale)) return;
    width = tray.clientWidth;
    height = tray.clientHeight;
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    if (!width || !height) return;
    if (changed && current) current.motion = simulateThrow(width, height, current.launches, current.faces.length);
    if (current) drawRoll(ctx, width, height, current, current.elapsed);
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
    const dice = values.map(value => faces[value - 1]);
    const launches = values.map(() => createLaunch());
    const motion = simulateThrow(width, height, launches, sides);

    return new Promise(resolve => {
      current = { faces, skin, dice, launches, motion, resolve, elapsed: reducedMotion ? Infinity : 0 };
      let start;
      function frame(now) {
        if (now !== undefined) {
          start ??= now;
          current.elapsed = now - start;
        }
        try {
          drawRoll(ctx, width, height, current, current.elapsed);
          if (current.elapsed < current.motion.duration) {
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
      // Paint immediately, then use the browser's animation clock.
      frame();
    });
  }

  return { open, roll, clear, resize, setSkin };
}

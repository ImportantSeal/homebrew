import test from 'node:test';
import assert from 'node:assert/strict';
import { createLaunch, simulateThrow } from '../js/ui/dicePhysics.js';
import { resolveContacts, silhouette } from '../js/ui/diceContacts.js';
import { dieRotation, getDieFaces } from '../js/ui/diceGeometry.js';
import { createSeededRng } from '../js/utils/rng.js';

test('a straight throw rebounds off the wall, loses height and settles face up', () => {
  const motion = simulateThrow(670, 398, [createLaunch(() => 0.5)]);
  const die = ms => motion.at(ms)[0];
  assert.ok(die(100).y > die(0).y);
  assert.ok(die(300).y < die(100).y);
  const heights = Array.from({ length: 240 }, (_, i) => die(i * 10).z);
  const landing = heights.findIndex((z, i) => i > 0 && z < heights[i - 1] && z < heights[i + 1]);
  assert.ok(landing > 0, 'the die bounces off the floor');
  assert.ok(Math.max(...heights.slice(120)) < Math.max(...heights.slice(0, 120)));
  assert.notDeepEqual(die(0).axes, die(300).axes);
  assert.equal(die(Infinity).z, 0);
  assert.deepEqual(die(Infinity).axes, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
});

test('two converging dice bounce apart before reaching the walls', () => {
  const launch = createLaunch(() => 0.5);
  const motion = simulateThrow(670, 398, [
    { ...launch, angle: 0.9 },
    { ...launch, angle: -0.9 }
  ]);
  const gap = ms => motion.at(ms)[1].x - motion.at(ms)[0].x;
  const closest = Math.min(...Array.from({ length: 20 }, (_, i) => gap(i * 10)));
  assert.ok(closest < gap(0));
  assert.ok(closest < 2 * motion.radius, 'rotated cubes can approach closer than their bounding circles');
  assert.ok(gap(200) > closest);
  assert.ok(gap(200) < 670 - 2 * motion.radius);
});

function square(x, y, vx) {
  return {
    x, y, vx, vy: 0, wz: 0, extent: 1, inertia: 0.22,
    hull: [[-0.6, -0.6], [0.6, -0.6], [0.6, 0.6], [-0.6, 0.6]]
  };
}

test('the point of contact determines spin and flat faces can pass without impact', () => {
  const a = square(3, 3, 4), b = square(4.5, 3, -4);
  resolveContacts([a, b], 10, 10);
  assert.equal(a.vx, 4);
  b.x = 4.2;
  resolveContacts([a, b], 10, 10);
  assert.ok(a.vx < 0 && b.vx > 0);
  assert.equal(a.wz, 0);
  assert.equal(b.wz, 0);

  const c = square(3, 3, 4), d = square(4.2, 3.7, -4);
  resolveContacts([c, d], 10, 10);
  assert.ok(Math.abs(c.wz) > 0 && Math.abs(d.wz) > 0);
  assert.ok(Math.abs(c.vx + d.vx) < 1e-8);
  const energy = die => die.vx ** 2 + die.vy ** 2 + die.inertia * die.wz ** 2;
  assert.ok(energy(c) + energy(d) < 32);
});

test('a glancing wall strike loses tangential speed and adds spin', () => {
  const body = square(0.58, 2, -3);
  body.vy = 4;
  resolveContacts([body], 10, 10);
  assert.ok(body.vx > 0 && body.vx < 3);
  assert.ok(body.vy > 0 && body.vy < 4);
  assert.ok(body.wz > 0);
});

function separated(a, b) {
  return a.some(([x, y], i) => {
    const [u, v] = a[(i + 1) % a.length];
    return b.every(([px, py]) => (u - x) * (py - y) <= (v - y) * (px - x));
  });
}

test('the rendered outlines stay inside the tray and separate in crowded throws', () => {
  const rng = createSeededRng(31);
  const launches = Array.from({ length: 20 }, () => createLaunch(rng.nextFloat));
  for (const sides of [4, 6, 8, 10, 12, 20]) {
    const faces = getDieFaces(sides);
    const vertices = [...new Set(faces.flatMap(face => face.corners))];
    for (const [width, height] of [[323, 334], [670, 398], [600, 160]]) {
      const motion = simulateThrow(width, height, launches, sides);
      for (let ms = 0; ms <= 2400; ms += 30) {
        const hulls = [];
        motion.at(ms).forEach(({ x, y, scale, axes }, i) => {
          const rotate = dieRotation(faces[i % sides], axes);
          const radius = motion.radius * scale;
          const points = vertices.map(vertex => {
            const [dx, dy] = rotate(vertex);
            return [x + dx * radius, y + dy * radius];
          });
          for (const [px, py] of points) {
            assert.ok(px >= 0 && px <= width && py >= 0 && py <= height, `d${sides} out of bounds`);
          }
          const hull = silhouette(points);
          for (const other of hulls) {
            assert.ok(separated(hull, other) || separated(other, hull), `d${sides} overlap at ${ms}ms`);
          }
          hulls.push(hull);
        });
      }
      assert.deepEqual(motion.at(Infinity), simulateThrow(width, height, launches, sides).at(Infinity));
    }
  }
});

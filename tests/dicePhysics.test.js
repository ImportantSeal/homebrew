import test from 'node:test';
import assert from 'node:assert/strict';
import { createLaunch, simulateThrow } from '../js/ui/dicePhysics.js';
import { createSeededRng } from '../js/utils/rng.js';

test('a straight throw rebounds off the wall, loses height and settles face up', () => {
  const motion = simulateThrow(670, 398, [createLaunch(() => 0.5)]);
  const die = ms => motion.at(ms)[0];
  assert.ok(die(100).y > die(0).y);
  assert.ok(die(300).y < die(100).y);
  assert.ok(die(400).z > die(300).z);
  assert.ok(die(400).z < die(100).z);
  assert.notEqual(die(0).pitch, die(300).pitch);
  const { z, pitch, yaw, roll } = die(Infinity);
  assert.deepEqual([z, pitch, yaw, roll], [0, 0, 0, 0]);
});

test('two converging dice bounce apart before reaching the walls', () => {
  const launch = createLaunch(() => 0.5);
  const motion = simulateThrow(670, 398, [
    { ...launch, angle: 0.9 },
    { ...launch, angle: -0.9 }
  ]);
  const gap = ms => motion.at(ms)[1].x - motion.at(ms)[0].x;
  assert.ok(gap(50) < gap(0));
  assert.ok(gap(100) > gap(50));
  assert.ok(gap(100) < 670 - 2 * motion.radius);
});

test('crowded throws stay in bounds and separate on mobile and desktop', () => {
  const rng = createSeededRng(31);
  const launches = Array.from({ length: 20 }, () => createLaunch(rng.nextFloat));
  for (const [width, height] of [[323, 334], [670, 398], [600, 160]]) {
    const motion = simulateThrow(width, height, launches);
    for (let ms = 0; ms <= 1500; ms += 10) {
      const poses = motion.at(ms);
      poses.forEach(({ x, y }, i) => {
        assert.ok(Math.min(x, y, width - x, height - y) >= motion.radius);
        for (let j = 0; j < i; j++) {
          assert.ok(Math.hypot(x - poses[j].x, y - poses[j].y) >= 2 * motion.radius);
        }
      });
    }
    assert.deepEqual(motion.at(Infinity), simulateThrow(width, height, launches).at(Infinity));
  }
});

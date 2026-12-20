import {
  getDieFaces, nearestRest, project, relativeRotation, restingOrientations, settle, spin
} from './diceGeometry.js';
import { resolveContacts, silhouette } from './diceContacts.js';

// Unit mass, distances in die radii, velocities per second.
const HZ = 120;
const DT = 1 / HZ;
const SETTLE_TICKS = Math.round(0.38 * HZ);
const IDENTITY = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
// Approximate moments of inertia for solid dice with unit circumradius.
const INERTIA = { 4: 0.133, 6: 0.222, 8: 0.2, 10: 0.21, 12: 0.29, 20: 0.29 };

export function createLaunch(random = Math.random) {
  return {
    x: random(),
    y: random(),
    angle: (random() - 0.5) * 1.65,
    speed: 3.2 + random() * 1.4,
    lift: 4 + random() * 3,
    tumble: 21 + random() * 12,
    twist: (random() - 0.5) * 22,
    ticks: Math.round((1.9 + random() * 0.4) * HZ)
  };
}

function launchDice(width, height, launches, sides) {
  let cell = 0, columns = 1;
  for (let n = 1; n <= launches.length; n++) {
    const size = Math.min(width / n, height / Math.ceil(launches.length / n));
    if (size > cell) {
      cell = size;
      columns = n;
    }
  }
  const radius = Math.min(cell * 0.36, Math.max(28, Math.min(220, cell) * 0.22));
  const contact = radius * 1.1;
  const speed = Math.min(width / radius, height / radius, 8);
  const bodies = launches.map((launch, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, launches.length - row * columns);
    const lane = width / inRow;
    const x = (i % columns) * lane + contact + launch.x * (lane - 2 * contact);
    const y = row * cell + contact + launch.y * (cell - 2 * contact) * 0.35;
    const angle = launch.angle + 0.9 * (0.5 - x / width);
    const dx = Math.sin(angle), dy = Math.cos(angle);
    const wx = -dy * launch.tumble, wy = dx * launch.tumble, wz = launch.twist;
    return {
      x: x / radius, y: y / radius, z: 1.65,
      vx: dx * launch.speed * speed, vy: dy * launch.speed * speed, vz: launch.lift,
      wx, wy, wz, axes: spin(IDENTITY, wx, wy, wz, 0.17),
      inertia: INERTIA[sides], ticks: launch.ticks
    };
  });
  return { radius, bodies };
}

// Normal impulse at the lowest vertex (or the centre of a supporting edge).
// Friction opposes the motion of the contact point, including its rotation.
function floorContact(body, points) {
  let bottom = 0;
  for (const point of points) bottom = Math.min(bottom, point[2]);
  if (body.z > -bottom) return;
  body.z = -bottom;
  let x = 0, y = 0, count = 0;
  for (const p of points) {
    if (p[2] > bottom + 0.012) continue;
    x += p[0];
    y += p[1];
    count++;
  }
  x /= count;
  y /= count;
  const { inertia } = body;
  const closing = -(body.vz + body.wx * y - body.wy * x);
  if (closing <= 0) return;
  const restitution = closing > 0.8 ? 0.6 : 0;
  const normal = (1 + restitution) * closing / (1 + (x * x + y * y) / inertia);
  body.vz += normal;
  body.wx += y * normal / inertia;
  body.wy -= x * normal / inertia;

  const sx = body.vx + body.wy * bottom - body.wz * y;
  const sy = body.vy + body.wz * x - body.wx * bottom;
  const slip = Math.hypot(sx, sy);
  if (slip > 0) {
    const drag = Math.min(0.2 * normal / slip, inertia / (inertia + x * x + y * y + bottom * bottom));
    const fx = -sx * drag, fy = -sy * drag;
    body.vx += fx;
    body.vy += fy;
    body.wx -= bottom * fy / inertia;
    body.wy += bottom * fx / inertia;
    body.wz += (x * fy - y * fx) / inertia;
  }
  body.wz *= 0.98;
}

function advance(body, tick, rests) {
  const left = Math.max(0, body.ticks - tick);
  // Keep most of the speed until late in the throw, then come to a full stop.
  const drag = Math.sqrt(left / (left + 1));
  body.x += body.vx * DT;
  body.y += body.vy * DT;
  body.vz -= 30 * DT;
  body.z += body.vz * DT;
  body.vx *= drag;
  body.vy *= drag;
  body.axes = spin(body.axes, body.wx, body.wy, body.wz, DT);
  if (left <= SETTLE_TICKS) {
    body.rest ??= nearestRest(body.axes, rests);
    const approach = 1 - left / SETTLE_TICKS;
    body.axes = settle(body.axes, body.rest, Math.min(1, 3 * approach / Math.max(1, left)));
  }
  body.wx *= drag;
  body.wy *= drag;
  body.wz *= drag;
}

export function simulateThrow(width, height, launches, sides = 6) {
  const faces = getDieFaces(sides);
  const vertices = [...new Set(faces.flatMap(face => face.corners))];
  const rests = restingOrientations(faces);
  const restingHeight = Math.max(...vertices.map(v => -project(rests[0], v)[2]));
  const { bodies, radius } = launchDice(width, height, launches, sides);
  const ticks = Math.max(...launches.map(launch => launch.ticks));
  const frames = [];
  for (let tick = 0; tick <= ticks; tick++) {
    for (const body of bodies) {
      if (tick) advance(body, tick, rests);
      const points = vertices.map(vertex => project(body.axes, vertex));
      floorContact(body, points);
      const remaining = Math.min(1, Math.max(0, body.ticks - tick) / SETTLE_TICKS);
      // The centre follows a smooth arc even as the lowest corner changes.
      // High bounces level off gradually so the die never hovers at a hard limit.
      const lifted = Math.max(0, body.z - restingHeight);
      body.height = 1.15 * (1 - Math.exp(-lifted / 1.15)) * remaining;
      body.extent = 1 + 0.065 * body.height;
      body.hull = silhouette(points);
      for (const point of body.hull) {
        point[0] *= body.extent;
        point[1] *= body.extent;
      }
    }
    resolveContacts(bodies, width / radius, height / radius);
    frames.push(bodies.map(body => ({
      x: body.x * radius, y: body.y * radius, z: body.height, scale: body.extent, axes: body.axes
    })));
  }

  // Change the local coordinate system once for the whole trajectory. The
  // chosen face stays attached to the same solid throughout the throw.
  for (const frame of frames) {
    frame.forEach((pose, i) => {
      pose.axes = relativeRotation(pose.axes, bodies[i].rest);
    });
  }
  return {
    radius,
    duration: ticks * 1000 / HZ,
    at: ms => frames[Math.max(0, Math.min(ticks, Math.round(ms * HZ / 1000)))]
  };
}

// The tray uses equal-mass discs for contacts. Height is measured in die radii.
// Fixed steps keep impacts independent of the display's refresh rate.
const HZ = 120;
const DT = 1 / HZ;
const RESTITUTION = 0.78;

export function createLaunch(random = Math.random) {
  return {
    x: random(),
    y: random(),
    angle: (random() - 0.5) * 1.9,
    speed: 3.2 + random() * 1.4,
    lift: 2 + random() * 3,
    tumble: 10 + random() * 11,
    twist: (random() - 0.5) * 22,
    ticks: Math.round((1.15 + random() * 0.3) * HZ)
  };
}

function launchDice(width, height, launches) {
  // Reserve enough room for every die to enter without overlapping.
  let cell = 0, columns = 1;
  for (let n = 1; n <= launches.length; n++) {
    const size = Math.min(width / n, height / Math.ceil(launches.length / n));
    if (size > cell) {
      cell = size;
      columns = n;
    }
  }
  const radius = Math.min(cell * 0.4, Math.max(34, Math.min(220, cell) * 0.36));
  const contact = radius * 1.07;
  const speed = Math.min(width, height, radius * 7);
  const bodies = launches.map((launch, i) => {
    const row = Math.floor(i / columns);
    const inRow = Math.min(columns, launches.length - row * columns);
    const lane = width / inRow;
    const x = (i % columns) * lane + contact + launch.x * (lane - 2 * contact);
    const y = row * cell + contact + launch.y * (cell - 2 * contact) * 0.4;
    const angle = launch.angle + 0.9 * (0.5 - x / width);
    const direction = y > height * 0.6 ? -1 : 1;
    return {
      x, y, z: 0.7, vz: launch.lift,
      vx: Math.sin(angle) * launch.speed * speed,
      vy: Math.cos(angle) * launch.speed * speed * direction,
      pitch: 0, yaw: 0, roll: 0,
      launch
    };
  });
  return { radius, contact, bodies };
}

function walls(body, width, height, r) {
  if (body.x < r || body.x > width - r) {
    if ((body.x < r) === (body.vx < 0)) body.vx *= -RESTITUTION;
    body.x = Math.max(r, Math.min(width - r, body.x));
  }
  if (body.y < r || body.y > height - r) {
    if ((body.y < r) === (body.vy < 0)) body.vy *= -RESTITUTION;
    body.y = Math.max(r, Math.min(height - r, body.y));
  }
}

function collide(a, b, diameter) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const squared = dx * dx + dy * dy;
  if (squared >= diameter * diameter) return 0;
  const distance = Math.sqrt(squared);
  const nx = distance ? dx / distance : 1;
  const ny = distance ? dy / distance : 0;
  const shift = (diameter - distance) / 2;
  a.x -= shift * nx;
  a.y -= shift * ny;
  b.x += shift * nx;
  b.y += shift * ny;

  // Transfer only the closing velocity along the contact normal.
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  const impulse = Math.max(0, closing) * (1 + RESTITUTION) / 2;
  a.vx -= impulse * nx;
  a.vy -= impulse * ny;
  b.vx += impulse * nx;
  b.vy += impulse * ny;
  return shift;
}

function advance(body, tick, radius) {
  const { launch } = body;
  const left = Math.max(0, launch.ticks - tick);
  const spin = left / launch.ticks;
  body.x += body.vx * DT;
  body.y += body.vy * DT;
  body.vz -= 38 * DT;
  body.z += body.vz * DT;
  if (body.z < 0) {
    body.z = 0;
    if (body.vz < -1.5) {
      body.vx *= 0.9;
      body.vy *= 0.9;
    }
    body.vz = body.vz < -1.5 ? -body.vz * 0.48 : 0;
  }

  // Blend free spin with rolling along the direction of travel.
  body.pitch -= (body.vy / radius + launch.tumble * spin) * DT;
  body.yaw += (body.vx / radius + launch.twist * spin) * DT;
  body.roll += launch.twist * spin * DT;
  const drag = left / (left + 1);
  body.vx *= drag;
  body.vy *= drag;
}

export function simulateThrow(width, height, launches) {
  const { bodies, radius, contact } = launchDice(width, height, launches);
  const ticks = Math.max(...launches.map(launch => launch.ticks));
  const frames = [];
  for (let tick = 0; tick <= ticks; tick++) {
    if (tick) {
      for (const body of bodies) {
        advance(body, tick, radius);
        walls(body, width, height, contact);
      }
      // Revisit contacts to resolve clusters pressed against a wall.
      for (let pass = 0; pass < 10; pass++) {
        let maxShift = 0;
        for (let i = 0; i < bodies.length; i++) {
          for (let j = i + 1; j < bodies.length; j++) {
            maxShift = Math.max(maxShift, collide(bodies[i], bodies[j], 2 * contact));
          }
        }
        for (const body of bodies) walls(body, width, height, contact);
        if (maxShift < 0.01) break;
      }
    }
    frames.push(bodies.map(({ x, y, z, pitch, yaw, roll }) => ({ x, y, z, pitch, yaw, roll })));
  }

  // Work back from the final orientation so each die lands on its sampled face.
  const final = bodies;
  for (const frame of frames) {
    frame.forEach((pose, i) => {
      pose.pitch -= final[i].pitch;
      pose.yaw -= final[i].yaw;
      pose.roll -= final[i].roll;
    });
  }
  return {
    radius,
    duration: ticks * 1000 / HZ,
    at: ms => frames[Math.max(0, Math.min(ticks, Math.round(ms * HZ / 1000)))]
  };
}

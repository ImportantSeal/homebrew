// Contacts use the silhouette of the rotating solid as seen from above.
// All distances here are in die radii. Keep a little room for the edge stroke.
const EDGE = 0.022;

function turn(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

export function silhouette(points) {
  points.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const hull = [];
  function add(p, start) {
    while (hull.length >= start + 2 && turn(hull[hull.length - 2], hull[hull.length - 1], p) <= 1e-8) {
      hull.pop();
    }
    hull.push(p);
  }
  for (const p of points) add(p, 0);
  const start = hull.length - 1;
  for (let i = points.length - 2; i >= 0; i--) add(points[i], start);
  hull.pop();
  return hull;
}

// Normal points from a to b (or into a wall). The lever arm of the contact
// transfers spin on a corner strike, and friction slows tangential slip.
function impact(a, b, nx, ny, x, y) {
  const ax = x - a.x, ay = y - a.y;
  const bx = b ? x - b.x : 0, by = b ? y - b.y : 0;
  const vx = a.vx - a.wz * ay - (b ? b.vx - b.wz * by : 0);
  const vy = a.vy + a.wz * ax - (b ? b.vy + b.wz * bx : 0);
  const closing = vx * nx + vy * ny;
  if (closing <= 0) return;

  const armA = ax * ny - ay * nx, armB = bx * ny - by * nx;
  const tanA = ax * nx + ay * ny, tanB = bx * nx + by * ny;
  const mass = b ? 2 : 1;
  const inertia = a.inertia;
  const restitution = closing < 1 ? 0 : b ? 0.63 : 0.69;
  const impulse = closing * (1 + restitution) / (mass + (armA ** 2 + armB ** 2) / inertia);
  // The normal impulse already changed the spin at an off-centre contact.
  const slip = vy * nx - vx * ny - impulse * (armA * tanA + armB * tanB) / inertia;
  const tangent = slip / (mass + (tanA ** 2 + tanB ** 2) / inertia);
  const friction = Math.max(-0.2 * impulse, Math.min(0.2 * impulse, tangent));
  const ix = impulse * nx - friction * ny, iy = impulse * ny + friction * nx;
  a.vx -= ix;
  a.vy -= iy;
  a.wz -= (armA * impulse + tanA * friction) / inertia;
  if (b) {
    b.vx += ix;
    b.vy += iy;
    b.wz += (armB * impulse + tanB * friction) / inertia;
  }
}

function walls(body, width, height) {
  let left = 0, right = 0, top = 0, bottom = 0;
  for (const [x, y] of body.hull) {
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  function push(nx, ny, limit, depth) {
    let count = 0, x = 0, y = 0;
    for (const p of body.hull) {
      if (p[0] * nx + p[1] * ny < limit - 0.01) continue;
      x += p[0];
      y += p[1];
      count++;
    }
    impact(body, null, nx, ny, body.x + x / count, body.y + y / count);
    body.x -= depth * nx;
    body.y -= depth * ny;
  }
  if (body.x + left < EDGE) push(-1, 0, -left, EDGE - body.x - left);
  if (body.x + right > width - EDGE) push(1, 0, right, body.x + right + EDGE - width);
  if (body.y + top < EDGE) push(0, -1, -top, EDGE - body.y - top);
  if (body.y + bottom > height - EDGE) push(0, 1, bottom, body.y + bottom + EDGE - height);
}

// Separating axis test. The shallowest penetration gives the contact normal.
function testEdges(a, b, hit, sign) {
  const dx = b.x - a.x, dy = b.y - a.y;
  let p = a.hull[a.hull.length - 1];
  for (const q of a.hull) {
    const ex = q[0] - p[0], ey = q[1] - p[1];
    p = q;
    const length = Math.sqrt(ex * ex + ey * ey);
    if (length < 1e-7) continue;
    const nx = ey / length, ny = -ex / length;
    let min = Infinity;
    for (const v of b.hull) {
      const d = nx * v[0] + ny * v[1];
      if (d < min) min = d;
    }
    const depth = nx * (q[0] - dx) + ny * (q[1] - dy) - min + 2 * EDGE;
    if (depth <= 0) return false;
    if (depth < hit.depth) {
      hit.depth = depth;
      hit.nx = nx * sign;
      hit.ny = ny * sign;
    }
  }
  return true;
}

// A flat strike acts through the middle of the shared edge. Choosing the first
// corner instead would make two perfectly centred cubes spin on impact.
function contactSpan(body, nx, ny, sign) {
  let plane = -Infinity;
  for (const [x, y] of body.hull) plane = Math.max(plane, sign * (x * nx + y * ny));
  let min = Infinity, max = -Infinity;
  for (const [x, y] of body.hull) {
    if (sign * (x * nx + y * ny) < plane - 0.005) continue;
    const tangent = (body.y + y) * nx - (body.x + x) * ny;
    min = Math.min(min, tangent);
    max = Math.max(max, tangent);
  }
  return { normal: body.x * nx + body.y * ny + sign * plane, min, max };
}

function collide(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (dx * dx + dy * dy > (a.extent + b.extent + 2 * EDGE) ** 2) return 0;
  const hit = { depth: Infinity };
  if (!testEdges(a, b, hit, 1) || !testEdges(b, a, hit, -1)) return 0;

  const { depth, nx, ny } = hit;
  const p = contactSpan(a, nx, ny, 1);
  const q = contactSpan(b, nx, ny, -1);
  const normal = (p.normal + q.normal) / 2;
  const tangent = (Math.max(p.min, q.min) + Math.min(p.max, q.max)) / 2;
  impact(a, b, nx, ny, normal * nx - tangent * ny, normal * ny + tangent * nx);
  a.x -= nx * depth / 2;
  a.y -= ny * depth / 2;
  b.x += nx * depth / 2;
  b.y += ny * depth / 2;
  return depth;
}

export function resolveContacts(bodies, width, height) {
  for (const body of bodies) walls(body, width, height);
  for (let pass = 0; pass < 10; pass++) {
    let maxDepth = 0;
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        maxDepth = Math.max(maxDepth, collide(bodies[i], bodies[j]));
      }
    }
    if (maxDepth === 0) break;
    for (const body of bodies) walls(body, width, height);
    if (maxDepth < 0.001) break;
  }
}

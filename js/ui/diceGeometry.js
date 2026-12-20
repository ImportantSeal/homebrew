const signs = [-1, 1];
const phi = (1 + Math.sqrt(5)) / 2;

function cyclic(x, y, z) {
  return [[x, y, z], [z, x, y], [y, z, x]];
}

const octahedron = signs.flatMap(s => cyclic(s, 0, 0));
const cube = signs.flatMap(x => signs.flatMap(y => signs.map(z => [x, y, z])));
const tetrahedron = cube.filter(([x, y, z]) => x * y * z > 0);
const icosahedron = signs.flatMap(y => signs.flatMap(z => cyclic(0, y, z * phi)));
const dodecahedron = [
  ...cube,
  ...signs.flatMap(y => signs.flatMap(z => cyclic(0, y * phi, z / phi)))
];

function trapezohedron() {
  // A zigzag ring between two poles. The height makes each kite planar.
  const pole = 1.25;
  const c = Math.cos(Math.PI / 5);
  const height = pole * (1 - c) / (1 + c);
  const vertices = [[0, 0, pole], [0, 0, -pole]];
  const normals = [];
  for (let i = 0; i < 10; i++) {
    const x = Math.cos(i * Math.PI / 5);
    const y = Math.sin(i * Math.PI / 5);
    const sign = i % 2 ? 1 : -1;
    vertices.push([x, y, -sign * height]);
    normals.push([x * (pole + height), y * (pole + height), sign]);
  }
  return { vertices, normals };
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross([x, y, z], [a, b, c]) {
  return [y * c - z * b, z * a - x * c, x * b - y * a];
}

function unit(v) {
  const length = Math.hypot(...v);
  return v.map(n => n / length);
}

function makeFace(vertices, normal) {
  const distances = vertices.map(v => dot(v, normal));
  const plane = Math.max(...distances);
  const corners = vertices.filter((v, i) => plane - distances[i] < 1e-6);
  const center = normal.map((_, i) => corners.reduce((sum, v) => sum + v[i], 0) / corners.length);
  const offset = v => v.map((n, i) => n - center[i]);
  // Use a vertex as the top of each label, or a straight edge on a cube.
  let up = unit(offset(corners[0]));
  const tangent = cross(up, normal);
  const angle = v => Math.atan2(dot(v, tangent), dot(v, up));
  corners.sort((a, b) => angle(offset(a)) - angle(offset(b)));
  if (vertices.length === 8) {
    const a = offset(corners[0]), b = offset(corners[1]);
    up = unit(a.map((n, i) => n + b[i]));
  }
  return { corners, center, normal, right: cross(normal, up), down: up.map(n => -n) };
}

const models = new Map();

export function getDieFaces(sides) {
  if (models.has(sides)) return models.get(sides);
  // Dual polyhedra supply each other's face normals.
  let shape;
  switch (sides) {
    case 4: shape = { vertices: tetrahedron, normals: tetrahedron.map(v => v.map(n => -n)) }; break;
    case 6: shape = { vertices: cube, normals: octahedron }; break;
    case 8: shape = { vertices: octahedron, normals: cube }; break;
    case 10: shape = trapezohedron(); break;
    case 12: shape = { vertices: dodecahedron, normals: icosahedron }; break;
    case 20: shape = { vertices: icosahedron, normals: dodecahedron }; break;
    default: return null;
  }

  const radius = Math.max(...shape.vertices.map(v => Math.hypot(...v)));
  const vertices = shape.vertices.map(v => v.map(n => n / radius));
  const faces = Array(sides);
  let index = 0;
  for (const normal of shape.normals.map(unit)) {
    // Opposite faces add up to sides + 1.
    const opposite = faces.findIndex(face => face && dot(face.normal, normal) < -0.99999);
    const position = opposite < 0 ? index++ : sides - 1 - opposite;
    faces[position] = makeFace(vertices, normal);
  }
  models.set(sides, faces);
  return faces;
}

// Each row of an orientation maps a local vector to one camera axis.
export function project(axes, v) {
  return [dot(axes[0], v), dot(axes[1], v), dot(axes[2], v)];
}

export function dieRotation(face, axes) {
  const local = [face.right, face.down, face.normal];
  return v => project(axes, project(local, v));
}

export function relativeRotation(axes, rest) {
  return axes.map(axis => project(rest, axis));
}

// Integrate a world-space angular velocity using Rodrigues' rotation formula.
export function spin(axes, wx, wy, wz, dt) {
  const speed = Math.hypot(wx, wy, wz);
  if (!speed) return axes;
  const x = wx / speed, y = wy / speed, z = wz / speed;
  const c = Math.cos(speed * dt), s = Math.sin(speed * dt), t = 1 - c;
  const combine = (a, b, d) => [
    a * axes[0][0] + b * axes[1][0] + d * axes[2][0],
    a * axes[0][1] + b * axes[1][1] + d * axes[2][1],
    a * axes[0][2] + b * axes[1][2] + d * axes[2][2]
  ];
  return [
    combine(c + t * x * x, t * x * y - s * z, t * x * z + s * y),
    combine(t * x * y + s * z, c + t * y * y, t * y * z - s * x),
    combine(t * x * z - s * y, t * y * z + s * x, c + t * z * z)
  ];
}

// Pick the nearest equivalent orientation before assigning the sampled labels.
// Polygonal faces have rotational symmetry, the kites on a d10 do not.
export function restingOrientations(faces) {
  const order = faces.length === 10 ? 1 : faces[0].corners.length;
  return faces.flatMap(face => Array.from({ length: order }, (_, i) =>
    spin([face.right, face.down, face.normal], 0, 0, 1, i * 2 * Math.PI / order)
  ));
}

export function nearestRest(axes, options) {
  let best, max = -Infinity;
  for (const candidate of options) {
    const score = dot(axes[0], candidate[0]) + dot(axes[1], candidate[1]) + dot(axes[2], candidate[2]);
    if (score > max) {
      best = candidate;
      max = score;
    }
  }
  return best;
}

export function settle(axes, rest, weight) {
  if (weight >= 1) return rest;
  const blend = i => axes[i].map((n, j) => n + (rest[i][j] - n) * weight);
  const normal = unit(blend(2));
  const down = unit(cross(normal, blend(0)));
  return [cross(down, normal), down, normal];
}

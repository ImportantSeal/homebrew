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

// Express a point in the result face's coordinate system, then tumble the die.
// At the end of the throw the selected number is upright, facing the viewer.
export function dieRotation(face, pitch, yaw, roll) {
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  return v => {
    const x = dot(face.right, v), y = dot(face.down, v), z = dot(face.normal, v);
    const y1 = cx * y - sx * z;
    const z1 = sx * y + cx * z;
    const x2 = cy * x + sy * z1;
    return [cz * x2 - sz * y1, sz * x2 + cz * y1, cy * z1 - sy * x];
  };
}

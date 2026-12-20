// Gradient overlays are shared by all visible faces of a die.
const finishes = {
  gold: [[0, '#874109'], [0.34, '#fff7b5cf'], [0.49, '#ffbd3066'], [0.63, '#ab510938'], [0.78, '#ffe783a8'], [1, '#00051452']],
  pearl: [[0, '#7395c2'], [0.34, '#ffffffdc'], [0.49, '#b0eeff66'], [0.63, '#e8a4ff42'], [0.78, '#f6ffff99'], [1, '#00051452']],
  obsidian: [[0, '#06070c'], [0.34, '#11121c'], [0.4, '#54536a99'], [0.44, '#292837'], [0.65, '#04050b'], [1, '#434255']],
  galaxy: [[0, '#090a29'], [0.31, '#30237d'], [0.42, '#962baf'], [0.53, '#47288c'], [0.65, '#151e66'], [1, '#080929']],
  lava: [[0, '#a52107'], [0.35, '#401114'], [0.56, '#200f17'], [0.78, '#63140a'], [1, '#f5450b']],
  ice: [[0, '#35bfffbb'], [0.3, '#d7ffffc9'], [0.4, '#58bcff99'], [0.67, '#93faffcc'], [0.78, '#ffffffc9'], [1, '#188bfd77']],
  toxic: [[0, '#70bb10'], [0.32, '#102f10'], [0.56, '#051109'], [0.7, '#132f0d'], [1, '#7bca14']]
};

const edges = {
  obsidian: '#e8bd70a6',
  galaxy: '#bda4ffb8',
  lava: '#ff691bdb',
  ice: '#eaffffed',
  toxic: '#a3ff3de6',
  holographic: '#ffffffe6'
};

export function createFinish(ctx, name, radius, rotation) {
  const gradient = ctx.createLinearGradient(-radius, -radius, radius, radius);
  const stops = finishes[name];
  if (name === 'holographic') {
    // Follow the tumble so the spectrum stops moving when the die settles.
    for (let i = 0; i <= 8; i++) {
      gradient.addColorStop(i / 8, `hsl(${430 - i * 60 + rotation * 45}, 100%, 76%)`);
    }
  } else if (stops) {
    for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  } else {
    gradient.addColorStop(0, 'rgba(255,255,255,0.28)');
    gradient.addColorStop(0.46, 'rgba(255,255,255,0)');
    gradient.addColorStop(1, 'rgba(0,5,20,0.32)');
  }
  return {
    gradient,
    reflective: Boolean(stops) || name === 'holographic',
    edge: edges[name] ?? 'rgba(255,255,255,0.42)'
  };
}

// Coordinates follow the face's local axes so markings stay put as it spins.
const stars = [
  [-0.48, -0.5], [0.18, -0.54], [0.5, 0.03], [-0.52, 0.32], [0.39, 0.48],
  [-0.33, 0.53], [0.53, -0.42], [-0.12, -0.66], [-0.62, -0.1], [0.65, 0.23]
];
const cracks = [
  [[-0.8, -0.38], [-0.46, -0.26], [-0.57, -0.05], [-0.41, 0.16], [-0.56, 0.44], [-0.4, 0.82]],
  [[-0.46, -0.26], [-0.26, -0.47], [-0.3, -0.86]],
  [[0.08, -0.84], [0.4, -0.39], [0.35, -0.26], [0.61, -0.08], [0.46, 0.17], [0.78, 0.36]],
  [[0.46, 0.17], [0.37, 0.49], [0.53, 0.79]]
];

export function drawFaceDetail(ctx, name, size, number, facing) {
  if (name !== 'galaxy' && name !== 'lava' && name !== 'ice') return;
  ctx.save();
  ctx.clip();
  // Give two-digit labels more space and soften detail on sloping faces.
  const scale = number >= 10 ? size * 1.48 : size;
  ctx.globalAlpha = Math.min(1, facing ** 2);
  ctx.scale(scale, scale);
  ctx.rotate(number * Math.PI / 2);
  if (name === 'galaxy') {
    ctx.fillStyle = '#fffaff';
    for (const [x, y] of stars) ctx.fillRect(x, y, 0.03, 0.03);
    ctx.fillRect(-0.49, -0.18, 0.14, 0.02);
    ctx.fillRect(-0.43, -0.24, 0.02, 0.14);
  } else if (name === 'lava') {
    ctx.beginPath();
    for (const [start, ...points] of cracks) {
      ctx.moveTo(...start);
      for (const point of points) ctx.lineTo(...point);
    }
    ctx.lineWidth = 0.075;
    ctx.strokeStyle = '#ff35059c';
    ctx.stroke();
    ctx.lineWidth = 0.026;
    ctx.strokeStyle = '#ffb431';
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-1, 0.4);
    ctx.lineTo(-0.32, -0.3);
    ctx.lineTo(-0.12, -1);
    ctx.moveTo(1, -0.7);
    ctx.lineTo(0.34, 0.32);
    ctx.lineTo(0.7, 1);
    ctx.fillStyle = '#efffff8c';
    ctx.fill();
  }
  ctx.restore();
}

import { resolveRng } from '../utils/rng.js';

export function clampInt(n, min, max, fallback) {
  const x = Number.parseInt(String(n), 10);
  if (Number.isNaN(x)) return fallback;
  return Math.max(min, Math.min(max, x));
}

export function randomDieValues(sides, qty, rng) {
  const activeRng = resolveRng(rng);
  return Array.from({ length: qty }, () => Math.floor(activeRng.nextFloat() * sides) + 1);
}

export function formatSignedInt(value) {
  const n = Number(value) || 0;
  if (n > 0) return `+${n}`;
  return String(n);
}

export function formatNotation(qty, sides, modifier = 0) {
  const mod = Number(modifier) || 0;
  const base = `${qty}d${sides}`;
  if (mod === 0) return base;
  return `${base}${formatSignedInt(mod)}`;
}

export function currentPlayerName(state) {
  const p = state.players?.[state.currentPlayerIndex];
  return p?.name || 'Someone';
}

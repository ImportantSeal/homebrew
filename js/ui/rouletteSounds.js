import { createSeededRng } from '../utils/rng.js';

const TAU = 2 * Math.PI;

function createSoundBuffer(context, duration, seed, sampleAt) {
  const { sampleRate } = context;
  const buffer = context.createBuffer(1, Math.round(duration * sampleRate), sampleRate);
  const samples = buffer.getChannelData(0);
  const rng = createSeededRng(seed);
  const fadeSamples = Math.round(0.012 * sampleRate);
  let low = 0;
  let mid = 0;
  let peak = 0;

  for (let i = 0; i < samples.length; i += 1) {
    const noise = 2 * rng.nextFloat() - 1;
    low += 0.033 * (noise - low);
    mid += 0.25 * (noise - mid);
    const fade = Math.min(1, (samples.length - 1 - i) / fadeSamples);
    samples[i] = sampleAt(i / sampleRate, low, mid - low, noise - mid) * fade;
    peak = Math.max(peak, Math.abs(samples[i]));
  }

  const level = 0.9 / peak;
  for (let i = 0; i < samples.length; i += 1) {
    samples[i] *= level;
  }
  return buffer;
}

function metallicTap(time, mid, high) {
  if (time < 0) return 0;

  const attack = Math.min(1, time / 0.00035);
  const ring = 0.42 * Math.sin(TAU * 2620 * time) + 0.26 * Math.sin(TAU * 1630 * time);
  const snap = (0.65 * high + 0.23 * mid) * Math.exp(-time / 0.0028);
  return attack * (snap + ring * Math.exp(-time / 0.009));
}

function clickSample(time, low, mid, high) {
  return metallicTap(time, mid, high) + 0.46 * metallicTap(time - 0.0145, mid, high);
}

function shotSample(time, low, mid, high) {
  const attack = Math.min(1, time / 0.0007);
  const crack = (1.1 * high + 0.85 * mid) * Math.exp(-time / 0.009);
  const blast = (1.2 * mid + 3 * low) * Math.exp(-time / 0.048);
  const bassPhase = TAU * (65 * time + 2.1 * (1 - Math.exp(-time / 0.024)));
  const thump = 0.74 * Math.sin(bassPhase) * Math.exp(-time / 0.043);
  const tail = 0.35 * (mid + 1.7 * low) * Math.exp(-time / 0.091);
  return attack * (crack + blast + thump + tail);
}

export function createRouletteSounds(context) {
  return {
    rouletteClick: createSoundBuffer(context, 0.10, 9145, clickSample),
    rouletteShot: createSoundBuffer(context, 0.37, 5549, shotSample)
  };
}

import modal from '@audio/synth-modal';
import {
  defaultOptions as collisionDefaults,
  falloffOptions,
  getWAVBlob,
  timbreOptions,
} from 'collision-synth';
import type { MaterialProfile } from '../types.js';
import { clamp, mulberry32 } from '../scales.js';

const csCache = new Map<string, Float32Array>();
const modalCache = new Map<string, Float32Array>();
const MAX_CACHE = 96;

function setBounded(map: Map<string, Float32Array>, key: string, val: Float32Array): void {
  if (map.size >= MAX_CACHE) {
    const first = map.keys().next().value;
    if (first !== undefined) map.delete(first);
  }
  map.set(key, val);
}

/**
 * Linear resampler from srcSr to dstSr.
 */
export function resampleMono(
  input: Float32Array,
  srcSr: number,
  dstSr: number
): Float32Array {
  if (srcSr === dstSr || input.length < 2) return input;
  const ratio = srcSr / dstSr;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const a = input[Math.min(idx, input.length - 1)];
    const b = input[Math.min(idx + 1, input.length - 1)];
    out[i] = a + (b - a) * frac;
  }
  return out;
}

/**
 * Synthesizes a physically-grounded modal resonator buffer using `@audio/synth-modal`,
 * resampled cleanly to `sr` (48,000 Hz by default).
 */
export function synthModalResonance(opts: {
  freqHz: number;
  material: MaterialProfile;
  durationSec: number;
  strike: number;
  dampingFactor: number;
  sr: number;
  seed: number;
  exciter?: 'impulse' | 'noise';
}): Float32Array {
  const { freqHz, material, durationSec, strike, dampingFactor, sr, seed } = opts;
  const qFreq = Math.round(freqHz * 2) / 2;
  const qDur = Math.round(durationSec * 20) / 20;
  const qStrike = Math.round(strike * 10) / 10;
  const cacheKey = `${material.id}|${qFreq}|${qDur}|${qStrike}|${opts.exciter ?? 'impulse'}|${sr}`;

  const cached = modalCache.get(cacheKey);
  if (cached) return cached;

  const t60 = clamp(material.t60 * (durationSec / Math.max(0.08, material.t60)) * 0.9, 0.05, 2.2);
  const raw = modal(clamp(freqHz, 35, 6500), {
    model: material.modalModel,
    nmodes: material.nmodes,
    t60,
    damping: clamp(material.damping * dampingFactor, 0.15, 2.2),
    inharmonicity: material.inharmonicity,
    strike: clamp(strike, 0.08, 0.92),
    exciter: opts.exciter ?? 'impulse',
    duration: qDur,
    fs: 44100,
    amp: 0.85,
    seed,
  });

  const resampled = resampleMono(raw, 44100, sr);
  // Normalize modal peak gently so caller blends predictably
  let peak = 1e-6;
  for (let i = 0; i < resampled.length; i++) {
    const a = Math.abs(resampled[i]);
    if (a > peak) peak = a;
  }
  if (peak > 1e-5) {
    const g = 0.85 / peak;
    for (let i = 0; i < resampled.length; i++) resampled[i] *= g;
  }

  setBounded(modalCache, cacheKey, resampled);
  return resampled;
}

/**
 * Synchronous Collision Synth layer using `collision-synth`'s own harmonic timbre
 * (`timbreOptions.zeno`), exponential metalness falloff (`falloffOptions.exp`), and
 * distortion curves (`defaultOptions.distortion`), plus optional async `getWAVBlob` cache.
 */
export function synthCollisionLayer(opts: {
  freqHz: number;
  metalness: number;
  loudness?: number;
  durationSec: number;
  sr: number;
  seed: number;
}): Float32Array {
  const { freqHz, metalness, durationSec, sr, seed } = opts;
  const qFreq = Math.round(freqHz);
  const qMetal = Math.round(metalness * 20) / 20;
  const qDur = Math.round(clamp(durationSec, 0.08, 1.4) * 20) / 20;
  const cacheKey = `${qFreq}|${qMetal}|${qDur}|${sr}`;

  const cached = csCache.get(cacheKey);
  if (cached) return cached;

  const csSr = 44100;
  const n = Math.max(64, Math.round(qDur * csSr));
  const buf = new Float32Array(n);
  const rng = mulberry32(seed);
  const freq = clamp(qFreq, 45, 5000);
  const period = Math.max(2, Math.round(csSr / freq / 2));
  const falloffFn = falloffOptions.exp;
  const timbreFn = timbreOptions.zeno;
  const ampFactorFn = collisionDefaults.distortion.amplitude.factor;
  const m = clamp(qMetal, 0, 1.2);

  let peak = 1e-6;
  for (let d = 0; d < n; d++) {
    const p = period;
    let g = 0;
    for (let h = 0; h < 10; h++) {
      g += timbreFn(h) * 100 * Math.sin((2 * Math.PI * d) / ((h + 1) * p));
    }
    g *= ampFactorFn(d, p);
    g += rng.bipolar() * 4.5;
    g *= falloffFn(g, d, m);
    buf[d] = g;
    const a = Math.abs(g);
    if (a > peak) peak = a;
  }

  const scale = (opts.loudness ?? 0.75) / peak;
  for (let i = 0; i < n; i++) buf[i] *= scale;

  const out = resampleMono(buf, csSr, sr);
  setBounded(csCache, cacheKey, out);
  return out;
}

/**
 * Optional async helper using `collision-synth`'s `getWAVBlob` directly to warm cache.
 */
export async function prewarmCollisionSynthBlob(opts: {
  frequency: number | string;
  metalness: number;
  loudness?: number;
  seconds?: number;
}): Promise<Float32Array> {
  const blob = getWAVBlob({
    frequency: opts.frequency,
    metalness: opts.metalness,
    loudness: opts.loudness ?? 0.75,
    seconds: clamp(opts.seconds ?? 0.4, 0.08, 1.5),
  });
  const ab = await blob.arrayBuffer();
  const dv = new DataView(ab);
  const sr = dv.getUint32(24, true);
  const dataOffset = 44;
  const count = Math.floor((ab.byteLength - dataOffset) / 2);
  const mono = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    mono[i] = dv.getInt16(dataOffset + i * 2, true) / 32768;
  }
  return resampleMono(mono, sr, 48000);
}

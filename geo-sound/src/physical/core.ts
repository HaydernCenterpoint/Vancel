/**
 * Physical sound core — shared primitives (RNG, filters, noise, stereo placement, envelope analysis).
 * Zero dependencies, deterministic, runs identically in browsers and Node.
 */

export const TAU = Math.PI * 2;
export const SPEED_OF_SOUND = 343;

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const dbToGain = (db: number): number => Math.pow(10, db / 20);

export interface Rng {
  (): number;
  range(a: number, b: number): number;
  bipolar(): number;
  gauss(): number;
}

/** mulberry32 + Box-Muller. Same seed -> same sound, always. */
export function createRng(seed: number): Rng {
  let s = (Math.floor(seed) >>> 0) || 0x9e3779b9;
  let spare: number | null = null;
  const next = (() => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Rng;
  next.range = (a: number, b: number) => a + (b - a) * next();
  next.bipolar = () => next() * 2 - 1;
  next.gauss = () => {
    if (spare !== null) {
      const v = spare;
      spare = null;
      return v;
    }
    let u = 0;
    while (u < 1e-12) u = next();
    const v = next();
    const m = Math.sqrt(-2 * Math.log(u));
    spare = m * Math.sin(TAU * v);
    return m * Math.cos(TAU * v);
  };
  return next;
}

export type FilterMode = 'low' | 'band' | 'bandn' | 'high';

/** Zero-delay-feedback state-variable filter (Cytomic TPT). */
export function createSvf(sr: number): (x: number, fc: number, q?: number, mode?: FilterMode) => number {
  let ic1 = 0;
  let ic2 = 0;
  return (x, fc, q = 0.707, mode = 'low') => {
    const g = Math.tan((Math.PI * clamp(fc, 10, sr * 0.45)) / sr);
    const k = 1 / Math.max(0.05, q);
    const a1 = 1 / (1 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2 * v1 - ic1;
    ic2 = 2 * v2 - ic2;
    if (mode === 'low') return v2;
    if (mode === 'band') return v1;
    if (mode === 'bandn') return k * v1;
    return x - k * v1 - v2;
  };
}

export function createOnePole(sr: number): (x: number, fc: number) => number {
  let z = 0;
  return (x, fc) => {
    const a = Math.exp((-TAU * clamp(fc, 1, sr * 0.49)) / sr);
    z = (1 - a) * x + a * z;
    return z;
  };
}

export function whiteNoise(n: number, rng: Rng): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rng.gauss();
  return out;
}

/** Paul Kellet pink noise, unit RMS. */
export function pinkNoise(n: number, rng: Rng): Float32Array {
  const out = new Float32Array(n);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    const w = rng.gauss();
    b0 = 0.99765 * b0 + w * 0.099046;
    b1 = 0.963 * b1 + w * 0.2965164;
    b2 = 0.57 * b2 + w * 1.0526913;
    const y = b0 + b1 + b2 + w * 0.1848;
    out[i] = y;
    sum += y * y;
  }
  const rms = Math.sqrt(sum / Math.max(1, n)) + 1e-12;
  for (let i = 0; i < n; i++) out[i] /= rms;
  return out;
}

export interface StereoBuffer {
  left: Float32Array;
  right: Float32Array;
  sr: number;
}

export function createStereo(durSec: number, sr: number): StereoBuffer {
  const n = Math.max(32, Math.round(durSec * sr));
  return { left: new Float32Array(n), right: new Float32Array(n), sr };
}

export interface PlaceOptions {
  /** Start time in seconds. */
  at?: number;
  gain?: number;
  /** -1 (left) .. +1 (right). */
  pan?: number;
}

/**
 * Place a mono source in the stereo field like a real head would hear it:
 * equal-power level difference + interaural time delay + head-shadow low-pass on the far ear.
 */
export function placeMono(dst: StereoBuffer, mono: ArrayLike<number>, opts: PlaceOptions = {}): void {
  const sr = dst.sr;
  const pan = clamp(opts.pan ?? 0, -1, 1);
  const gain = opts.gain ?? 1;
  const i0 = Math.round((opts.at ?? 0) * sr);
  const th = ((pan + 1) * Math.PI) / 4;
  const gL = Math.cos(th) * gain;
  const gR = Math.sin(th) * gain;
  const itd = Math.round(Math.abs(pan) * 0.00058 * sr);
  const shadowFc = 20000 * (1 - 0.78 * Math.abs(pan)) + 800;
  const farLp = createOnePole(sr);
  const farIsLeft = pan > 0;
  const len = dst.left.length;

  for (let i = 0; i < mono.length; i++) {
    const x = mono[i];
    const far = Math.abs(pan) > 0.02 ? farLp(x, shadowFc) : x;
    const xl = farIsLeft ? far : x;
    const xr = farIsLeft ? x : far;
    const il = i0 + i + (farIsLeft ? itd : 0);
    const ir = i0 + i + (farIsLeft ? 0 : itd);
    if (il >= 0 && il < len) dst.left[il] += xl * gL;
    if (ir >= 0 && ir < len) dst.right[ir] += xr * gR;
  }
}

export function mixInto(dst: StereoBuffer, src: StereoBuffer, atSec = 0, gain = 1): void {
  const i0 = Math.round(atSec * dst.sr);
  const n = Math.min(src.left.length, dst.left.length - i0);
  for (let i = 0; i < n; i++) {
    if (i0 + i < 0) continue;
    dst.left[i0 + i] += src.left[i] * gain;
    dst.right[i0 + i] += src.right[i] * gain;
  }
}

/** 5 ms RMS envelope apex (same definition as the Clockwork acoustic audit). */
export function rmsApexSec(left: Float32Array, right: Float32Array, sr: number): number {
  const n = Math.min(left.length, right.length);
  const w = Math.max(1, Math.floor(sr / 200));
  const hop = Math.max(1, Math.floor(sr / 1000));
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const m = 0.5 * (left[i] + right[i]);
    prefix[i + 1] = prefix[i] + m * m;
  }
  let best = 0;
  let bestStart = 0;
  for (let s = 0; s + 1 <= n; s += hop) {
    const e = Math.min(n, s + w);
    const v = (prefix[e] - prefix[s]) / Math.max(1, e - s);
    if (v > best) {
      best = v;
      bestStart = s;
    }
    if (e === n) break;
  }
  return (bestStart + w * 0.5) / sr;
}

/** Shift a buffer in time (positive = later), keeping its length. */
export function shiftStereo(buf: StereoBuffer, shiftSec: number): StereoBuffer {
  const n = buf.left.length;
  const d = Math.round(shiftSec * buf.sr);
  const out = { left: new Float32Array(n), right: new Float32Array(n), sr: buf.sr };
  for (let i = 0; i < n; i++) {
    const j = i - d;
    if (j >= 0 && j < n) {
      out.left[i] = buf.left[j];
      out.right[i] = buf.right[j];
    }
  }
  return out;
}

/** Cut trailing silence below `thresholdDb` relative to peak (keeps a short safety pad). */
export function trimTail(buf: StereoBuffer, thresholdDb = -72, minSec = 0.03): StereoBuffer {
  const n = buf.left.length;
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(buf.left[i]), Math.abs(buf.right[i]));
  if (peak <= 0) return buf;
  const thr = peak * dbToGain(thresholdDb);
  let last = 0;
  for (let i = n - 1; i >= 0; i--) {
    if (Math.abs(buf.left[i]) > thr || Math.abs(buf.right[i]) > thr) {
      last = i;
      break;
    }
  }
  const keep = Math.min(n, Math.max(Math.round(minSec * buf.sr), last + Math.round(0.01 * buf.sr)));
  return { left: buf.left.slice(0, keep), right: buf.right.slice(0, keep), sr: buf.sr };
}

/** Gentle raised-cosine fade-out over the last `ms` milliseconds. */
export function fadeOutTail(buf: StereoBuffer, ms: number): void {
  const n = buf.left.length;
  const f = Math.min(n, Math.round((ms / 1000) * buf.sr));
  for (let i = 0; i < f; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, f));
    buf.left[n - 1 - i] *= w;
    buf.right[n - 1 - i] *= w;
  }
}

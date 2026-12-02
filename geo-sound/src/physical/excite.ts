/**
 * Excitation models — the forces that make objects ring.
 *  - Hertzian contact pulses (hard contacts are short & bright, soft contacts long & dark)
 *  - surface contact noise (grit / fibre texture during contact)
 *  - stick-slip friction (squeaks when smooth, scrapes when rough)
 *  - rolling contact over a fractal surface profile (van den Doel style)
 */
import { TAU, clamp, createOnePole, createSvf, type Rng } from './core.js';

/**
 * Contact duration (seconds) from the hardness of both bodies and the impact force.
 * Two springs in series: the softer body dominates. Harder hits are slightly shorter (Hertz: v^-1/5).
 */
export function contactTime(hardA: number, hardB: number, force = 0.7): number {
  const a = clamp(hardA, 0.02, 1);
  const b = clamp(hardB, 0.02, 1);
  const h = (2 * a * b) / (a + b);
  const tauHard = 0.00007;
  const tauSoft = 0.0068;
  const tau = tauHard * Math.pow(tauSoft / tauHard, 1 - h);
  return tau * Math.pow(clamp(force, 0.04, 1.5) / 0.7, -0.2);
}

/** Add a Hertzian half-sine^1.5 force pulse at fractional sample position `at`. */
export function addHertzPulse(dst: Float32Array, atSample: number, tau: number, sr: number, amp = 1): void {
  const len = Math.max(2, tau * sr);
  const start = Math.floor(atSample);
  const frac = atSample - start;
  const n = Math.ceil(len) + 2;
  for (let i = 0; i < n; i++) {
    const t = (i - frac) / len;
    if (t <= 0 || t >= 1) continue;
    const idx = start + i;
    if (idx >= 0 && idx < dst.length) dst[idx] += amp * Math.pow(Math.sin(Math.PI * t), 1.5);
  }
}

export interface ContactNoiseOptions {
  roughness: number;
  fc: number;
  amp: number;
  /** Length multiplier relative to contact time. */
  spread?: number;
}

/** Surface texture noise generated while two bodies touch (wood grain, stone grit, plastic tick). */
export function addContactNoise(
  dst: Float32Array,
  atSample: number,
  tau: number,
  sr: number,
  rng: Rng,
  o: ContactNoiseOptions
): void {
  const dur = tau * (1.5 + (o.spread ?? 6) * o.roughness) + 0.0008;
  const n = Math.round(dur * sr);
  const bp = createSvf(sr);
  const start = Math.round(atSample);
  const q = 0.6 + 1.4 * (1 - o.roughness);
  for (let i = 0; i < n; i++) {
    const u = i / n;
    const env = Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.6)), 0.6) * Math.exp(-u * 4);
    const fc = o.fc * (0.85 + 0.3 * rng());
    const idx = start + i;
    if (idx >= 0 && idx < dst.length) dst[idx] += bp(rng.gauss(), fc, q, 'bandn') * env * o.amp;
  }
}

export interface FrictionOptions {
  /** Sliding speed (m/s) over the excitation, sampled per output sample (or a constant). */
  speed: number | ((t: number) => number);
  /** Normal force 0..1 */
  normal: number;
  roughness: number;
  /** Characteristic slip rate in Hz at 1 m/s (stick-slip pitch for smooth surfaces). */
  slipHz?: number;
  /** Surface noise fc. */
  noiseFc?: number;
}

/**
 * Stick-slip friction excitation: stress accumulates with sliding until it beats static friction,
 * then releases as an impulse. Smooth + high normal force -> regular squeal; rough -> irregular scrape.
 */
export function frictionExcitation(lenSamples: number, sr: number, rng: Rng, o: FrictionOptions): Float32Array {
  const out = new Float32Array(lenSamples);
  const speedAt = typeof o.speed === 'function' ? o.speed : () => o.speed as number;
  const slipHz = o.slipHz ?? 420;
  const rough = clamp(o.roughness, 0, 1);
  const muS = 1;
  const muK = 0.55 + 0.25 * (1 - rough);
  let stress = 0;
  let thresh = muS;
  const grit = createSvf(sr);
  const gritFc = o.noiseFc ?? 3500;
  const lp = createOnePole(sr);
  // stiffness so that 1 m/s gives ~slipHz releases per second
  const k = slipHz * (muS - muK);

  for (let i = 0; i < lenSamples; i++) {
    const t = i / sr;
    const v = Math.max(0, speedAt(t));
    stress += (v * k) / sr;
    if (stress >= thresh) {
      const release = stress - muK * (0.9 + 0.2 * rng());
      out[i] += release * o.normal * (0.8 + 0.4 * rng()) * (rng() < 0.5 ? 1 : -1) * (0.4 + 0.6 * (1 - rough));
      stress = muK * (0.85 + 0.25 * rng());
      thresh = muS * (1 + rough * 0.6 * rng.gauss());
      if (thresh < muK + 0.05) thresh = muK + 0.05;
    }
    // broadband surface grit proportional to speed and roughness
    const g = grit(rng.gauss(), gritFc * (0.7 + 0.6 * rng()), 0.8, 'bandn');
    out[i] += lp(g, 9000) * rough * v * o.normal * 0.35;
  }
  return out;
}

export interface RollingOptions {
  speed: number | ((t: number) => number);
  /** Ball radius (m). Bigger balls ride over small bumps -> darker rumble. */
  radius: number;
  roughness: number;
  weight?: number;
}

/**
 * Rolling contact: a fractal (1/f^2) surface profile is followed by the ball; the ball filters out
 * bumps smaller than its contact patch, and occasionally loses contact and re-impacts (micro-hits).
 */
export function rollingExcitation(lenSamples: number, sr: number, rng: Rng, o: RollingOptions): Float32Array {
  const out = new Float32Array(lenSamples);
  const speedAt = typeof o.speed === 'function' ? o.speed : () => o.speed as number;
  const rough = clamp(o.roughness, 0, 1);
  const weight = o.weight ?? 1;
  // spatial profile at 0.25 mm resolution, brown-ish noise
  const res = 0.00025;
  let maxTravel = 0;
  for (let i = 0; i < lenSamples; i += 64) maxTravel += (Math.max(0, speedAt(i / sr)) * 64) / sr;
  const pn = Math.max(64, Math.ceil(maxTravel / res) + 8);
  const profile = new Float32Array(pn);
  let z = 0;
  for (let i = 0; i < pn; i++) {
    z = 0.985 * z + rng.gauss() * (0.4 + rough);
    profile[i] = z;
  }
  const contactLp = createOnePole(sr);
  const bumpEvery = 0.0012 + 0.006 * (1 - rough); // metres between pronounced bumps
  let nextBump = bumpEvery * rng.range(0.3, 1.7);
  let x = 0;
  let h1 = 0;
  let h2 = 0;
  for (let i = 0; i < lenSamples; i++) {
    const v = Math.max(0, speedAt(i / sr));
    x += v / sr;
    const p = x / res;
    const i0 = Math.min(pn - 2, Math.floor(p));
    const h = profile[i0] + (profile[i0 + 1] - profile[i0]) * (p - i0);
    // contact patch low-pass: cutoff grows with speed, falls with radius
    const fc = clamp((v / Math.sqrt(Math.max(0.001, o.radius) * 0.0004)) * 0.6, 30, 6000);
    const hf = contactLp(h, fc);
    const acc = hf - 2 * h1 + h2;
    h2 = h1;
    h1 = hf;
    out[i] += acc * 60 * weight;
    if (x >= nextBump) {
      out[i] += (rng() < 0.5 ? -1 : 1) * Math.pow(rng(), 2.2) * (0.25 + 0.75 * rough) * Math.min(1, v / 1.5) * weight;
      nextBump = x + bumpEvery * rng.range(0.25, 1.9);
    }
  }
  return out;
}

/** Tiny smoothed click impulse (used for ratchets, latches, escapements). */
export function addClick(dst: Float32Array, atSample: number, sr: number, amp: number, tau = 0.00012): void {
  addHertzPulse(dst, atSample, tau, sr, amp);
}

/** Exponential decay constant helper: time (s) to fall 60 dB -> per-sample multiplier. */
export function t60ToMul(t60: number, sr: number): number {
  return Math.exp(-6.907755 / (Math.max(1e-4, t60) * sr));
}

export const PHASE_STEP = (f: number, sr: number): number => (TAU * f) / sr;

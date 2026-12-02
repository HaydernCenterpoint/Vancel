/**
 * Modal synthesis — objects ring at their own (inharmonic) vibration modes, and those modes are
 * driven by a contact force signal rather than painted on as sine waves with envelopes.
 *
 * Damping follows the loss-factor model sigma(f) = sigma0 + pi * eta * f * (f/1kHz)^slope,
 * so high partials die faster than low ones exactly like real wood, metal, glass and plastic.
 */
import { TAU, clamp, type Rng } from './core.js';

export type Geometry = 'bar' | 'plate' | 'membrane' | 'shell' | 'block' | 'string' | 'tuned';

export interface PhysMaterial {
  id: string;
  geometry: Geometry;
  /** Loss factor (internal friction). Steel ~0.0005, glass ~0.0015, wood ~0.01, plastic ~0.03, rubber ~0.1. */
  eta: number;
  /** Frequency exponent applied on top of the loss factor. */
  etaSlope: number;
  /** Frequency-independent damping (air, support, hand) in 1/s. */
  sigma0: number;
  /** Contact stiffness 0 (rubber/felt) .. 1 (steel). Sets contact time -> brightness. */
  hardness: number;
  /** Surface grit 0..1: contact noise, scrape texture, rolling bumps. */
  roughness: number;
  modeCount: number;
  /** Amount of near-degenerate mode splitting (beating / shimmer), 0..1. */
  doublet: number;
  /** Mode amplitude tilt in dB per octave above the fundamental. */
  tiltDb: number;
  /** Center frequency of contact / surface noise. */
  noiseFc: number;
  /** Amplitude-dependent pitch glide (tension modulation) as a fraction of f. */
  glide: number;
}

const M = (p: Omit<PhysMaterial, 'id'>, id: string): PhysMaterial => ({ id, ...p });

export const PHYS_MATERIALS: Record<string, PhysMaterial> = {
  wood: M({ geometry: 'block', eta: 0.011, etaSlope: 0.3, sigma0: 7, hardness: 0.55, roughness: 0.45, modeCount: 30, doublet: 0.15, tiltDb: -2.5, noiseFc: 2600, glide: 0 }, 'wood'),
  metal: M({ geometry: 'plate', eta: 0.0007, etaSlope: 0.55, sigma0: 2.4, hardness: 0.95, roughness: 0.12, modeCount: 44, doublet: 0.6, tiltDb: -1.2, noiseFc: 6500, glide: 0 }, 'metal'),
  glass: M({ geometry: 'shell', eta: 0.0016, etaSlope: 0.2, sigma0: 1.6, hardness: 0.9, roughness: 0.05, modeCount: 22, doublet: 0.9, tiltDb: -1.0, noiseFc: 7500, glide: 0 }, 'glass'),
  plastic: M({ geometry: 'plate', eta: 0.032, etaSlope: 0.15, sigma0: 16, hardness: 0.62, roughness: 0.2, modeCount: 22, doublet: 0.2, tiltDb: -3, noiseFc: 3600, glide: 0 }, 'plastic'),
  rubber: M({ geometry: 'membrane', eta: 0.11, etaSlope: 0.1, sigma0: 30, hardness: 0.08, roughness: 0.5, modeCount: 12, doublet: 0, tiltDb: -6, noiseFc: 900, glide: 0.07 }, 'rubber'),
  stone: M({ geometry: 'block', eta: 0.0055, etaSlope: 0.5, sigma0: 26, hardness: 0.86, roughness: 0.8, modeCount: 32, doublet: 0.1, tiltDb: -2, noiseFc: 4200, glide: 0 }, 'stone'),
  cartoon: M({ geometry: 'membrane', eta: 0.012, etaSlope: 0.1, sigma0: 4, hardness: 0.45, roughness: 0.1, modeCount: 10, doublet: 0.1, tiltDb: -4.5, noiseFc: 1800, glide: 0.2 }, 'cartoon'),
  // Foley helpers used by SoundForge recipes
  steelBar: M({ geometry: 'tuned', eta: 0.00035, etaSlope: 0.7, sigma0: 1.1, hardness: 0.95, roughness: 0.05, modeCount: 6, doublet: 0.5, tiltDb: 0, noiseFc: 5000, glide: 0 }, 'steelBar'),
  brass: M({ geometry: 'plate', eta: 0.0012, etaSlope: 0.5, sigma0: 18, hardness: 0.9, roughness: 0.1, modeCount: 26, doublet: 0.5, tiltDb: -1.5, noiseFc: 6000, glide: 0 }, 'brass'),
  keycap: M({ geometry: 'shell', eta: 0.028, etaSlope: 0.2, sigma0: 40, hardness: 0.7, roughness: 0.15, modeCount: 16, doublet: 0.3, tiltDb: -2, noiseFc: 4500, glide: 0 }, 'keycap'),
  paper: M({ geometry: 'plate', eta: 0.06, etaSlope: 0.1, sigma0: 45, hardness: 0.3, roughness: 0.95, modeCount: 20, doublet: 0.1, tiltDb: -2, noiseFc: 5200, glide: 0 }, 'paper'),
  desk: M({ geometry: 'plate', eta: 0.018, etaSlope: 0.25, sigma0: 14, hardness: 0.6, roughness: 0.4, modeCount: 36, doublet: 0.2, tiltDb: -3.5, noiseFc: 2200, glide: 0 }, 'desk'),
  floor: M({ geometry: 'plate', eta: 0.022, etaSlope: 0.3, sigma0: 22, hardness: 0.55, roughness: 0.55, modeCount: 40, doublet: 0.2, tiltDb: -4, noiseFc: 1800, glide: 0 }, 'floor'),
  skin: M({ geometry: 'membrane', eta: 0.035, etaSlope: 0.1, sigma0: 6, hardness: 0.25, roughness: 0.2, modeCount: 14, doublet: 0.3, tiltDb: -3.5, noiseFc: 1500, glide: 0.18 }, 'skin'),
  flesh: M({ geometry: 'membrane', eta: 0.2, etaSlope: 0.1, sigma0: 60, hardness: 0.12, roughness: 0.3, modeCount: 8, doublet: 0, tiltDb: -6, noiseFc: 1200, glide: 0 }, 'flesh'),
  felt: M({ geometry: 'membrane', eta: 0.3, etaSlope: 0, sigma0: 90, hardness: 0.22, roughness: 0.1, modeCount: 4, doublet: 0, tiltDb: -8, noiseFc: 800, glide: 0 }, 'felt'),
  spring: M({ geometry: 'string', eta: 0.0009, etaSlope: 0.4, sigma0: 8, hardness: 0.9, roughness: 0.05, modeCount: 10, doublet: 0.3, tiltDb: -1, noiseFc: 7000, glide: 0 }, 'spring'),
};

export function resolveMaterial(m: PhysMaterial | string | undefined, fallback = 'wood'): PhysMaterial {
  if (!m) return PHYS_MATERIALS[fallback];
  if (typeof m === 'string') return PHYS_MATERIALS[m] ?? PHYS_MATERIALS[fallback];
  return m;
}

export interface Mode {
  f: number;
  a: number;
  sigma: number;
}

interface RatioAmp {
  r: number;
  a: number;
  pair?: boolean;
}

// Free-free Euler-Bernoulli beam: beta_n L
const BAR_BETA = [4.7300408, 7.8532046, 10.9956078, 14.1371655, 17.2787596];
function barRatios(count: number, strike: number): RatioAmp[] {
  const out: RatioAmp[] = [];
  const b0 = BAR_BETA[0] * BAR_BETA[0];
  for (let n = 0; n < count; n++) {
    const beta = n < BAR_BETA.length ? BAR_BETA[n] : (n + 1.5) * Math.PI;
    // approximate mode shape at the strike point (nodes kill modes, like real bars)
    const shape = Math.abs(Math.sin((n + 1.5) * Math.PI * strike)) * 0.85 + 0.15;
    out.push({ r: (beta * beta) / b0, a: shape });
  }
  return out;
}

// Circular membrane: ratios of Bessel zeros j_mn / j_01 with angular order m
const MEMBRANE: Array<[number, number]> = [
  [1.0, 0], [1.594, 1], [2.136, 2], [2.296, 0], [2.653, 3], [2.918, 1], [3.156, 4], [3.501, 2],
  [3.6, 0], [3.652, 5], [4.06, 3], [4.154, 6], [4.601, 4], [4.832, 1], [4.903, 7], [5.131, 5],
];
function membraneRatios(count: number, strike: number): RatioAmp[] {
  return MEMBRANE.slice(0, count).map(([r, m], i) => {
    // centre hits favour m=0 modes, edge hits favour higher angular modes
    const radial = m === 0 ? 1 - 0.7 * strike : Math.pow(strike, 0.6 * m) * (0.6 + 0.4 * strike);
    return { r, a: radial / Math.sqrt(1 + i * 0.35), pair: m > 0 };
  });
}

// Thin shell (cup / bell / glass rim): flexural modes n = 2, 3, 4 ... with axial companions.
// Striking at angle theta around the rim weights each mode by |cos(n * theta)|.
function shellRatios(count: number, rng: Rng, strike: number): RatioAmp[] {
  const g = (n: number) => (n * (n * n - 1)) / Math.sqrt(n * n + 1);
  const base = g(2);
  const theta = strike * Math.PI;
  const out: RatioAmp[] = [];
  for (let n = 2; out.length < count; n++) {
    const w = 0.25 + 0.75 * Math.abs(Math.cos(n * theta));
    out.push({ r: g(n) / base, a: w / Math.pow(n - 1, 0.9), pair: true });
    if (out.length < count && n > 2) {
      out.push({ r: (g(n) / base) * (1.17 + 0.06 * rng()), a: (0.35 * (1.25 - w)) / Math.pow(n - 1, 1.1), pair: true });
    }
  }
  return out;
}

// Rectangular plate: f_mn ~ (m/a)^2 + (n/b)^2, amplitude by mode shape at the strike point
function plateRatios(count: number, aspect: number, sx: number, sy: number): RatioAmp[] {
  const list: RatioAmp[] = [];
  for (let m = 1; m <= 12; m++) {
    for (let n = 1; n <= 12; n++) {
      const f = m * m + (n * aspect) * (n * aspect);
      const shape = Math.abs(Math.sin(m * Math.PI * sx) * Math.sin(n * Math.PI * sy));
      list.push({ r: f, a: 0.12 + 0.88 * shape });
    }
  }
  list.sort((p, q) => p.r - q.r);
  const f0 = list[0].r;
  return list.slice(0, count).map((p) => ({ r: p.r / f0, a: p.a }));
}

// Solid block: bending along two axes + torsion family -> dense, woody, non-harmonic spectrum
function blockRatios(count: number, strike: number, widthRatio: number, rng: Rng): RatioAmp[] {
  const a = barRatios(count, strike);
  const b = barRatios(count, 1 - strike).map((p) => ({ r: p.r / (widthRatio * widthRatio), a: p.a * 0.55 }));
  const torsionBase = 1.45 + 0.35 * rng();
  const tor: RatioAmp[] = [];
  for (let k = 1; k <= count; k++) tor.push({ r: torsionBase * k, a: 0.32 / Math.sqrt(k) });
  const all = [...a, ...b, ...tor].filter((p) => p.r >= 1).sort((p, q) => p.r - q.r);
  return all.slice(0, count);
}

// Stiff string (spring wire, rubber band): nearly harmonic with stiffness stretch
function stringRatios(count: number, stiffness: number, strike: number): RatioAmp[] {
  const out: RatioAmp[] = [];
  for (let n = 1; n <= count; n++) {
    out.push({ r: n * Math.sqrt(1 + stiffness * n * n), a: Math.abs(Math.sin(n * Math.PI * strike)) / n });
  }
  return out;
}

export interface BuildModesOptions {
  rng: Rng;
  sr: number;
  /** Strike position 0..1 (0 = centre/end, depending on geometry). */
  strike?: number;
  strikeY?: number;
  aspect?: number;
  count?: number;
  /** Damping multiplier (>1 = deader, <1 = rings longer). */
  damping?: number;
  /** Std-dev of random per-mode detune (fraction). Real objects are never perfectly tuned. */
  detune?: number;
  /** Explicit ratio/amplitude list for tuned instruments (overrides geometry). */
  tuned?: Array<[number, number]>;
  /** 0..1: suppress inharmonic partials so the pitch reads clearly (musical presets). */
  tonalFocus?: number;
  /** Extra amplitude tilt in dB/oct (positive = brighter). */
  brightnessDb?: number;
}

export function buildModes(material: PhysMaterial | string, f0: number, o: BuildModesOptions): Mode[] {
  const mat = resolveMaterial(material);
  const rng = o.rng;
  const count = Math.max(1, Math.round(o.count ?? mat.modeCount));
  const strike = clamp(o.strike ?? 0.22 + 0.2 * rng(), 0.02, 0.98);
  const detune = o.detune ?? 0.006;
  const damping = o.damping ?? 1;
  const nyq = o.sr * 0.45;

  let ratios: RatioAmp[];
  if (o.tuned) {
    ratios = o.tuned.map(([r, a]) => ({ r, a, pair: true }));
  } else {
    switch (mat.geometry) {
      case 'bar':
        ratios = barRatios(count, strike);
        break;
      case 'membrane':
        ratios = membraneRatios(count, strike);
        break;
      case 'shell':
        ratios = shellRatios(count, rng, strike);
        break;
      case 'plate':
        ratios = plateRatios(count, o.aspect ?? 0.62 + 0.3 * rng(), strike, o.strikeY ?? 0.3 + 0.35 * rng());
        break;
      case 'string':
        ratios = stringRatios(count, 0.0009, strike);
        break;
      case 'block':
      default:
        ratios = blockRatios(count, strike, o.aspect ?? 0.32 + 0.25 * rng(), rng);
        break;
    }
  }

  const focus = clamp(o.tonalFocus ?? 0, 0, 1);
  const tilt = mat.tiltDb + (o.brightnessDb ?? 0);
  const modes: Mode[] = [];
  // manufacturing tolerance: no two "identical" objects are tuned exactly alike
  const unit = o.tuned ? 1 : 1 + rng.gauss() * 0.004;

  for (let k = 0; k < ratios.length; k++) {
    const { r, a, pair } = ratios[k];
    const jitter = k === 0 && o.tuned ? 0 : rng.gauss() * detune * (k === 0 ? 0.4 : 1);
    const f = f0 * unit * r * (1 + jitter);
    if (f < 20 || f > nyq) continue;
    const octaves = Math.log2(Math.max(1, r));
    let amp = a * Math.pow(10, (tilt * octaves) / 20) * rng.range(0.78, 1.18);
    if (focus > 0 && k > 0) {
      const nearHarmonic = Math.abs(r - Math.round(r)) < 0.06;
      amp *= nearHarmonic ? 1 - 0.3 * focus : 1 - 0.85 * focus;
    }
    const sigma =
      (mat.sigma0 + Math.PI * mat.eta * f * Math.pow(f / 1000, mat.etaSlope)) * damping * rng.range(0.88, 1.14);

    const split = pair ? mat.doublet : mat.doublet * 0.3;
    if (k > 0 && split > 0 && rng() < split) {
      const df = rng.range(0.0007, 0.0045);
      const share = rng.range(0.35, 0.65);
      modes.push({ f, a: amp * share, sigma });
      modes.push({ f: f * (1 + df), a: amp * (1 - share), sigma: sigma * rng.range(0.9, 1.15) });
    } else {
      modes.push({ f, a: amp, sigma });
    }
  }
  return modes;
}

export interface ModalRenderOptions {
  /** Pitch glide fraction applied while the object is excited hard (tension modulation). */
  glide?: number;
  /** Glide envelope time constant (s). */
  glideTau?: number;
}

/**
 * Drive a bank of 2-pole resonators with an excitation (force) signal.
 * Output length = lenSamples. Each mode stops computing once it has decayed below -100 dB.
 */
export function renderModal(
  modes: Mode[],
  excitation: Float32Array,
  lenSamples: number,
  sr: number,
  opts: ModalRenderOptions = {}
): Float32Array {
  const out = new Float32Array(lenSamples);
  const excLen = Math.min(excitation.length, lenSamples);
  let lastExc = 0;
  for (let i = excLen - 1; i >= 0; i--) {
    if (excitation[i] !== 0) {
      lastExc = i;
      break;
    }
  }
  const glide = opts.glide ?? 0;
  const glideTau = Math.max(0.005, opts.glideTau ?? 0.08);
  const glideDecay = Math.exp(-1 / (glideTau * sr));

  for (const m of modes) {
    const r = Math.exp(-m.sigma / sr);
    const life = Math.min(lenSamples, lastExc + Math.ceil((11.5 / Math.max(0.5, m.sigma)) * sr));
    let y1 = 0;
    let y2 = 0;
    if (glide === 0) {
      const th = (TAU * m.f) / sr;
      const c1 = 2 * r * Math.cos(th);
      const c2 = -r * r;
      const gin = m.a * Math.sin(th);
      for (let i = 0; i < life; i++) {
        const x = i < excLen ? excitation[i] : 0;
        const y = c1 * y1 + c2 * y2 + gin * x;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    } else {
      let env = 0;
      const c2 = -r * r;
      for (let i = 0; i < life; i++) {
        const x = i < excLen ? excitation[i] : 0;
        env = Math.max(Math.abs(x), env * glideDecay);
        const f = m.f * (1 + glide * Math.min(1, env * 4));
        const th = (TAU * f) / sr;
        const y = 2 * r * Math.cos(th) * y1 + c2 * y2 + m.a * Math.sin(th) * x;
        y2 = y1;
        y1 = y;
        out[i] += y;
      }
    }
  }
  return out;
}

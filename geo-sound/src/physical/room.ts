/**
 * Procedural acoustic spaces — image-source early reflections for a shoebox room plus a
 * frequency-dependent diffuse tail (highs die first), convolved with FFT.
 * Replaces comb-filter reverbs, whose metallic ringing is a classic "synthetic" tell.
 */
import { SPEED_OF_SOUND, clamp, createRng, createSvf, type StereoBuffer } from './core.js';

export interface RoomPreset {
  dims: [number, number, number];
  t60: number;
  /** T60 multiplier for highs (>4 kHz) and lows (<300 Hz). */
  hfRatio: number;
  lfRatio: number;
  /** Wall reflection coefficient. */
  reflect: number;
}

export const ROOM_PRESETS: Record<string, RoomPreset> = {
  booth: { dims: [2.1, 1.8, 2.3], t60: 0.16, hfRatio: 0.45, lfRatio: 1.1, reflect: 0.55 },
  studio: { dims: [4.8, 3.9, 2.8], t60: 0.3, hfRatio: 0.5, lfRatio: 1.15, reflect: 0.68 },
  room: { dims: [6.5, 5.2, 3.0], t60: 0.55, hfRatio: 0.55, lfRatio: 1.2, reflect: 0.74 },
  hall: { dims: [24, 17, 11], t60: 1.9, hfRatio: 0.5, lfRatio: 1.25, reflect: 0.82 },
};

const irCache = new Map<string, { left: Float32Array; right: Float32Array }>();

/** Stereo impulse response (unit energy) for a preset. Cached per preset/sr/seed. */
export function getRoomIR(preset: string, sr: number, seed = 1): { left: Float32Array; right: Float32Array } {
  const key = `${preset}|${sr}|${seed}`;
  const hit = irCache.get(key);
  if (hit) return hit;
  const p = ROOM_PRESETS[preset] ?? ROOM_PRESETS.studio;
  const rng = createRng(seed * 7919 + preset.length * 131);
  const len = Math.round(Math.min(2.6, p.t60 * 1.15 + 0.02) * sr);
  const left = new Float32Array(len);
  const right = new Float32Array(len);
  const [Lx, Ly, Lz] = p.dims;
  const src = [Lx * 0.42, Ly * 0.55, 1.1];
  const lis = [Lx * 0.58, Ly * 0.38, 1.25];
  const ears = [-0.09, 0.09];

  // Early reflections: image sources up to order 3 (direct sound excluded - that's the dry signal)
  const imgCoord = (n: number, L: number, s: number) => 2 * Math.ceil(n / 2) * L + (n % 2 === 0 ? s : -s);
  let directDist = 0;
  {
    const dx = src[0] - lis[0];
    const dy = src[1] - lis[1];
    const dz = src[2] - lis[2];
    directDist = Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  for (let i = -3; i <= 3; i++) {
    for (let j = -3; j <= 3; j++) {
      for (let k = -2; k <= 2; k++) {
        const order = Math.abs(i) + Math.abs(j) + Math.abs(k);
        if (order === 0 || order > 3) continue;
        const ix = imgCoord(i, Lx, src[0]);
        const iy = imgCoord(j, Ly, src[1]);
        const iz = imgCoord(k, Lz, src[2]);
        for (let e = 0; e < 2; e++) {
          const dx = ix - (lis[0] + ears[e]);
          const dy = iy - lis[1];
          const dz = iz - lis[2];
          const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          const delay = (d - directDist) / SPEED_OF_SOUND;
          const idx = Math.round(delay * sr) + 1;
          if (idx < 0 || idx >= len - 4) continue;
          const amp = (Math.pow(p.reflect, order) * directDist) / d;
          // side that faces the reflection hears it slightly louder (head shadow)
          const side = (dx < 0 ? -1 : 1) * (e === 0 ? -1 : 1);
          const g = amp * (side > 0 ? 1.0 : 0.72);
          const buf = e === 0 ? left : right;
          // higher orders are smeared (wall scattering + air absorption)
          const smear = 1 + order;
          for (let s = 0; s < smear; s++) buf[idx + s] += (g / smear) * (s === 0 ? 1.2 : 1);
        }
      }
    }
  }

  // Diffuse tail with frequency-dependent decay
  const mix = Math.min(0.08, (2 * Math.max(Lx, Ly)) / SPEED_OF_SOUND);
  const bands = [
    { t60: p.t60 * p.lfRatio, lo: 0, hi: 300 },
    { t60: p.t60, lo: 300, hi: 4000 },
    { t60: p.t60 * p.hfRatio, lo: 4000, hi: 0 },
  ];
  for (const [ch, buf] of [left, right].entries()) {
    const lp = createSvf(sr);
    const hp = createSvf(sr);
    const bpLo = createSvf(sr);
    const bpHi = createSvf(sr);
    let energyER = 0;
    for (let i = 0; i < len; i++) energyER += buf[i] * buf[i];
    const tail = new Float32Array(len);
    let energyTail = 0;
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const w = rng.gauss() * (ch === 0 ? 1 : 1);
      const low = lp(w, bands[0].hi, 0.6, 'low');
      const high = hp(w, bands[2].lo, 0.6, 'high');
      const mid = bpHi(bpLo(w, bands[1].lo, 0.6, 'high'), bands[1].hi, 0.6, 'low');
      const env = (x: number) => Math.exp((-6.907755 * t) / x);
      const build = clamp((t - mix * 0.3) / (mix * 1.2), 0, 1);
      const s = (low * env(bands[0].t60) + mid * env(bands[1].t60) + high * env(bands[2].t60) * 0.8) * build * build;
      tail[i] = s;
      energyTail += s * s;
    }
    // tail-to-early energy ratio grows with reverberation time
    const ratio = clamp(p.t60 * 2.2, 0.4, 4);
    const g = Math.sqrt((Math.max(energyER, 1e-6) * ratio) / Math.max(energyTail, 1e-12));
    for (let i = 0; i < len; i++) buf[i] += tail[i] * g;
  }

  // unit total energy, then fade the very end
  let e = 0;
  for (let i = 0; i < len; i++) e += left[i] * left[i] + right[i] * right[i];
  const norm = 1 / Math.sqrt(Math.max(e * 0.5, 1e-12));
  const fade = Math.round(0.02 * sr);
  for (let i = 0; i < len; i++) {
    const w = i > len - fade ? (len - i) / fade : 1;
    left[i] *= norm * w;
    right[i] *= norm * w;
  }
  const ir = { left, right };
  irCache.set(key, ir);
  return ir;
}

// ---- FFT convolution -------------------------------------------------------

function fft(re: Float64Array, im: Float64Array, inverse: boolean): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i];
      re[i] = re[j];
      re[j] = t;
      t = im[i];
      im[i] = im[j];
      im[j] = t;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const ang = ((inverse ? 2 : -2) * Math.PI) / size;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    const half = size >> 1;
    for (let s = 0; s < n; s += size) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < half; k++) {
        const a = s + k;
        const b = a + half;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr;
        im[b] = im[a] - xi;
        re[a] += xr;
        im[a] += xi;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
  if (inverse) {
    for (let i = 0; i < n; i++) {
      re[i] /= n;
      im[i] /= n;
    }
  }
}

/** Convolve two real signals A*B via one complex FFT pair; output length a+b-1. */
export function convolve(a: Float32Array, b: Float32Array): Float32Array {
  const outLen = a.length + b.length - 1;
  let n = 1;
  while (n < outLen) n <<= 1;
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  // pack a into real, b into imag: X = A + iB
  for (let i = 0; i < a.length; i++) re[i] = a[i];
  for (let i = 0; i < b.length; i++) im[i] = b[i];
  fft(re, im, false);
  // A(k) = (X(k) + conj X(n-k))/2, B(k) = (X(k) - conj X(n-k)) / (2i); product A*B
  const pr = new Float64Array(n);
  const pi = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const nk = (n - k) & (n - 1);
    const ar = 0.5 * (re[k] + re[nk]);
    const ai = 0.5 * (im[k] - im[nk]);
    const br = 0.5 * (im[k] + im[nk]);
    const bi = -0.5 * (re[k] - re[nk]);
    pr[k] = ar * br - ai * bi;
    pi[k] = ar * bi + ai * br;
  }
  fft(pr, pi, true);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) out[i] = pr[i];
  return out;
}

export interface RoomOptions {
  preset?: string;
  /** Wet level relative to dry (0..1). */
  wet?: number;
  seed?: number;
  /** Extend the buffer so the tail is not cut (default true). */
  keepTail?: boolean;
}

/** Place the dry sound in a room: dry + convolved early reflections & tail. */
export function applyRoom(buf: StereoBuffer, o: RoomOptions = {}): StereoBuffer {
  const wet = clamp(o.wet ?? 0.15, 0, 1);
  if (wet <= 0.0001) return buf;
  const ir = getRoomIR(o.preset ?? 'studio', buf.sr, o.seed ?? 1);
  // light cross-feed so a hard-panned source still excites both sides of the room
  const inL = new Float32Array(buf.left.length);
  const inR = new Float32Array(buf.left.length);
  for (let i = 0; i < inL.length; i++) {
    inL[i] = buf.left[i] * 0.8 + buf.right[i] * 0.2;
    inR[i] = buf.right[i] * 0.8 + buf.left[i] * 0.2;
  }
  const wl = convolve(inL, ir.left);
  const wr = convolve(inR, ir.right);
  const n = o.keepTail === false ? buf.left.length : wl.length;
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  const dryGain = 1 - wet * 0.35;
  for (let i = 0; i < n; i++) {
    const dl = i < buf.left.length ? buf.left[i] : 0;
    const dr = i < buf.right.length ? buf.right[i] : 0;
    left[i] = dl * dryGain + wl[i] * wet;
    right[i] = dr * dryGain + wr[i] * wet;
  }
  return { left, right, sr: buf.sr };
}

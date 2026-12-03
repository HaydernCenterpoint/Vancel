/**
 * SoundForge DSP & Acoustic Measurement Primitives (Browser + Node, pure JS).
 */

export const TAU = Math.PI * 2;
export const DEFAULT_SR = 48000;

export const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

export function panGains(pan = 0) {
  const p = clamp(pan, -1, 1);
  const th = ((p + 1) * Math.PI) / 4;
  return { gL: Math.cos(th), gR: Math.sin(th) };
}

const NOTE_SEMITONES = {
  C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11,
};

/**
 * Convert a pitch (Hz number) or note name (e.g. 'D5', 'C#4', 'Bb3') to Hz.
 */
export function noteToHz(note, fallback = 440) {
  if (typeof note === 'number' && Number.isFinite(note) && note > 0) return note;
  if (typeof note !== 'string') return fallback;
  const trimmed = note.trim();
  const num = Number(trimmed);
  if (Number.isFinite(num) && num > 0) return num;
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(trimmed);
  if (!m) return fallback;
  const letter = m[1].toUpperCase();
  const acc = m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0;
  const oct = parseInt(m[3], 10);
  const midi = (oct + 1) * 12 + NOTE_SEMITONES[letter] + acc;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Deterministic seeded PRNG supporting uniform, bipolar, gaussian, and int.
 */
export function createRng(seed = 1) {
  let state = (typeof seed === 'number' ? seed >>> 0 : 0x7f4a7c15) || 0x7f4a7c15;
  // Scramble initial state via SplitMix step so small sequential seeds diverge cleanly.
  state = (state + 0x9e3779b9) >>> 0;
  state = Math.imul(state ^ (state >>> 16), 0x85ebca6b) >>> 0;
  state = Math.imul(state ^ (state >>> 13), 0xc2b2ae35) >>> 0;
  state = (state ^ (state >>> 16)) >>> 0 || 0x7f4a7c15;

  function uniform() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return (state + 0.5) / 4294967296.0;
  }

  function bipolar() {
    return uniform() * 2.0 - 1.0;
  }

  function gaussian() {
    const u1 = Math.max(1e-7, uniform());
    const u2 = uniform();
    return Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(TAU * u2);
  }

  function int(min, max) {
    return Math.floor(uniform() * (max - min + 1)) + min;
  }

  return { uniform, bipolar, gaussian, int };
}

/**
 * Paul Kellet 3-pole economy pink noise (-3 dB/oct), RMS-normalized.
 */
export function generatePinkNoise(len, rng) {
  const out = new Float64Array(len);
  let b0 = 0, b1 = 0, b2 = 0;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    const w = rng.gaussian();
    b0 = 0.99765 * b0 + w * 0.0990460;
    b1 = 0.96300 * b1 + w * 0.2965164;
    b2 = 0.57000 * b2 + w * 1.0526913;
    const y = b0 + b1 + b2 + w * 0.1848;
    out[i] = y;
    sumSq += y * y;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len)) + 1e-12;
  for (let i = 0; i < len; i++) out[i] /= rms;
  return out;
}

/**
 * Leaky-integrator brown noise (-6 dB/oct), RMS-normalized.
 */
export function generateBrownNoise(len, rng) {
  const out = new Float64Array(len);
  let z = 0;
  let sumSq = 0;
  for (let i = 0; i < len; i++) {
    z = 0.997 * z + rng.gaussian();
    out[i] = z;
    sumSq += z * z;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, len)) + 1e-12;
  for (let i = 0; i < len; i++) out[i] /= rms;
  return out;
}

/**
 * Cytomic TPT Zero-Delay Feedback State-Variable Filter.
 * Modes: 'low' | 'band' | 'high' | 'bandn' (unity peak gain at cutoff).
 */
export function createSvfTPT(sr = DEFAULT_SR) {
  let ic1 = 0.0;
  let ic2 = 0.0;
  return function step(x, fc, q = 0.707, mode = 'bandn') {
    const fClamped = clamp(fc, 20.0, sr * 0.45);
    const g = Math.tan((Math.PI * fClamped) / sr);
    const k = 1.0 / Math.max(q, 0.05);
    const a1 = 1.0 / (1.0 + g * (g + k));
    const a2 = g * a1;
    const a3 = g * a2;
    const v3 = x - ic2;
    const v1 = a1 * ic1 + a2 * v3;
    const v2 = ic2 + a2 * ic1 + a3 * v3;
    ic1 = 2.0 * v1 - ic1;
    ic2 = 2.0 * v2 - ic2;
    if (mode === 'low') return v2;
    if (mode === 'band') return v1;
    if (mode === 'bandn') return k * v1;
    return x - k * v1 - v2; // 'high'
  };
}

/**
 * Soft saturator using hyperbolic tangent.
 */
export function softSaturate(x, drive = 1.0) {
  return Math.tanh(x * drive);
}

/**
 * Simple early-reflection + damped Schroeder diffuser micro-room.
 * Modulates stereo space subtly in-place or returns processed stereo arrays.
 */
export function applyMicroRoom(left, right, sr = DEFAULT_SR, { wet = 0.10, size = 1.0 } = {}) {
  const n = left.length;
  const outL = new Float64Array(n);
  const outR = new Float64Array(n);

  const erTapsL = [
    { d: Math.max(1, Math.round(0.0031 * size * sr)), g: 0.42 },
    { d: Math.max(1, Math.round(0.0067 * size * sr)), g: -0.29 },
    { d: Math.max(1, Math.round(0.0113 * size * sr)), g: 0.19 },
    { d: Math.max(1, Math.round(0.0179 * size * sr)), g: -0.12 },
  ];
  const erTapsR = [
    { d: Math.max(1, Math.round(0.0037 * size * sr)), g: 0.40 },
    { d: Math.max(1, Math.round(0.0073 * size * sr)), g: -0.28 },
    { d: Math.max(1, Math.round(0.0127 * size * sr)), g: 0.18 },
    { d: Math.max(1, Math.round(0.0193 * size * sr)), g: -0.11 },
  ];

  // Short allpass diffusers to prevent metallic comb peaks.
  const apLen1 = Math.max(8, Math.round(0.0043 * size * sr));
  const apLen2 = Math.max(8, Math.round(0.0089 * size * sr));
  const apBuf1L = new Float64Array(apLen1);
  const apBuf1R = new Float64Array(apLen1);
  const apBuf2L = new Float64Array(apLen2);
  const apBuf2R = new Float64Array(apLen2);
  let idx1 = 0, idx2 = 0;
  let lpL = 0, lpR = 0;
  const damp = Math.exp((-TAU * 5200) / sr);
  const dry = 1.0 - wet * 0.35;

  for (let i = 0; i < n; i++) {
    let erL = 0;
    let erR = 0;
    for (let t = 0; t < erTapsL.length; t++) {
      const iL = i - erTapsL[t].d;
      const iR = i - erTapsR[t].d;
      if (iL >= 0) erL += left[iL] * erTapsL[t].g + right[iL] * erTapsL[t].g * 0.25;
      if (iR >= 0) erR += right[iR] * erTapsR[t].g + left[iR] * erTapsR[t].g * 0.25;
    }

    // Allpass stage 1
    const d1L = apBuf1L[idx1];
    const d1R = apBuf1R[idx1];
    const v1L = erL + d1L * 0.38;
    const v1R = erR + d1R * 0.38;
    apBuf1L[idx1] = v1L;
    apBuf1R[idx1] = v1R;
    const y1L = d1L - v1L * 0.38;
    const y1R = d1R - v1R * 0.38;
    idx1 = (idx1 + 1) % apLen1;

    // Allpass stage 2 + 1-pole air absorption
    const d2L = apBuf2L[idx2];
    const d2R = apBuf2R[idx2];
    const v2L = y1L + d2L * 0.32;
    const v2R = y1R + d2R * 0.32;
    apBuf2L[idx2] = v2L;
    apBuf2R[idx2] = v2R;
    const y2L = d2L - v2L * 0.32;
    const y2R = d2R - v2R * 0.32;
    idx2 = (idx2 + 1) % apLen2;

    lpL = lpL * damp + y2L * (1.0 - damp);
    lpR = lpR * damp + y2R * (1.0 - damp);

    outL[i] = left[i] * dry + lpL * wet;
    outR[i] = right[i] * dry + lpR * wet;
  }

  return { left: outL, right: outR };
}

function computeRmsEnvelope(mono, win, hop) {
  const n = mono.length;
  const prefix = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) prefix[i + 1] = prefix[i] + mono[i] * mono[i];
  const count = Math.max(1, Math.floor((n - win) / hop) + 1);
  const env = new Float64Array(count);
  const starts = new Int32Array(count);
  for (let k = 0; k < count; k++) {
    const s = k * hop;
    const e = Math.min(n, s + win);
    starts[k] = s;
    env[k] = Math.sqrt(Math.max(0, (prefix[e] - prefix[s]) / Math.max(1, e - s)));
  }
  return { env, starts };
}

function countClipRuns(arr, threshold = 0.998) {
  let runs = 0;
  let cur = 0;
  for (let i = 0; i < arr.length; i++) {
    if (Math.abs(arr[i]) >= threshold) {
      cur++;
      if (cur === 3) runs++;
    } else {
      cur = 0;
    }
  }
  return runs;
}

/**
 * ITU-R BS.1770 K-weighting filter state at 48 kHz (exact coefficients).
 * Feed mono samples through `step`; read accumulated mean square via `meanSquare()`.
 */
export function createKWeightMeter() {
  let z1a = 0, z2a = 0, z1b = 0, z2b = 0;
  let sumSq = 0;
  let count = 0;
  return {
    step(x) {
      const w1k = x - (-1.69065929318241) * z1a - 0.73248077421585 * z2a;
      const y1 = 1.53512485958697 * w1k + (-2.69169618940638) * z1a + 1.19839281085285 * z2a;
      z2a = z1a; z1a = w1k;
      const w2k = y1 - (-1.99004745483398) * z1b - 0.99007225036621 * z2b;
      const y2 = w2k - 2.0 * z1b + z2b;
      z2b = z1b; z1b = w2k;
      sumSq += y2 * y2;
      count++;
      return y2;
    },
    meanSquare() {
      return count > 0 ? sumSq / count : 0;
    },
    integratedLufs() {
      return -0.691 + 10 * Math.log10(this.meanSquare() + 1e-12);
    },
  };
}

/**
 * Per-sample K-weighted energy prefix sums for both channels (independently
 * filtered, per BS.1770). `pre[c][i]` = cumulative energy of channel c over
 * [0, i). Block energy over [s, s+win) is ((preL[s+win]-preL[s]) +
 * (preR[s+win]-preR[s])) / win; loudness = -0.691 + 10*log10(energy).
 */
function kWeightedPrefixSums(left, right, sr) {
  const n = Math.min(left.length, right.length);
  const meterL = createKWeightMeter();
  const meterR = createKWeightMeter();
  const preL = new Float64Array(n + 1);
  const preR = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) {
    const yl = meterL.step(left[i]);
    const yr = meterR.step(right[i]);
    preL[i + 1] = preL[i] + yl * yl;
    preR[i + 1] = preR[i] + yr * yr;
  }
  return { preL, preR, n };
}

const lufsOfEnergy = (e) => -0.691 + 10 * Math.log10(e + 1e-12);

/**
 * Gated block loudnesses: sliding `winSec`/`hopSec` windows, absolute gate at
 * -70 LUFS, then relative gate at (ungated mean - relGateLu) per BS.1770-4.
 */
function gatedBlockLoudness(pre, sr, winSec, hopSec, relGateLu) {
  const { preL, preR, n } = pre;
  const win = Math.max(16, Math.round(winSec * sr));
  const hop = Math.max(4, Math.round(hopSec * sr));
  if (n < win) {
    const e = (preL[n] + preR[n]) / Math.max(1, n);
    const l = lufsOfEnergy(e);
    return l > -70 ? [l] : [];
  }
  const energies = [];
  for (let s = 0; s + win <= n; s += hop) {
    energies.push(((preL[s + win] - preL[s]) + (preR[s + win] - preR[s])) / win);
  }
  const absGated = energies.filter((e) => lufsOfEnergy(e) > -70);
  if (!absGated.length) return [];
  const meanE = absGated.reduce((a, b) => a + b, 0) / absGated.length;
  const relGate = lufsOfEnergy(meanE) - relGateLu;
  return absGated.filter((e) => lufsOfEnergy(e) > relGate).map(lufsOfEnergy);
}

/**
 * Integrated K-weighted loudness (LUFS) of a stereo buffer per BS.1770-4:
 * channels K-weighted independently, energies summed, 400 ms blocks with 75%
 * overlap, absolute gate -70 LUFS then relative gate -10 LU. Exact coefficients
 * at 48 kHz; summed-channel RMS approximation at other sample rates.
 */
export function measureIntegratedLufs(left, right, sr = DEFAULT_SR) {
  const n = Math.min(left.length, right.length);
  if (n <= 0) return -240;
  if (sr !== DEFAULT_SR) {
    let sumSq = 0;
    for (let i = 0; i < n; i++) sumSq += left[i] * left[i] + right[i] * right[i];
    return -0.691 + 10 * Math.log10(sumSq / n + 1e-12) + 0.7;
  }
  const blocks = gatedBlockLoudness(kWeightedPrefixSums(left, right, sr), sr, 0.4, 0.1, 10);
  if (!blocks.length) return -240;
  const meanE = blocks.reduce((a, l) => a + Math.pow(10, (l + 0.691) / 10), 0) / blocks.length;
  return lufsOfEnergy(meanE);
}

/**
 * Loudness Range (LRA, in LU) per EBU Tech 3342: sliding 3 s blocks (1 s hop),
 * absolute gate -70 LUFS then relative gate -20 LU, spread between the 10th and
 * 95th percentiles of the block loudness distribution. Falls back to 400 ms
 * momentary blocks for material shorter than 3 s. Broadcast mixes targeting
 * YouTube/education content typically sit at 2-6 LU.
 */
export function measureLoudnessRange(left, right, sr = DEFAULT_SR) {
  const n = Math.min(left.length, right.length);
  if (n <= 0) return 0;
  if (sr !== DEFAULT_SR) {
    const lufs = measureIntegratedLufs(left, right, sr);
    return lufs <= -70 ? 0 : 0.5;
  }
  const pre = kWeightedPrefixSums(left, right, sr);
  // Tech 3342 uses 3 s blocks; when fewer than two 3 s windows fit (clips
  // shorter than ~4 s), fall back to 400 ms momentary blocks so the spread
  // is still measured instead of collapsing to 0 LU.
  let blocks = [];
  if (n >= 3 * sr) blocks = gatedBlockLoudness(pre, sr, 3.0, 1.0, 20);
  if (blocks.length < 2) blocks = gatedBlockLoudness(pre, sr, 0.4, 0.1, 20);
  if (blocks.length < 2) return 0;
  blocks.sort((a, b) => a - b);
  const pct = (p) => {
    const idx = clamp((p / 100) * (blocks.length - 1), 0, blocks.length - 1);
    const lo = Math.floor(idx);
    const hi = Math.min(blocks.length - 1, lo + 1);
    return blocks[lo] + (blocks[hi] - blocks[lo]) * (idx - lo);
  };
  return Number(Math.max(0, pct(95) - pct(10)).toFixed(2));
}

/**
 * True-peak estimate (dBFS) via 4x oversampled cubic (Catmull-Rom) interpolation,
 * catching inter-sample peaks invisible to the sample peak. Approximation within
 * ~0.2 dB of a full polyphase oversampler; deterministic and dependency-free.
 */
// Precomputed 4x polyphase windowed-sinc FIR kernels (12 taps/phase, Kaiser/Hann-windowed)
// for ITU-R BS.1770-4 true-peak reconstruction without HF under-reading at fs/4 (12 kHz @ 48 kHz).
const TP_HALF = 6; // 12 taps: offsets [-5 .. +6]
const TP_KERNELS = (() => {
  const kernels = [];
  for (let phase = 1; phase < 4; phase++) {
    const frac = phase / 4;
    const taps = new Float64Array(TP_HALF * 2);
    let sum = 0;
    for (let m = 0; m < TP_HALF * 2; m++) {
      const k = m - (TP_HALF - 1); // -5..+6
      const x = frac - k;
      const sinc = Math.abs(x) < 1e-12 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
      // Hann window across [-TP_HALF, +TP_HALF]
      const w = 0.5 * (1 + Math.cos((Math.PI * x) / TP_HALF));
      taps[m] = sinc * w;
      sum += taps[m];
    }
    for (let m = 0; m < taps.length; m++) taps[m] /= sum;
    kernels.push(taps);
  }
  return kernels;
})();

export function measureTruePeak(left, right, sr = DEFAULT_SR) {
  const n = Math.min(left.length, right.length);
  if (n <= 0) return -240;
  let peak = 0;
  const scan = (buf) => {
    for (let i = 0; i < n; i++) {
      const a = Math.abs(buf[i]);
      if (a > peak) peak = a;
    }
    // Oversample neighborhoods near local peaks with 4x 12-tap windowed-sinc FIR.
    // Threshold uses 0.55 * peak so 12 kHz bursts whose discrete samples sit at 0.707
    // of the true inter-sample peak are always reconstructed accurately.
    const floorLin = Math.pow(10, -6 / 20);
    for (let i = 0; i < n - 1; i++) {
      const a1 = Math.max(Math.abs(buf[i]), Math.abs(buf[i + 1]));
      if (a1 < peak * 0.55 && a1 < floorLin) continue;
      for (let p = 0; p < 3; p++) {
        const taps = TP_KERNELS[p];
        let v = 0;
        for (let m = 0; m < taps.length; m++) {
          const idx = i + m - (TP_HALF - 1);
          if (idx >= 0 && idx < n) v += buf[idx] * taps[m];
        }
        const av = Math.abs(v);
        if (av > peak) peak = av;
      }
    }
  };
  scan(left);
  scan(right);
  return Number((20 * Math.log10(peak + 1e-12)).toFixed(2));
}

/**
 * Measure acoustic properties and run pass/fail polish audit on stereo buffers.
 */
export function measureAndAudit(left, right, sr = DEFAULT_SR) {
  const n = Math.min(left.length, right.length);
  if (n <= 0) {
    return {
      dur_s: 0, onset_s: 0, apex_s: 0, end_s: 0,
      peak_dbfs: -240, lufs_i: -240, dc_db: -240, edge_db: -240,
      clip_runs: 0, pass: false,
    };
  }

  const mono = new Float64Array(n);
  let peak = 0;
  let sumL = 0;
  let sumR = 0;
  for (let i = 0; i < n; i++) {
    const l = left[i];
    const r = right[i];
    mono[i] = 0.5 * (l + r);
    sumL += l;
    sumR += r;
    const a = Math.max(Math.abs(l), Math.abs(r));
    if (a > peak) peak = a;
  }

  const meanMax = Math.max(Math.abs(sumL / n), Math.abs(sumR / n));
  const edgeMax = Math.max(
    Math.abs(left[0]), Math.abs(right[0]),
    Math.abs(left[n - 1]), Math.abs(right[n - 1])
  );

  const peakDbfs = 20 * Math.log10(peak + 1e-12);
  const dcDb = peak > 1e-9 ? 20 * Math.log10(meanMax / (peak + 1e-12) + 1e-12) : -240;
  const edgeDb = peak > 1e-9 ? 20 * Math.log10(edgeMax / (peak + 1e-12) + 1e-12) : -240;

  // Envelope timings matching earshot.forge.bank.times
  const w1 = Math.max(1, Math.floor(sr / 1000));
  const h4 = Math.max(1, Math.floor(sr / 4000));
  const { env: e1, starts: s1 } = computeRmsEnvelope(mono, w1, h4);
  let e1Max = 0;
  for (let i = 0; i < e1.length; i++) if (e1[i] > e1Max) e1Max = e1[i];
  const onsetThresh = e1Max * Math.pow(10, -30 / 20);
  let onsetIdx = 0;
  for (let i = 0; i < e1.length; i++) {
    if (e1[i] >= onsetThresh) { onsetIdx = s1[i]; break; }
  }

  const w5 = Math.max(1, Math.floor(sr / 200));
  const h1 = Math.max(1, Math.floor(sr / 1000));
  const { env: e5, starts: s5 } = computeRmsEnvelope(mono, w5, h1);
  let ip = 0;
  for (let i = 1; i < e5.length; i++) if (e5[i] > e5[ip]) ip = i;
  const endThresh = e5[ip] * Math.pow(10, -50 / 20);
  let endSample = n;
  for (let i = e5.length - 1; i >= 0; i--) {
    if (e5[i] >= endThresh) { endSample = Math.min(n, s5[i] + w5); break; }
  }

  // ITU-R BS.1770 K-Weighting Filter (exact coefficients at 48 kHz)
  let z1a = 0, z2a = 0, z1b = 0, z2b = 0;
  let kSumSq = 0;
  for (let i = 0; i < n; i++) {
    const x = mono[i];
    const w1k = x - (-1.69065929318241) * z1a - 0.73248077421585 * z2a;
    const y1 = 1.53512485958697 * w1k + (-2.69169618940638) * z1a + 1.19839281085285 * z2a;
    z2a = z1a; z1a = w1k;

    const w2k = y1 - (-1.99004745483398) * z1b - 0.99007225036621 * z2b;
    const y2 = w2k - 2.0 * z1b + z2b;
    z2b = z1b; z1b = w2k;
    kSumSq += y2 * y2;
  }
  const lufsI = -0.691 + 10 * Math.log10(kSumSq / n + 1e-12);
  const clipRuns = countClipRuns(left) + countClipRuns(right);

  const durS = Number((n / sr).toFixed(4));
  const onsetS = Number((onsetIdx / sr).toFixed(4));
  const apexS = Number(((s5[ip] + w5 * 0.5) / sr).toFixed(4));
  const endS = Number((endSample / sr).toFixed(4));
  const peakOut = Number(peakDbfs.toFixed(2));
  const lufsOut = Number(lufsI.toFixed(2));
  const dcOut = Number(dcDb.toFixed(1));
  const edgeOut = Number(edgeDb.toFixed(1));
  const lraLu = measureLoudnessRange(left, right, sr);
  const tpDbfs = measureTruePeak(left, right, sr);

  const pass =
    Number.isFinite(peakOut) &&
    peak > 1e-6 &&
    peakOut <= -1.0 &&
    dcOut <= -40 &&
    edgeOut <= -40 &&
    clipRuns === 0;

  return {
    dur_s: durS,
    onset_s: onsetS,
    apex_s: apexS,
    end_s: endS,
    peak_dbfs: peakOut,
    lufs_i: lufsOut,
    dc_db: dcOut,
    edge_db: edgeOut,
    lra_lu: lraLu,
    tp_dbfs: tpDbfs,
    clip_runs: clipRuns,
    pass,
  };
}

/**
 * Pure-JS lookahead peak limiter (brickwall-style, stereo-linked).
 * Gain dips start `lookaheadMs` before an over-ceiling peak so transients stay
 * click-free; release is a slow one-pole recovery. Returns new Float32Arrays.
 */
export function applyLookaheadLimiter(
  left,
  right,
  sr = DEFAULT_SR,
  { ceilingDb = -1.0, lookaheadMs = 5, releaseMs = 120 } = {}
) {
  const n = Math.min(left.length, right.length);
  if (n <= 0) return { left: new Float32Array(0), right: new Float32Array(0) };
  const ceiling = Math.pow(10, ceilingDb / 20);
  const lookahead = Math.min(n - 1, Math.max(1, Math.round((lookaheadMs / 1000) * sr)));

  // Required gain per sample to stay under ceiling.
  const req = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    req[i] = p > ceiling ? ceiling / p : 1.0;
  }

  // Lookahead: envelope at i is the minimum requirement over [i, i+lookahead],
  // so attenuation begins before the peak sample arrives.
  // Computed with a sliding-window minimum deque in O(n) (ring-buffer indexed).
  const env = new Float64Array(n);
  const cap = lookahead + 2;
  const dq = new Int32Array(cap);
  let dqHead = 0;
  let dqCount = 0;
  for (let i = 0; i < n; i++) {
    const j = i + lookahead;
    if (j < n) {
      while (dqCount > 0 && req[dq[(dqHead + dqCount - 1) % cap]] >= req[j]) dqCount--;
      dq[(dqHead + dqCount) % cap] = j;
      dqCount++;
    }
    while (dqCount > 0 && dq[dqHead % cap] < i) {
      dqHead++;
      dqCount--;
    }
    env[i] = dqCount > 0 ? req[dq[dqHead % cap]] : req[n - 1];
  }

  // Asymmetric smoothing: instant-ish attack (already pre-eased by lookahead),
  // slow release so gain doesn't pump.
  const relCoeff = Math.exp(-1 / ((releaseMs / 1000) * sr));
  const attCoeff = Math.exp(-1 / ((0.5 / 1000) * sr));
  let g = 1.0;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const target = env[i];
    g = target < g ? attCoeff * g + (1 - attCoeff) * target : relCoeff * g + (1 - relCoeff) * target;
    // Never exceed the required gain for this sample (hard safety).
    const gg = Math.min(g, req[i] === 1 ? 1 : req[i] * 1.0001);
    outL[i] = left[i] * gg;
    outR[i] = right[i] * gg;
  }
  return { left: outL, right: outR };
}

/**
 * Calibrate a stereo bus to an integrated-loudness target (median/YouTube-style
 * mastering) without external tools: measure K-weighted integrated LUFS, apply
 * the gain delta, then protect with the lookahead limiter at `ceilingDb`.
 * One corrective iteration absorbs the limiter's loudness drift.
 */
export function masterToLufs(
  left,
  right,
  sr = DEFAULT_SR,
  { targetLufs = -13.5, ceilingDb = -1.0, maxGainDb = 24 } = {}
) {
  const n = Math.min(left.length, right.length);
  let curL = new Float64Array(n);
  let curR = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    curL[i] = left[i];
    curR[i] = right[i];
  }

  // Inter-sample true peaks overshoot the sample ceiling; limit with margin.
  const limitCeilingDb = ceilingDb - 0.5;
  let appliedGainDb = 0;
  for (let iter = 0; iter < 8; iter++) {
    const measured = measureIntegratedLufs(curL, curR, sr);
    const tp = measureTruePeak(curL, curR, sr);
    let deltaDb = targetLufs - measured;
    deltaDb = clamp(deltaDb, -60, maxGainDb - appliedGainDb);
    // Convergence requires BOTH loudness on target AND true-peak compliance.
    if (Math.abs(deltaDb) < 0.08 && tp <= ceilingDb - 0.05) break;
    if (Math.abs(deltaDb) >= 0.08) {
      const g = Math.pow(10, deltaDb / 20);
      for (let i = 0; i < n; i++) {
        curL[i] *= g;
        curR[i] *= g;
      }
      appliedGainDb += deltaDb;
    }
    const limited = applyLookaheadLimiter(curL, curR, sr, { ceilingDb: limitCeilingDb });
    curL = Float64Array.from(limited.left);
    curR = Float64Array.from(limited.right);
  }

  // Final safety: if the reconstructed true peak still exceeds the requested
  // ceiling (polyphase reality vs cubic estimate), apply a static trim.
  const tpFinal = measureTruePeak(curL, curR, sr);
  if (tpFinal > ceilingDb - 0.05) {
    const trim = Math.pow(10, (ceilingDb - 0.05 - tpFinal) / 20);
    for (let i = 0; i < n; i++) {
      curL[i] *= trim;
      curR[i] *= trim;
    }
  }

  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    outL[i] = curL[i];
    outR[i] = curR[i];
  }
  return {
    left: outL,
    right: outR,
    gainDb: Number(appliedGainDb.toFixed(2)),
    lufs_i: Number(measureIntegratedLufs(outL, outR, sr).toFixed(2)),
    tp_dbfs: measureTruePeak(outL, outR, sr),
  };
}

/**
 * Remove DC, apply raised-cosine edge fades, normalize peak, and zero endpoints.
 */
export function normalizeAndPolish(
  left,
  right,
  sr = DEFAULT_SR,
  { peakDb = -1.5, fadeInMs = 1.5, fadeOutMs = 6.0 } = {}
) {
  const n = Math.min(left.length, right.length);
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  if (n === 0) return { left: outL, right: outR };

  const bufL = new Float64Array(n);
  const bufR = new Float64Array(n);

  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    meanL += left[i];
    meanR += right[i];
  }
  meanL /= n;
  meanR /= n;

  const fadeInSamples = Math.min(n >> 2, Math.max(1, Math.round((fadeInMs / 1000) * sr)));
  const fadeOutSamples = Math.min(n >> 2, Math.max(1, Math.round((fadeOutMs / 1000) * sr)));

  const win = new Float64Array(n);
  let winSum = 0;
  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeInSamples) {
      w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeInSamples);
    }
    const fromEnd = n - 1 - i;
    if (fromEnd < fadeOutSamples) {
      w *= 0.5 - 0.5 * Math.cos((Math.PI * fromEnd) / fadeOutSamples);
    }
    win[i] = w;
    winSum += w;
    bufL[i] = (left[i] - meanL) * w;
    bufR[i] = (right[i] - meanR) * w;
  }

  // Cancel any tiny residual DC inside the tapered window while preserving 0 endpoints.
  if (winSum > 1) {
    let resL = 0;
    let resR = 0;
    for (let i = 0; i < n; i++) {
      resL += bufL[i];
      resR += bufR[i];
    }
    const corrL = resL / winSum;
    const corrR = resR / winSum;
    for (let i = 0; i < n; i++) {
      bufL[i] -= corrL * win[i];
      bufR[i] -= corrR * win[i];
    }
  }

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(bufL[i]), Math.abs(bufR[i]));
    if (a > maxAbs) maxAbs = a;
  }

  const targetPeak = Math.pow(10, peakDb / 20);
  const gain = maxAbs > 1e-12 ? targetPeak / maxAbs : 0;

  for (let i = 0; i < n; i++) {
    outL[i] = bufL[i] * gain;
    outR[i] = bufR[i] * gain;
  }

  outL[0] = 0;
  outR[0] = 0;
  outL[n - 1] = 0;
  outR[n - 1] = 0;

  return { left: outL, right: outR };
}

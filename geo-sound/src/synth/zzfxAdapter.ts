import { mulberry32 } from '../scales.js';
import { resampleMono } from './modalAdapter.js';

type ZzfxModule = typeof import('zzfx');

let cachedZzfx: ZzfxModule | null = null;
let zzfxAttempted = false;

/**
 * Loads `zzfx` safely in both Browser and headless Node (stubbing AudioContext only if absent
 * so `ZZFX.buildSamples` executes cleanly without throwing on module evaluation).
 */
async function ensureZzfx(): Promise<ZzfxModule | null> {
  if (cachedZzfx) return cachedZzfx;
  if (zzfxAttempted) return null;
  zzfxAttempted = true;
  const hadAC = typeof (globalThis as Record<string, unknown>).AudioContext !== 'undefined';
  if (!hadAC) {
    (globalThis as Record<string, unknown>).AudioContext = class DummyAudioContext {};
  }
  try {
    cachedZzfx = await import('zzfx');
    return cachedZzfx;
  } catch {
    return null;
  } finally {
    if (!hadAC) {
      delete (globalThis as Record<string, unknown>).AudioContext;
    }
  }
}

// Pre-warm lazily in browser/Node when module loads
void ensureZzfx();

/**
 * Pure deterministic ZzFX v1.4.0 sample generator (`ZZFX.buildSamples` algorithm)
 * so synchronous synthesis works deterministically even on the very first frame.
 */
function buildZzfxSamplesSync(
  params: (number | undefined)[],
  seed: number,
  targetSr: number
): Float32Array {
  const [
    volume = 1,
    randomness = 0.05,
    frequencyIn = 220,
    attackIn = 0,
    sustainIn = 0,
    releaseIn = 0.1,
    shape = 0,
    shapeCurve = 1,
    slideIn = 0,
    deltaSlideIn = 0,
    pitchJumpIn = 0,
    pitchJumpTimeIn = 0,
    repeatTimeIn = 0,
    noise = 0,
    modulationIn = 0,
    bitCrush = 0,
    delayIn = 0,
    sustainVolume = 1,
    decayIn = 0,
    tremolo = 0,
    filter = 0,
  ] = params;

  const rng = mulberry32(seed);
  const srcSr = 44100;
  const PI2 = Math.PI * 2;
  const abs = Math.abs;
  const sign = (v: number): number => (v < 0 ? -1 : 1);

  let slide = (slideIn * 500 * PI2) / srcSr / srcSr;
  const startSlide = slide;
  let frequency =
    frequencyIn *
    (1 + randomness * 2 * rng.uniform() - randomness) *
    (PI2 / srcSr);
  let startFrequency = frequency;
  let modOffset = 0;
  let repeat = 0;
  let crush = 0;
  let jump = 1;
  let t = 0;
  let s = 0;

  const quality = 2;
  const w = (PI2 * abs(filter) * 2) / srcSr;
  const cos = Math.cos(w);
  const alpha = Math.sin(w) / 2 / quality;
  const a0 = 1 + alpha;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alpha) / a0;
  const b0 = (1 + sign(filter) * cos) / 2 / a0;
  const b1 = -(sign(filter) + cos) / a0;
  const b2 = b0;
  let x2 = 0, x1 = 0, y2 = 0, y1 = 0;

  const attack = attackIn * srcSr || 9;
  const decay = decayIn * srcSr;
  const sustain = sustainIn * srcSr;
  const release = releaseIn * srcSr;
  const delay = delayIn * srcSr;
  const deltaSlide = (deltaSlideIn * 500 * PI2) / srcSr ** 3;
  const modulation = (modulationIn * PI2) / srcSr;
  const pitchJump = (pitchJumpIn * PI2) / srcSr;
  const pitchJumpTime = pitchJumpTimeIn * srcSr;
  const repeatTime = (repeatTimeIn * srcSr) | 0;

  const length = (attack + decay + sustain + release + delay) | 0;
  const b = new Float32Array(Math.max(1, length));

  for (let i = 0; i < length; b[i++] = s * volume) {
    if (!(++crush % ((bitCrush * 100) | 0))) {
      s = shape
        ? shape > 1
          ? shape > 2
            ? shape > 3
              ? shape > 4
                ? (t / PI2) % 1 < shapeCurve / 2
                  ? 1
                  : -1
                : Math.sin(t ** 3)
              : Math.max(Math.min(Math.tan(t), 1), -1)
            : 1 - ((((2 * t) / PI2) % 2) + 2) % 2
          : 1 - 4 * abs(Math.round(t / PI2) - t / PI2)
        : Math.sin(t);

      const env =
        i < attack
          ? i / attack
          : i < attack + decay
            ? 1 - ((i - attack) / Math.max(1, decay)) * (1 - sustainVolume)
            : i < attack + decay + sustain
              ? sustainVolume
              : i < length - delay
                ? ((length - i - delay) / Math.max(1, release)) * sustainVolume
                : 0;

      s =
        (repeatTime ? 1 - tremolo + tremolo * Math.sin((PI2 * i) / repeatTime) : 1) *
        (shape > 4 ? s : sign(s) * abs(s) ** shapeCurve) *
        env;

      s = delay
        ? s / 2 +
          (delay > i
            ? 0
            : ((i < length - delay ? 1 : (length - i) / delay) *
                b[(i - delay) | 0]) /
              2 /
              Math.max(1e-4, volume))
        : s;

      if (filter) {
        const nextY = b2 * x2 + b1 * x1 + b0 * s - a2 * y2 - a1 * y1;
        x2 = x1;
        x1 = s;
        y2 = y1;
        y1 = nextY;
        s = nextY;
      }
    }

    const f = (frequency += slide += deltaSlide) * Math.cos(modulation * modOffset++);
    t += f + f * noise * (((i * i * PI2) % 2) - 1);

    if (jump && ++jump > pitchJumpTime) {
      frequency += pitchJump;
      startFrequency += pitchJump;
      jump = 0;
    }

    if (repeatTime && !(++repeat % repeatTime)) {
      frequency = startFrequency;
      slide = startSlide;
      jump ||= 1;
    }
  }

  return resampleMono(b, srcSr, targetSr);
}

/**
 * Generates a seeded ZzFX buffer (`ZZFX.buildSamples` when loaded, with identical deterministic fallback).
 */
export function synthZzfx(
  params: (number | undefined)[],
  seed: number,
  sr = 48000
): Float32Array {
  if (cachedZzfx?.ZZFX?.buildSamples) {
    const rng = mulberry32(seed);
    const origRandom = Math.random;
    Math.random = rng.uniform;
    try {
      const raw = cachedZzfx.ZZFX.buildSamples(...params);
      return resampleMono(raw, cachedZzfx.ZZFX.sampleRate || 44100, sr);
    } finally {
      Math.random = origRandom;
    }
  }
  return buildZzfxSamplesSync(params, seed, sr);
}

export function zzfxCartoonBounce(freqHz: number, seed: number, sr = 48000): Float32Array {
  return synthZzfx([0.85, 0.03, freqHz * 0.72, 0.004, 0.02, 0.14, 0, 1.1, 14, 0, 0, 0, 0, 0, 0, 0, 0, 0.7, 0.03, 0, 2400], seed, sr);
}

export function zzfxSnap(freqHz: number, seed: number, sr = 48000): Float32Array {
  return synthZzfx([0.85, 0.02, freqHz * 1.4, 0.001, 0.008, 0.045, 1, 1.4, -16, 0, 260, 0.014, 0, 0.05, 0, 0, 0, 0.8, 0.01, 0, 4800], seed, sr);
}

export function zzfxStretch(freqHz: number, strain: number, seed: number, sr = 48000): Float32Array {
  const slide = 6 + Math.min(24, strain * 10);
  return synthZzfx([0.75, 0.02, freqHz * 0.65, 0.02, 0.08, 0.12, 1, 1.2, slide, 0.4, 0, 0, 0, 0.04, 2.5, 0, 0, 0.7, 0.04, 0.15, 2200], seed, sr);
}

export function zzfxMerge(freqHz: number, seed: number, sr = 48000): Float32Array {
  return synthZzfx([0.8, 0.02, freqHz, 0.01, 0.06, 0.22, 0, 1.0, 5.5, 0, freqHz * 0.5, 0.055, 0, 0, 0, 0, 0.04, 0.85, 0.04, 0, 3600], seed, sr);
}

export function zzfxSparkle(freqHz: number, seed: number, sr = 48000): Float32Array {
  return synthZzfx([0.65, 0.04, freqHz * 1.5, 0.003, 0.02, 0.18, 0, 0.9, 2, 0, 180, 0.03, 0, 0.02, 0, 0, 0.03, 0.7, 0.02, 0, 5200], seed, sr);
}

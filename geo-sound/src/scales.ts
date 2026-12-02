import type { ScaleName } from './types.js';

export const PENTATONIC_SCALES: Record<ScaleName, readonly number[]> = {
  majorPentatonic: [0, 2, 4, 7, 9],
  minorPentatonic: [0, 3, 5, 7, 10],
  suspendedPentatonic: [0, 2, 5, 7, 10],
  hirajoshi: [0, 2, 3, 7, 8],
  lydianPentatonic: [0, 2, 4, 6, 9],
};

const NOTE_SEMITONES: Record<string, number> = {
  C: 0, 'C#': 1, Db: 1,
  D: 2, 'D#': 3, Eb: 3,
  E: 4,
  F: 5, 'F#': 6, Gb: 6,
  G: 7, 'G#': 8, Ab: 8,
  A: 9, 'A#': 10, Bb: 10,
  B: 11,
};

export function clamp(v: number, lo = 0, hi = 1): number {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a: number, b: number, u: number): number {
  return a + (b - a) * u;
}

export interface SeededRng {
  uniform: () => number;
  bipolar: () => number;
  range: (lo: number, hi: number) => number;
  gaussian: () => number;
}

export function mulberry32(seed = 1): SeededRng {
  let state = (seed >>> 0) || 0x6d2b79f5;
  const uniform = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const bipolar = (): number => uniform() * 2 - 1;
  const range = (lo: number, hi: number): number => lo + (hi - lo) * uniform();
  const gaussian = (): number => {
    const u1 = Math.max(1e-7, uniform());
    const u2 = uniform();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(Math.PI * 2 * u2);
  };
  return { uniform, bipolar, range, gaussian };
}

export function noteToMidi(note: string): number {
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(note.trim());
  if (!m) return 62; // D4 fallback
  const pitch = m[1].toUpperCase() + m[2];
  const semi = NOTE_SEMITONES[pitch];
  if (semi === undefined) return 62;
  const octave = Number(m[3]);
  return (octave + 1) * 12 + semi;
}

export function noteToHz(note: string): number {
  return midiToHz(noteToMidi(note));
}

export function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function hzToMidi(hz: number): number {
  return 69 + 12 * Math.log2(Math.max(20, hz) / 440);
}

/**
 * Inverse physical size-to-pitch mapping:
 * smaller geometry -> higher resonant frequency; larger geometry -> deeper pitch.
 */
export function sizeToPitchHz(
  size = 0.5,
  opts: {
    minSize?: number;
    maxSize?: number;
    minHz?: number;
    maxHz?: number;
  } = {}
): number {
  const minSize = opts.minSize ?? 0.08;
  const maxSize = opts.maxSize ?? 3.0;
  const minHz = opts.minHz ?? 110;
  const maxHz = opts.maxHz ?? 1320;
  const s = clamp(size, minSize, maxSize);
  const u =
    (Math.log(s) - Math.log(minSize)) /
    Math.max(1e-6, Math.log(maxSize) - Math.log(minSize));
  return Math.exp(lerp(Math.log(maxHz), Math.log(minHz), u));
}

/**
 * Quantizes an arbitrary frequency in Hz to the nearest pitch degree in a pentatonic scale.
 */
export function quantizeToScale(
  hz: number,
  scale: ScaleName = 'majorPentatonic',
  rootNote = 'D4'
): number {
  const intervals = PENTATONIC_SCALES[scale] ?? PENTATONIC_SCALES.majorPentatonic;
  const rootMidi = noteToMidi(rootNote);
  const rootMod = ((rootMidi % 12) + 12) % 12;
  const targetMidi = hzToMidi(hz);

  let bestMidi = targetMidi;
  let bestDist = Infinity;
  const baseOct = Math.floor(targetMidi / 12) - 1;

  for (let oct = baseOct - 1; oct <= baseOct + 2; oct++) {
    for (const deg of intervals) {
      const candidate = oct * 12 + rootMod + deg;
      const dist = Math.abs(candidate - targetMidi);
      if (dist < bestDist) {
        bestDist = dist;
        bestMidi = candidate;
      }
    }
  }
  return midiToHz(clamp(bestMidi, 28, 108));
}

/**
 * Maps normalized impact force [0, 1] to perceptual linear amplitude gain.
 */
export function forceToGain(force = 0.6, curve = 0.72): number {
  const f = clamp(force, 0, 1);
  if (f <= 0.005) return 0;
  return clamp(0.08 + 0.92 * Math.pow(f, curve), 0, 1);
}

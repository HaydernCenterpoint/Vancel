/**
 * Contemplative Beatless Ambient Pad Synthesizer (`@median-lab` / Physical Modeling)
 * Zero drums, zero white noise, zero external audio files.
 * D minor / F major warm harmonic pad + sparse physical felt/glass modal swells in a hall.
 */

import { DEFAULT_SR, TAU, clamp, measureAndAudit, noteToHz, normalizeAndPolish } from './dsp.js';
import * as P from '../../../geo-sound/dist/physical/index.js';

const KEY_CHORDS = {
  D: [
    ['D2', 'A2', 'E3', 'F3', 'A3'],     // Dm9
    ['Bb1', 'F2', 'A2', 'D3', 'F3'],    // Bbmaj7
    ['F2', 'C3', 'E3', 'A3', 'C4'],     // Fmaj7
    ['C2', 'G2', 'D3', 'G3', 'E4'],     // Csus2/add10
  ],
  C: [
    ['C2', 'G2', 'D3', 'E3', 'G3'],
    ['Ab1', 'Eb2', 'G2', 'C3', 'Eb3'],
    ['Eb2', 'Bb2', 'D3', 'G3', 'Bb3'],
    ['Bb1', 'F2', 'C3', 'G3', 'D4'],
  ],
};

/**
 * Melody note pools per key (median-style sparse bell melodies): mostly pentatonic
 * chord-tone heavy scales spanning two octaves. Phrase generation prefers stepwise
 * motion and resolves phrases on chord roots/fifths.
 */
const KEY_SCALES = {
  D: ['D3', 'F3', 'G3', 'A3', 'C4', 'D4', 'F4', 'G4', 'A4'],
  C: ['C3', 'D3', 'E3', 'G3', 'A3', 'C4', 'D4', 'E4', 'G4'],
};

/**
 * Brighter, slightly shorter variant of the felt bell for melodic use: clearer
 * fundamental, faster speak, still velvet-warm through the same modal glass model.
 */
function makeMelodyBell(sr, hz, rng) {
  const dur = 2.9;
  const len = Math.round(dur * sr);
  const exc = new Float32Array(len);
  const strikeSamples = Math.max(16, Math.round(0.016 * sr));
  for (let i = 0; i < strikeSamples; i++) {
    const u = i / strikeSamples;
    exc[i] = Math.sin(Math.PI * u) * 0.62;
  }
  const modes = P.buildModes('glass', hz, {
    rng,
    sr,
    count: 7,
    damping: 0.62,
    detune: 0.0018,
    tonalFocus: 0.95,
    brightnessDb: -6,
  });
  const sig = P.renderModal(modes, exc, len, sr);
  const lp = P.createSvf(sr);
  let pk = 1e-6;
  const swellIn = Math.round(0.035 * sr);
  const tailOut = Math.round(0.38 * sr);
  for (let i = 0; i < len; i++) {
    let env = 1;
    if (i < swellIn) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / swellIn);
    if (i > len - tailOut) env *= 0.5 - 0.5 * Math.cos((Math.PI * (len - 1 - i)) / tailOut);
    sig[i] = lp(sig[i], 1900, 0.5, 'low') * env;
    const a = Math.abs(sig[i]);
    if (a > pk) pk = a;
  }
  const norm = 0.3 / pk;
  for (let i = 0; i < len; i++) sig[i] *= norm;
  return sig;
}

/**
 * Generative sparse melodic layer (median-signature): short 2-4 note phrases of
 * felt-glass bells with humanized timing, stepwise-biased motion, phrase endings
 * resolving toward the current chord root/fifth, and generous rests between phrases.
 * Notes are placed near center (median's image is essentially mono) and well below
 * narration level.
 */
function placeMelody(dryBuf, sr, dur, chords, chordSec, key, seed, melodyGain) {
  const rng = P.createRng(seed * 131 + 7);
  const scale = (KEY_SCALES[key] || KEY_SCALES.D).map((n) => noteToHz(n));

  let t = 3.4 + rng() * 1.6;
  let deg = Math.floor(rng() * scale.length);
  while (t < dur - 3.2) {
    // Phrase of 2-4 notes
    const phraseLen = 2 + Math.floor(rng() * 3);
    const phraseStart = t;
    for (let k = 0; k < phraseLen; k++) {
      const nt = phraseStart + k * (1.35 + rng() * 0.85) + (rng() - 0.5) * 0.09;
      if (nt > dur - 3.2) break;

      // Stepwise-biased random walk with occasional thirds; pull toward the
      // chord root region on the final phrase note for resolution.
      const stepPool = [-2, -1, -1, 1, 1, 2, -3, 3];
      deg += stepPool[Math.floor(rng() * stepPool.length)];
      if (k === phraseLen - 1) {
        const chordIdx = Math.floor(nt / chordSec) % chords.length;
        const rootHz = noteToHz(chords[chordIdx][0]) * 4; // root, two octaves up into melody range
        let best = 0;
        let bestDist = 1e9;
        for (let d = 0; d < scale.length; d++) {
          const ratio = Math.abs(Math.log2(scale[d] / rootHz) % 1);
          const dist = Math.min(ratio, 1 - ratio) + Math.abs(d - deg) * 0.08;
          if (dist < bestDist) {
            bestDist = dist;
            best = d;
          }
        }
        deg = best;
      }
      deg = clamp(deg, 0, scale.length - 1);

      const hz = scale[deg] * (rng() < 0.12 ? 2 : 1);
      const bell = makeMelodyBell(sr, hz, P.createRng(seed + Math.round(nt * 97) + deg * 13));
      P.placeMono(dryBuf, bell, {
        at: nt,
        gain: melodyGain * (0.8 + rng() * 0.3),
        pan: clamp((rng() - 0.5) * 0.4, -0.25, 0.25),
      });
    }
    // Rest between phrases: median beds breathe for many seconds.
    t = phraseStart + phraseLen * 1.6 + 5.4 + rng() * 4.6;
  }
}

function makeSlowFeltBell(sr, hz, rng) {
  const dur = 3.8;
  const len = Math.round(dur * sr);
  const exc = new Float32Array(len);
  // Soft felt strike impulse spread smoothly over ~22 ms so highs stay velvet-warm
  const strikeSamples = Math.max(16, Math.round(0.022 * sr));
  for (let i = 0; i < strikeSamples; i++) {
    const u = i / strikeSamples;
    exc[i] = Math.sin(Math.PI * u) * 0.55;
  }
  const modes = P.buildModes('glass', hz, {
    rng,
    sr,
    count: 6,
    damping: 0.45,
    detune: 0.002,
    tonalFocus: 0.92,
    brightnessDb: -9,
  });
  const sig = P.renderModal(modes, exc, len, sr);
  const lp = P.createSvf(sr);
  let pk = 1e-6;
  const swellIn = Math.round(0.055 * sr);
  const tailOut = Math.round(0.45 * sr);
  for (let i = 0; i < len; i++) {
    let env = 1;
    if (i < swellIn) env *= 0.5 - 0.5 * Math.cos((Math.PI * i) / swellIn);
    if (i > len - tailOut) env *= 0.5 - 0.5 * Math.cos((Math.PI * (len - 1 - i)) / tailOut);
    sig[i] = lp(sig[i], 1450, 0.55, 'low') * env;
    const a = Math.abs(sig[i]);
    if (a > pk) pk = a;
  }
  const norm = 0.28 / pk;
  for (let i = 0; i < len; i++) sig[i] *= norm;
  return sig;
}

/**
 * Render a serene, beatless stereo ambient pad (`-6.0 dBFS` peak, low-passed `< 2.4 kHz`
 * so `2.5-5 kHz` vocal presence remains completely unobstructed).
 */
export function renderAmbientPad({
  duration = 60,
  sr = DEFAULT_SR,
  key = 'D',
  seed = 314159,
  chordSec = 11.0,
  /** Sparse generative bell melody over the drone (median-signature bed). */
  melody = true,
  melodyGain = 0.34,
} = {}) {
  const dur = Math.max(1.0, Number(duration) || 60);
  const n = Math.max(64, Math.round(dur * sr));
  const rng = P.createRng(seed * 97 + 13);
  const chords = KEY_CHORDS[key] || KEY_CHORDS.D;

  const dryL = new Float32Array(n);
  const dryR = new Float32Array(n);

  const voiceCount = chords[0].length;
  const voiceSpecs = Array.from({ length: voiceCount }, (_, vi) => ({
    phase: rng() * TAU,
    detuneHz: (vi % 2 === 0 ? 1 : -1) * (0.04 + vi * 0.025),
    lfoRate: 0.055 + vi * 0.017,
    lfoPhase: rng() * TAU,
    pan: clamp(-0.55 + (vi / Math.max(1, voiceCount - 1)) * 1.1, -0.7, 0.7),
    amp: vi === 0 ? 0.34 : vi === 1 ? 0.24 : 0.14 - vi * 0.012,
  }));

  const currentHz = chords[0].map((note) => noteToHz(note));
  const coeffCross = Math.exp(-1 / (2.2 * sr));

  // Warm additive low-order harmonic drone with slow crossfade between chords
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const chordIdx = Math.floor(t / chordSec) % chords.length;
    const targetChord = chords[chordIdx];

    let sampleL = 0;
    let sampleR = 0;
    for (let vi = 0; vi < voiceCount; vi++) {
      const targetHz = noteToHz(targetChord[vi]);
      currentHz[vi] = coeffCross * currentHz[vi] + (1 - coeffCross) * targetHz;

      const sp = voiceSpecs[vi];
      sp.phase += (TAU * (currentHz[vi] + sp.detuneHz)) / sr;
      if (sp.phase > TAU) sp.phase -= TAU;

      const breathe = 0.62 + 0.38 * Math.sin(TAU * sp.lfoRate * t + sp.lfoPhase);
      // Warm fundamental + gentle octave + faint third harmonic (<1800 Hz ceiling)
      const harm2 = currentHz[vi] * 2 < 1400 ? 0.24 * Math.sin(2 * sp.phase) : 0;
      const harm3 = currentHz[vi] * 3 < 1500 ? 0.07 * Math.sin(3 * sp.phase) : 0;
      const val = (Math.sin(sp.phase) + harm2 + harm3) * sp.amp * breathe;

      const panNorm = (sp.pan + 1) * 0.5;
      sampleL += val * Math.cos(panNorm * Math.PI * 0.5);
      sampleR += val * Math.sin(panNorm * Math.PI * 0.5);
    }

    dryL[i] = sampleL * 0.42;
    dryR[i] = sampleR * 0.42;
  }

  // Sparse gentle felt-glass bell harmonic swells during pauses and chord changes
  const dryBuf = { left: dryL, right: dryR, sr };
  for (let t = 2.6; t < dur - 2.5; t += 6.2 + rng() * 2.1) {
    const chordIdx = Math.floor(t / chordSec) % chords.length;
    const chord = chords[chordIdx];
    const pickIdx = 2 + Math.floor(rng() * Math.max(1, chord.length - 2));
    const hz = noteToHz(chord[pickIdx]) * (rng() < 0.35 ? 2 : 1);
    const bell = makeSlowFeltBell(sr, hz, P.createRng(seed + Math.round(t * 100)));
    P.placeMono(dryBuf, bell, {
      at: t,
      gain: 0.48,
      pan: clamp((rng() - 0.5) * 0.9, -0.55, 0.55),
    });
  }

  // Median-signature sparse melodic layer (bell phrases over the drone)
  if (melody) {
    placeMelody(dryBuf, sr, dur, chords, chordSec, key, seed, melodyGain);
  }

  // Spacious FFT convolution hall + clean low-pass ceiling (< 2.4 kHz)
  const roomed = P.applyRoom(dryBuf, {
    preset: 'hall',
    wet: 0.34,
    seed: seed + 505,
    keepTail: false,
  });

  const lpL = P.createSvf(sr);
  const lpR = P.createSvf(sr);
  const hpL = P.createSvf(sr);
  const hpR = P.createSvf(sr);
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);

  const fadeInS = Math.min(n >> 2, Math.round(1.2 * sr));
  const fadeOutS = Math.min(n >> 2, Math.round(2.0 * sr));

  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeInS) w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / Math.max(1, fadeInS));
    const rem = n - 1 - i;
    if (rem < fadeOutS) w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / Math.max(1, fadeOutS));

    const l = lpL(hpL(roomed.left[i], 38, 0.707, 'high'), 2200, 0.65, 'low');
    const r = lpR(hpR(roomed.right[i], 38, 0.707, 'high'), 2200, 0.65, 'low');
    outL[i] = l * w;
    outR[i] = r * w;
  }

  const polished = normalizeAndPolish(outL, outR, sr, {
    peakDb: -6.0,
    fadeInMs: 40,
    fadeOutMs: 80,
  });
  const audit = measureAndAudit(polished.left, polished.right, sr);

  return {
    left: polished.left,
    right: polished.right,
    sr,
    audit,
  };
}

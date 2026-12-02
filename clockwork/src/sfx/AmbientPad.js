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

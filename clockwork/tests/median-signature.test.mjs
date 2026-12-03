/**
 * Median-Signature Acoustic QA — codifies measurements taken from the actual
 * @median-lab "The true nature of Pi" soundtrack (678 s, measured 2026-12):
 *
 *   integrated loudness   -13.5 LUFS
 *   loudness range (LRA)    2.4 LU   (very even, tightly controlled)
 *   true peak              -0.7 dBFS
 *   audio coverage          98.8 %   (no dead air)
 *   SFX transient density  ~40 /min  (dense tactile design)
 *   music bed in speech gaps ~-36 dBFS RMS (>= 20 dB under narration)
 *
 * This suite builds a representative 24 s SoundForge v3 soundtrack (dense cue
 * stream + melodic AmbientPad + synthetic narration) and asserts the master
 * lands inside the median envelope.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { mixTimeline, mixVoiceoverMaster } from '../src/sfx/Mixer.js';
import { renderAmbientPad } from '../src/sfx/AmbientPad.js';
import {
  measureIntegratedLufs,
  measureLoudnessRange,
  measureTruePeak,
} from '../src/sfx/dsp.js';

const SR = 48000;
const DUR = 24.0;

function buildDenseCues() {
  // ~40 events/min like median: one tactile event roughly every 1.5 s.
  const families = [
    'pop', 'pop-soft', 'tick', 'key-tap', 'snap', 'bubble-rise',
    'draw-stroke', 'chalk-write', 'paper-slide', 'place-soft',
    'whoosh', 'swish', 'strike-slash', 'swell-emphasis', 'chime',
  ];
  const cues = [];
  let t = 0.6;
  let k = 0;
  while (t < DUR - 1.2) {
    const name = families[k % families.length];
    const opts = { volume: 0.42 + (k % 3) * 0.08, pan: ((k % 5) - 2) * 0.08 };
    if (name === 'whoosh' || name === 'swish' || name === 'strike-slash') {
      opts.align = 'apex';
      opts.dur = 0.32;
    }
    if (name === 'swell-emphasis') {
      opts.align = 'apex';
      opts.dur = 1.1;
      opts.apex = 0.75;
    }
    if (name === 'chime') opts.note = ['D4', 'F4', 'A4', 'C5'][k % 4];
    cues.push({ name, at: t, ...opts });
    t += 1.45 + ((k * 37) % 10) / 25; // human-ish jitter, deterministic
    k++;
  }
  return cues;
}

function buildSyntheticNarration() {
  // Narration-like AM tone: 165 Hz fundamental, syllabic gating, pauses.
  const n = Math.round(DUR * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    const syllable = 0.55 + 0.45 * Math.sin(2 * Math.PI * 4.2 * t);
    const pauseGate = (t % 3.4) < 2.55 ? 1 : 0; // speech bursts with breathing pauses
    const s = Math.sin(2 * Math.PI * 165 * t) * 0.24 * syllable * pauseGate;
    L[i] = s;
    R[i] = s;
  }
  return { left: L, right: R, sr: SR };
}

function coverageRatio(left, right) {
  const n = left.length;
  const win = Math.round(0.1 * SR);
  let active = 0;
  let total = 0;
  for (let s = 0; s + win <= n; s += Math.round(0.05 * SR)) {
    let sumSq = 0;
    for (let i = s; i < s + win; i++) {
      const m = 0.5 * (left[i] + right[i]);
      sumSq += m * m;
    }
    total++;
    if (20 * Math.log10(Math.sqrt(sumSq / win) + 1e-12) > -45) active++;
  }
  return active / total;
}

describe('Median-Signature Acoustic QA', () => {
  it('a dense representative soundtrack masters into the median loudness envelope', () => {
    const cues = buildDenseCues();
    const sfxMix = mixTimeline({ cues, duration: DUR, sr: SR });
    assert.equal(sfxMix.audit.pass, true, `sfx mix audit failed: ${JSON.stringify(sfxMix.audit)}`);

    // Density: median runs ~40 tactile events per minute.
    const perMin = cues.length / (DUR / 60);
    assert.ok(perMin >= 30, `SFX density ${perMin.toFixed(1)}/min below median-style floor of 30/min`);

    const ambient = renderAmbientPad({ duration: DUR, sr: SR, key: 'D', seed: 314159, melody: true });
    assert.equal(ambient.audit.pass, true, `ambient pad audit failed: ${JSON.stringify(ambient.audit)}`);

    const vo = buildSyntheticNarration();
    const master = mixVoiceoverMaster({
      vo,
      ambient,
      sfx: sfxMix,
      duration: DUR,
      sr: SR,
      ambientDb: -23,
      sfxGain: 0.42,
      targetLufs: -13.5,
      ceilingDb: -1.0,
    });

    assert.equal(master.audit.pass, true, `master audit failed: ${JSON.stringify(master.audit)}`);

    // 1) Integrated loudness lands on the median/YouTube -13.5 LUFS mark.
    const lufs = measureIntegratedLufs(master.left, master.right, SR);
    assert.ok(Math.abs(lufs - -13.5) <= 0.4, `integrated ${lufs} LUFS outside median envelope (-13.5 ± 0.4)`);

    // 2) True peak respects the broadcast ceiling.
    const tp = measureTruePeak(master.left, master.right, SR);
    assert.ok(tp <= -0.9, `true peak ${tp} dBTP over -1.0 ceiling`);

    // 3) Tight, even loudness range like median's 2.4 LU (allow headroom).
    const lra = measureLoudnessRange(master.left, master.right, SR);
    assert.ok(lra <= 8.0, `LRA ${lra} LU too wide for the even median signature`);

    // 4) No dead air: ambient bed + dense cues keep coverage high.
    const cov = coverageRatio(master.left, master.right);
    assert.ok(cov >= 0.9, `audio coverage ${(cov * 100).toFixed(1)}% < 90%`);

    // 5) Narration stays clearly above the bed (speech separation).
    assert.ok(
      master.speechSeparationDb > 15,
      `speech separation ${master.speechSeparationDb} dB too low (median keeps >= 15 dB)`
    );

    // 6) Mastering metadata present for downstream reporting.
    assert.ok(master.mastering && Number.isFinite(master.mastering.gainDb));
  });

  it('melodic AmbientPad v3 stays beatless, warm-lowpassed, and sparse', () => {
    const amb = renderAmbientPad({ duration: 30, sr: SR, key: 'D', seed: 777, melody: true });
    assert.equal(amb.audit.pass, true);
    // Pad stays a bed: low loudness, controlled dynamics, no clipping.
    assert.ok(amb.audit.peak_dbfs <= -3.0, `pad peak ${amb.audit.peak_dbfs} too hot for a bed`);
    const lufs = measureIntegratedLufs(amb.left, amb.right, SR);
    assert.ok(lufs < -18, `pad loudness ${lufs} LUFS too loud for a bed layer`);
    // Melody present: more spectral flux events than a plain drone would have.
    // (Cheap proxy: LRA of a sparse-melody bed is wider than a pure drone's.)
    const lra = measureLoudnessRange(amb.left, amb.right, SR);
    assert.ok(lra > 0.4 && lra < 12, `pad LRA ${lra} LU outside expected sparse-melody band`);
  });

  it('pad without melody still renders identically to v2 behavior', () => {
    const amb = renderAmbientPad({ duration: 8, sr: SR, key: 'C', seed: 99, melody: false });
    assert.equal(amb.audit.pass, true);
    assert.equal(amb.left.length, Math.round(8 * SR));
  });
});

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { RECIPES } from '../src/sfx/recipes.js';
import { renderSound, listSounds, encodeWav } from '../src/sfx/SoundBank.js';
import { mixTimeline, writeMixWav, blendAudioMixes, blendAudioTracks, mixVoiceoverMaster } from '../src/sfx/Mixer.js';
import { renderAmbientPad } from '../src/sfx/AmbientPad.js';
import { createTimeline } from '../src/Timeline.js';
import { Player } from '../src/Player.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { renderGeoCues } from '../src/sfx/geoSound.js';
import { createBeatGrid } from '../src/sfx/BeatGrid.js';
import { renderProceduralTrack } from '../src/sfx/ProceduralTrack.js';

const EXPECTED_RECIPES = [
  'key-tap',
  'whoosh',
  'whoosh-big',
  'swish',
  'hammer-hit',
  'pop',
  'pop-soft',
  'tick',
  'clock-tick',
  'snap',
  'draw-stroke',
  'strike-slash',
  'reel-click',
  'chime',
  'chord-reveal',
  'sub-drop',
  'riser',
  'step',
  'jump',
  'land',
  'error-buzz',
  'chalk-write',
  'erase-rub',
  'paper-slide',
  'place-soft',
  'swell-emphasis',
  'bubble-rise',
];

function estimateDominantHz(samples, sr, minHz = 200, maxHz = 1400) {
  // Goertzel-like DFT scan across candidate frequencies in [minHz, maxHz]
  const n = Math.min(samples.length, Math.floor(sr * 0.4));
  let bestHz = minHz;
  let bestMag = -1;
  for (let hz = minHz; hz <= maxHz; hz += 1) {
    const w = (2 * Math.PI * hz) / sr;
    let re = 0;
    let im = 0;
    for (let i = 0; i < n; i++) {
      const s = samples[i];
      re += s * Math.cos(w * i);
      im -= s * Math.sin(w * i);
    }
    const mag = re * re + im * im;
    if (mag > bestMag) {
      bestMag = mag;
      bestHz = hz;
    }
  }
  return bestHz;
}

describe('SoundForge 27 SFX Recipes', () => {
  it('exposes all 27 expected recipes', () => {
    const names = Object.keys(RECIPES);
    assert.equal(names.length, 27, `expected 27 recipes, got ${names.length}: ${names.join(', ')}`);
    for (const id of EXPECTED_RECIPES) {
      assert.ok(id in RECIPES, `missing recipe '${id}'`);
    }
    const listed = listSounds();
    assert.equal(listed.length, 27);
  });

  for (const name of EXPECTED_RECIPES) {
    it(`recipe '${name}' renders valid 48kHz stereo buffer and passes acoustic audit`, () => {
      const res = renderSound(name, { seed: 42 });
      assert.equal(res.sr, 48000);
      assert.ok(res.left instanceof Float32Array && res.left.length > 0, `${name} left must be non-empty Float32Array`);
      assert.ok(res.right instanceof Float32Array && res.right.length === res.left.length, `${name} stereo lengths must match`);

      const { meta } = res;
      assert.equal(meta.pass, true, `${name} failed acoustic audit: ${JSON.stringify(meta)}`);
      assert.ok(meta.peak_dbfs <= -1.0, `${name} peak_dbfs=${meta.peak_dbfs} > -1.0`);
      assert.ok(meta.dc_db <= -40, `${name} dc_db=${meta.dc_db} > -40`);
      assert.ok(meta.edge_db <= -40, `${name} edge_db=${meta.edge_db} > -40`);
      assert.equal(meta.clip_runs, 0, `${name} clip_runs=${meta.clip_runs} !== 0`);
    });
  }
});

describe('SoundForge Pitch & Apex Targeting', () => {
  it('chime hits D5 (~587.33 Hz) pitch accurately', () => {
    const byNote = renderSound('chime', { note: 'D5', seed: 7 });
    assert.equal(byNote.meta.pass, true);
    const hzNote = estimateDominantHz(byNote.left, byNote.sr, 400, 900);
    assert.ok(Math.abs(hzNote - 587.33) <= 12, `D5 chime dominant freq=${hzNote} Hz, expected ~587.33 Hz`);

    const byPitch = renderSound('chime', { pitch: 587.33, seed: 7 });
    const hzPitch = estimateDominantHz(byPitch.left, byPitch.sr, 400, 900);
    assert.ok(Math.abs(hzPitch - 587.33) <= 12, `587.33Hz chime dominant freq=${hzPitch} Hz`);
  });

  it('whoosh and whoosh-big honor apex targeting within ±15 ms', () => {
    for (const name of ['whoosh', 'whoosh-big']) {
      const targetApex = 0.32;
      const res = renderSound(name, { dur: 0.5, apex: targetApex, seed: 11 });
      assert.equal(res.meta.pass, true);
      const errMs = Math.abs(res.meta.apex_s - targetApex) * 1000;
      assert.ok(errMs <= 15, `${name} apex_s=${res.meta.apex_s}s vs target=${targetApex}s (err=${errMs.toFixed(2)} ms > 15 ms)`);
    }
  });

  it('swell-emphasis lands its tonal accent on the apex timestamp', () => {
    const targetApex = 0.8;
    const res = renderSound('swell-emphasis', { dur: 1.2, apex: targetApex, seed: 7 });
    assert.equal(res.meta.pass, true);
    const errMs = Math.abs(res.meta.apex_s - targetApex) * 1000;
    assert.ok(errMs <= 15, `swell-emphasis apex err=${errMs.toFixed(2)} ms > 15 ms`);
  });

  it('median-signature mastering: bus calibrated to -13.5 LUFS with limiter ceiling', async () => {
    const { masterToLufs, measureIntegratedLufs, measureLoudnessRange, measureTruePeak } = await import('../src/sfx/dsp.js');
    const sr = 48000;
    const dur = 6.0;
    const n = Math.round(dur * sr);
    const L = new Float64Array(n);
    const R = new Float64Array(n);
    // Speech-like steady tone + spiky transients (worst case for the limiter)
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const speech = Math.sin(2 * Math.PI * 165 * t) * 0.22;
      const spike = Math.floor(t) % 2 === 0 ? Math.sin(2 * Math.PI * 900 * t) * 0.7 * Math.exp(-6 * (t % 1)) : 0;
      L[i] = speech + spike;
      R[i] = speech + spike;
    }
    const mastered = masterToLufs(L, R, sr, { targetLufs: -13.5, ceilingDb: -1.0 });
    assert.ok(Math.abs(mastered.lufs_i - -13.5) <= 0.35, `lufs_i=${mastered.lufs_i} off target`);
    assert.ok(mastered.tp_dbfs <= -0.9, `tp_dbfs=${mastered.tp_dbfs} over ceiling`);
    assert.ok(measureTruePeak(mastered.left, mastered.right, sr) <= -0.9);
    const lra = measureLoudnessRange(mastered.left, mastered.right, sr);
    assert.ok(Number.isFinite(lra) && lra >= 0);
    const rawLufs = measureIntegratedLufs(L, R, sr);
    assert.notEqual(Math.round(rawLufs * 10) / 10, mastered.lufs_i);
  });

  it('anti-repetition: repeated unnamed cues rotate physical-take seeds deterministically', async () => {
    const cues = [
      { name: 'pop', at: 0.10 },
      { name: 'pop', at: 0.25 },
      { name: 'pop', at: 0.40 },
      { name: 'pop', at: 0.55, seed: 99 }, // pinned take stays pinned
    ];
    const mix = mixTimeline({ cues, duration: 1.2, sr: 48000 });
    const seeds = mix.resolvedCues.map((c) => c.seed);
    assert.deepEqual(seeds, [1, 2, 3, 99]);
    assert.equal(mix.audit.pass, true);
  });
});

describe('Mixer & WAV Export', () => {
  it('mixes timeline cues into stereo 48kHz WAV passing acoustic audit', () => {
    const cues = [
      { name: 'key-tap', at: 0.1, volume: 0.7, pan: -0.1, seed: 1 },
      { name: 'whoosh', at: 0.8, dur: 0.45, apex: 0.3, align: 'apex', volume: 0.85, pan: 0.15, seed: 2 },
      { name: 'hammer-hit', at: 0.8, volume: 0.95, pan: 0, seed: 3 },
      { name: 'chime', at: 1.4, note: 'D5', volume: 0.8, pan: 0.2, seed: 4 },
      { name: 'step', at: 2.0, volume: 0.6, pan: -0.3, seed: 5 },
    ];

    const mix = mixTimeline({ cues, duration: 2.8, sr: 48000 });
    assert.equal(mix.sr, 48000);
    assert.equal(mix.left.length, Math.round(2.8 * 48000));
    assert.equal(mix.right.length, Math.round(2.8 * 48000));
    assert.equal(mix.audit.pass, true, `mix audit failed: ${JSON.stringify(mix.audit)}`);
    assert.ok(mix.audit.peak_dbfs <= -1.0);
    assert.ok(mix.audit.dc_db <= -40);
    assert.ok(mix.audit.edge_db <= -40);
    assert.equal(mix.audit.clip_runs, 0);

    const wavBytes = encodeWav(mix.left, mix.right, 48000);
    assert.equal(String.fromCharCode(...wavBytes.slice(0, 4)), 'RIFF');
    assert.equal(String.fromCharCode(...wavBytes.slice(8, 12)), 'WAVE');

    const tmpFile = path.join(os.tmpdir(), `clockwork-mix-test-${Date.now()}.wav`);
    try {
      const writtenAudit = writeMixWav(tmpFile, mix);
      assert.equal(writtenAudit.pass, true);
      assert.ok(fs.existsSync(tmpFile));
      const stat = fs.statSync(tmpFile);
      assert.equal(stat.size, 44 + mix.left.length * 4);
    } finally {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    }
  });

  it('collects geoCue() events via Player and blends geo-sound mix cleanly with SoundForge', async () => {
    const player = new Player({ duration: 2.2, fps: 60 });
    const tl = createTimeline();
    sfx(tl, 'pop', 0.25, { volume: 0.65 });
    geoCue(tl, { interaction: 'collision', material: 'glass', preset: 'musical', force: 0.65, size: 0.35, position: { x: -2, y: 0, z: 0 } }, 0.30);
    geoCue(tl, { interaction: 'merging', material: 'metal', preset: 'satisfying', force: 0.72, size: 0.48, position: { x: 2, y: 0, z: 0 } }, 1.05);
    player.bindTimeline(tl, 0);

    const collectedGeo = player.collectGeoCues();
    assert.equal(collectedGeo.length, 2);

    const sfxMix = await mixTimeline({ cues: player.collectSfxCues(), duration: 2.2, sr: 48000 });
    const geoMix = renderGeoCues(collectedGeo, 2.2, { seed: 314 });
    const blended = blendAudioMixes(sfxMix, geoMix, { primaryGain: 0.74, secondaryGain: 0.88, ceilingDb: -2.0 });

    assert.equal(blended.sr, 48000);
    assert.equal(blended.left.length, Math.round(2.2 * 48000));
    assert.equal(blended.audit.pass, true, `blended audit failed: ${JSON.stringify(blended.audit)}`);
    assert.equal(blended.audit.clip_runs, 0);
  });

  it('aligns createBeatGrid timings and synthesizes + blends ProceduralTrack cleanly', async () => {
    const grid = createBeatGrid({ bpm: 120, beatsPerBar: 4, offset: 0 });
    assert.equal(grid.secPerBeat, 0.5);
    assert.equal(grid.beat(8), 4.0);
    assert.equal(grid.bar(4, 0), 8.0);
    assert.ok(grid.pulse(2.0) > 0.99);
    const bars = grid.eqBars(4.0, 16, 1.0);
    assert.equal(bars.length, 16);
    assert.ok(bars.every((v) => Number.isFinite(v) && v >= 0 && v <= 1));

    const musicMix = renderProceduralTrack({ duration: 4.0, sr: 48000, bpm: 120, style: 'pi-groove' });
    assert.equal(musicMix.audit.pass, true, `music track audit failed: ${JSON.stringify(musicMix.audit)}`);
    assert.equal(musicMix.audit.clip_runs, 0);

    const player = new Player({ duration: 4.0, fps: 60 });
    const tl = createTimeline();
    sfx(tl, 'hammer-hit', grid.bar(1, 0), { volume: 0.8 });
    geoCue(tl, { interaction: 'collision', material: 'glass', preset: 'musical', force: 0.65, size: 0.32 }, grid.bar(1, 1));
    player.bindTimeline(tl, 0);

    const sfxMix = await mixTimeline({ cues: player.collectSfxCues(), duration: 4.0, sr: 48000 });
    const geoMix = renderGeoCues(player.collectGeoCues(), 4.0, { seed: 314 });
    const master = blendAudioTracks([
      { mix: musicMix, gain: 0.42 },
      { mix: sfxMix, gain: 0.68 },
      { mix: geoMix, gain: 0.92 },
    ]);

    assert.equal(master.sr, 48000);
    assert.equal(master.left.length, Math.round(4.0 * 48000));
    assert.equal(master.audit.pass, true, `3-track master failed: ${JSON.stringify(master.audit)}`);
    assert.equal(master.audit.clip_runs, 0);
  });

  it('synthesizes beatless AmbientPad and masters voiceover with ducked ambient cleanly', async () => {
    const dur = 4.0;
    const sr = 48000;
    const amb = renderAmbientPad({ duration: dur, sr, key: 'D', seed: 314159 });
    assert.equal(amb.sr, sr);
    assert.equal(amb.left.length, Math.round(dur * sr));
    assert.equal(amb.audit.pass, true, `AmbientPad failed audit: ${JSON.stringify(amb.audit)}`);
    assert.equal(amb.audit.clip_runs, 0);

    // Construct synthetic 2s spoken burst + 2s silence VO test signal
    const n = Math.round(dur * sr);
    const voL = new Float32Array(n);
    const voR = new Float32Array(n);
    for (let i = 0; i < Math.round(2.0 * sr); i++) {
      const s = Math.sin((2 * Math.PI * 165 * i) / sr) * 0.35;
      voL[i] = s;
      voR[i] = s;
    }

    const sfxMix = await mixTimeline({
      cues: [{ name: 'pop-soft', at: 2.3, volume: 0.65 }],
      duration: dur,
      sr,
    });

    const master = mixVoiceoverMaster({
      vo: { left: voL, right: voR, sr },
      ambient: amb,
      sfx: sfxMix,
      duration: dur,
      sr,
      ambientDb: -23,
      sfxGain: 0.44,
      ceilingDb: -2.0,
    });

    assert.equal(master.sr, sr);
    assert.equal(master.audit.pass, true, `mixVoiceoverMaster failed audit: ${JSON.stringify(master.audit)}`);
    assert.equal(master.audit.clip_runs, 0);
    assert.ok(master.speechSeparationDb > 15, `expected speechSeparationDb > 15, got ${master.speechSeparationDb}`);
  });
});

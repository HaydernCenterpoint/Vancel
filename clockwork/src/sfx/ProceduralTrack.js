/**
 * Procedural 48 kHz Stereo Physical Groove Synthesizer (Node + Browser, zero external audio files).
 * Built on `@clockwork/geo-sound/physical`: membrane drums, steel-plate hi-hats, wood cross-sticks,
 * vibraphone-voiced Rhodes chords, plucked low bass, human micro-timing, and FFT studio room.
 */

import {
  DEFAULT_SR,
  TAU,
  clamp,
  createRng,
  createSvfTPT,
  measureAndAudit,
  noteToHz,
  panGains,
  softSaturate,
} from './dsp.js';
import * as P from '../../../geo-sound/dist/physical/index.js';

const PROGRESSION = [
  { root: 'D2', bassOct: 'D3', chord: ['D3', 'F#3', 'A3', 'C#4'] },
  { root: 'B1', bassOct: 'B2', chord: ['B2', 'D3', 'F#3', 'A3'] },
  { root: 'G1', bassOct: 'G2', chord: ['G2', 'B2', 'D3', 'F#3'] },
  { root: 'A1', bassOct: 'A2', chord: ['A2', 'C#3', 'E3', 'F#3'] },
];

function stampMono(busL, busR, mono, startSample, gain, pan = 0) {
  const { gL, gR } = panGains(pan);
  const len = Math.min(mono.length, busL.length - startSample);
  for (let i = 0; i < len; i++) {
    const idx = startSample + i;
    if (idx < 0) continue;
    const x = mono[i] * gain;
    busL[idx] += x * gL;
    busR[idx] += x * gR;
  }
}

function buildDrumPools(sr, baseSeed) {
  const rng = P.createRng(baseSeed * 31 + 17);

  // 4 organic kick variations
  const kicks = Array.from({ length: 4 }, (_, k) =>
    P.drumHit({
      sr,
      rng: P.createRng(baseSeed + 101 + k * 37),
      f0: 52 + k * 1.4,
      force: 0.88 + k * 0.03,
      glide: 0.62,
      glideTau: 0.046,
      beater: 'felt',
      dur: 0.34,
    })
  );

  // 4 snare variations (membrane body + damped metal snare-wire bank + short crisp stick)
  const snares = Array.from({ length: 4 }, (_, k) => {
    const r = P.createRng(baseSeed + 211 + k * 41);
    const body = P.drumHit({
      sr,
      rng: r,
      f0: 178 + k * 3.5,
      force: 0.82,
      glide: 0.14,
      glideTau: 0.04,
      beater: 'wood',
      dur: 0.22,
    });
    const wireLen = Math.round(0.20 * sr);
    const wireExc = new Float32Array(wireLen);
    P.addHertzPulse(wireExc, 0.0015 * sr, 0.00018, sr, 0.9);
    P.addContactNoise(wireExc, 0.0015 * sr, 0.004, sr, r, { roughness: 0.85, fc: 4200, amp: 0.85, spread: 16 });
    const wireModes = P.buildModes('metal', 1900 + k * 90, { rng: r, sr, count: 16, damping: 9.5, detune: 0.025 });
    const wires = P.renderModal(wireModes, wireExc, wireLen, sr);
    let maxW = 1e-6;
    for (let i = 0; i < wires.length; i++) if (Math.abs(wires[i]) > maxW) maxW = Math.abs(wires[i]);
    const out = new Float32Array(Math.max(body.length, wireLen));
    out.set(body);
    const wScale = 0.52 / maxW;
    for (let i = 0; i < wireLen; i++) out[i] += wires[i] * wScale;
    return out;
  });

  // 4 closed hats & 2 open hats using real metal plate modes excited by stick pulse
  const makeHat = (r, f0, damping, dur) => {
    const len = Math.round(dur * sr);
    const exc = new Float32Array(len);
    P.addHertzPulse(exc, 0.0008 * sr, 0.00009, sr, 0.95);
    P.addContactNoise(exc, 0.0008 * sr, 0.0002, sr, r, { roughness: 0.55, fc: 8200, amp: 0.7, spread: 8 });
    const modes = P.buildModes('metal', f0, { rng: r, sr, count: 20, damping, detune: 0.022, brightnessDb: 3 });
    const sig = P.renderModal(modes, exc, len, sr);
    const hp = P.createSvf(sr);
    let pk = 1e-6;
    for (let i = 0; i < len; i++) {
      sig[i] = hp(sig[i], 5200, 0.72, 'high');
      const a = Math.abs(sig[i]);
      if (a > pk) pk = a;
    }
    const g = 0.42 / pk;
    const fade = Math.round(Math.min(0.015, dur * 0.2) * sr);
    for (let i = 0; i < len; i++) {
      const w = i > len - fade ? (len - i) / Math.max(1, fade) : 1;
      sig[i] *= g * w;
    }
    return sig;
  };

  const closedHats = Array.from({ length: 4 }, (_, k) =>
    makeHat(P.createRng(baseSeed + 313 + k * 29), 3450 + k * 140, 14 + k * 1.8, 0.075)
  );
  const openHats = Array.from({ length: 2 }, (_, k) =>
    makeHat(P.createRng(baseSeed + 419 + k * 53), 3650 + k * 180, 2.4, 0.24)
  );

  // 4 physical wooden rimshots
  const rims = Array.from({ length: 4 }, (_, k) =>
    P.impact({
      sr,
      rng: P.createRng(baseSeed + 521 + k * 19),
      material: 'wood',
      striker: 'wood',
      f0: 910 + k * 24,
      force: 0.65,
      damping: 1.4,
      dur: 0.12,
    })
  );

  // Warm plucked electric bass note helper
  const addBass = (busL, busR, startSample, freqHz, durSec, gain) => {
    const len = Math.min(busL.length - startSample, Math.round(durSec * sr));
    if (len <= 0) return;
    const lp = createSvfTPT(sr);
    const slideJit = rng.range(0.996, 1.004);
    for (let i = 0; i < len; i++) {
      const t = i / sr;
      const att = Math.min(1, t / 0.009);
      const fade = i > len - Math.round(0.025 * sr) ? (len - i) / Math.max(1, Math.round(0.025 * sr)) : 1;
      const env = att * fade * Math.exp(-t / Math.max(0.14, durSec * 0.62));
      const f = freqHz * slideJit * (1 + 0.025 * Math.exp(-t / 0.022));
      const osc =
        Math.sin(TAU * f * t) * 0.78 +
        Math.sin(TAU * f * 2 * t) * 0.26 * Math.exp(-t / 0.16) +
        Math.sin(TAU * f * 3 * t) * 0.09 * Math.exp(-t / 0.07);
      const body = lp(osc, 480 + 340 * Math.exp(-t / 0.08), 0.72, 'low');
      const s = body * env * gain;
      const idx = startSample + i;
      if (idx >= 0) {
        busL[idx] += s * 0.707;
        busR[idx] += s * 0.707;
      }
    }
  };

  // Pre-cache physical tunedBar chord voices per progression chord
  const chordCache = new Map();
  const getChordVoice = (noteName, durSec, idx) => {
    const key = `${noteName}|${durSec.toFixed(2)}|${idx}`;
    let hit = chordCache.get(key);
    if (!hit) {
      hit = P.tunedBar({
        sr,
        rng: P.createRng(baseSeed + 701 + noteName.length * 13 + idx * 17),
        f0: noteToHz(noteName),
        force: 0.54,
        kind: 'vibraphone',
        mallet: 'felt',
        dur: clamp(durSec, 0.25, 2.2),
      });
      chordCache.set(key, hit);
    }
    return hit;
  };

  return { kicks, snares, closedHats, openHats, rims, addBass, getChordVoice };
}

/**
 * Synthesize a 120 BPM D-Major physical musical groove synced to a Clockwork timeline.
 */
export function renderProceduralTrack({
  duration = 60,
  sr = DEFAULT_SR,
  bpm = 120,
  style = 'pi-groove',
  seed = 314159,
} = {}) {
  const safeDur = Math.max(1, Number(duration) || 60);
  const safeBpm = Math.max(40, Number(bpm) || 120);
  const spb = 60 / safeBpm;
  const bpb = 4;
  const secPerBar = bpb * spb;
  const n = Math.max(2, Math.round(safeDur * sr));

  const chordBusL = new Float64Array(n);
  const chordBusR = new Float64Array(n);
  const rhythmBusL = new Float64Array(n);
  const rhythmBusR = new Float64Array(n);

  const rng = P.createRng(seed);
  const pools = buildDrumPools(sr, seed);
  const totalBars = Math.ceil((safeDur - 0.15) / secPerBar);
  const shortClip = totalBars <= 10;

  for (let bar = 0; bar < totalBars; bar++) {
    const barTime = bar * secPerBar;
    const prog = PROGRESSION[bar % PROGRESSION.length];
    const barSample = Math.round(barTime * sr);
    if (barSample >= n) break;

    const isIntroEarly = shortClip ? bar === 0 && totalBars >= 4 : bar < 2;
    const isIntroDrop = shortClip ? false : bar >= 2 && bar < 4;
    const isMonteCarlo = !shortClip && bar >= 16 && bar < 22;
    const isOutro = !shortClip && bar >= 26;
    const isFinalBar = bar === totalBars - 1;

    // Physical Vibraphone-voiced Electric Piano Chord with human roll spread
    const chordDur = isFinalBar ? Math.max(0.35, safeDur - barTime - 0.16) : secPerBar * 0.96;
    const chordGain = isMonteCarlo ? 0.18 : isIntroEarly ? 0.24 : isOutro ? 0.28 : 0.26;
    const chordNotes = isFinalBar ? ['D3', 'F#3', 'A3', 'E4', 'A4'] : prog.chord;
    const pans = [-0.42, -0.14, 0.16, 0.42, 0.05];

    chordNotes.forEach((nName, idx) => {
      const voice = pools.getChordVoice(nName, chordDur, bar % 4);
      const rollOff = Math.round((idx * rng.range(0.010, 0.017)) * sr);
      const vel = rng.range(0.88, 1.12);
      stampMono(chordBusL, chordBusR, voice, barSample + rollOff, (chordGain * vel) / Math.sqrt(chordNotes.length), pans[idx % pans.length]);
    });

    // Syncopated chord stab on beat 2.5 during lively groove bars
    if (!isIntroEarly && !isIntroDrop && !isMonteCarlo && !isOutro && !isFinalBar) {
      const stabSample = Math.round((barTime + 2.5 * spb) * sr);
      if (stabSample < n - 100) {
        chordNotes.forEach((nName, idx) => {
          const voice = pools.getChordVoice(nName, spb * 0.65, (bar + 1) % 4);
          stampMono(chordBusL, chordBusR, voice, stabSample + idx * 45, 0.12 / Math.sqrt(chordNotes.length), pans[idx % pans.length]);
        });
      }
    }

    // Humanized physical drums + bass
    for (let beat = 0; beat < bpb; beat++) {
      const tBeat = barTime + beat * spb;
      if (tBeat >= safeDur - 0.22) break;
      const jit = Math.round(rng.range(-0.0025, 0.0025) * sr);
      const sBeat = Math.max(0, Math.round(tBeat * sr) + jit);

      if (isFinalBar) {
        if (beat === 0) {
          stampMono(rhythmBusL, rhythmBusR, pools.kicks[0], sBeat, 0.50, 0);
          pools.addBass(rhythmBusL, rhythmBusR, sBeat, noteToHz('D2'), Math.max(0.3, safeDur - tBeat - 0.22), 0.34);
        }
        continue;
      }

      // Kick
      if (isIntroDrop || !isIntroEarly) {
        if (!isOutro || beat === 0 || beat === 2) {
          const kickSample = pools.kicks[(bar + beat) % pools.kicks.length];
          stampMono(rhythmBusL, rhythmBusR, kickSample, sBeat, isOutro ? 0.44 : 0.64, 0);
        }
      }

      // Snare / Cross-stick rim
      if (beat === 1 || beat === 3) {
        if (isIntroEarly || isOutro) {
          const rim = pools.rims[(bar + beat) % pools.rims.length];
          stampMono(rhythmBusL, rhythmBusR, rim, sBeat, 0.36, beat === 1 ? -0.18 : 0.18);
        } else {
          const sn = pools.snares[(bar + beat) % pools.snares.length];
          stampMono(rhythmBusL, rhythmBusR, sn, sBeat, isMonteCarlo ? 0.38 : 0.48, -0.05);
        }
      }

      // Ghost snare for human pocket on lively groove bars
      if (!isIntroEarly && !isIntroDrop && !isOutro && beat === 2 && bar % 2 === 1) {
        const sGhost = Math.round((tBeat + 0.75 * spb + 0.009) * sr);
        if (sGhost < n - 100) {
          const sn = pools.snares[(bar + 2) % pools.snares.length];
          stampMono(rhythmBusL, rhythmBusR, sn, sGhost, 0.13, -0.10);
        }
      }

      // Metal-plate Hi-hats with 16th-note swing & velocity dynamics
      if (!isIntroEarly && !isOutro) {
        const hat1 = pools.closedHats[(bar + beat) % pools.closedHats.length];
        stampMono(rhythmBusL, rhythmBusR, hat1, sBeat, 0.22 * rng.range(0.85, 1.15), 0.20);

        const sAnd = Math.round((tBeat + 0.5 * spb + rng.range(0.002, 0.007)) * sr);
        if (sAnd < n - 100) {
          const isOpen = bar % 2 === 1 && beat === 3;
          const hat2 = isOpen
            ? pools.openHats[bar % pools.openHats.length]
            : pools.closedHats[(bar + beat + 1) % pools.closedHats.length];
          stampMono(rhythmBusL, rhythmBusR, hat2, sAnd, isOpen ? 0.30 : 0.28 * rng.range(0.85, 1.15), 0.24);
        }

        if (bar >= 10 && bar < 16) {
          const s16 = Math.round((tBeat + 0.75 * spb + 0.008) * sr);
          if (s16 < n - 100) {
            const hat3 = pools.closedHats[(bar + beat + 2) % pools.closedHats.length];
            stampMono(rhythmBusL, rhythmBusR, hat3, s16, 0.14, -0.18);
          }
        }
      }

      // Bassline
      if (!isIntroEarly) {
        const rootHz = noteToHz(prog.root);
        const octHz = noteToHz(prog.bassOct);
        if (beat === 0 || beat === 2) {
          pools.addBass(rhythmBusL, rhythmBusR, sBeat, rootHz, spb * 0.86, isOutro ? 0.28 : 0.36);
        } else if (!isOutro && (beat === 1 || beat === 3)) {
          const sAnd = Math.round((tBeat + 0.5 * spb + 0.005) * sr);
          if (sAnd < n - 100) {
            pools.addBass(
              rhythmBusL,
              rhythmBusR,
              sAnd,
              beat === 3 ? octHz : rootHz,
              spb * 0.42,
              style === 'pi-groove' ? 0.25 : 0.21
            );
          }
        }
      }
    }
  }

  // Sum chord & rhythm buses, clean < 32 Hz sub-rumble, place in FFT studio room, normalize cleanly
  const hpL = createSvfTPT(sr);
  const hpR = createSvfTPT(sr);
  const dryL = new Float32Array(n);
  const dryR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    dryL[i] = softSaturate(hpL(chordBusL[i] + rhythmBusL[i], 32, 0.707, 'high'), 1.04);
    dryR[i] = softSaturate(hpR(chordBusR[i] + rhythmBusR[i], 32, 0.707, 'high'), 1.04);
  }

  const roomed = P.applyRoom({ left: dryL, right: dryR, sr }, { preset: 'studio', wet: 0.13, seed, keepTail: false });
  const busL = new Float64Array(n);
  const busR = new Float64Array(n);
  const fadeIn = Math.min(n >> 2, Math.round(0.010 * sr));
  const fadeOut = Math.min(n >> 2, Math.round(0.180 * sr));

  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeIn) w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn);
    const rem = n - 1 - i;
    if (rem < fadeOut) w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeOut);
    busL[i] = roomed.left[i] * w;
    busR[i] = roomed.right[i] * w;
    meanL += busL[i];
    meanR += busR[i];
  }
  meanL /= n;
  meanR /= n;

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    busL[i] -= meanL;
    busR[i] -= meanR;
    const a = Math.max(Math.abs(busL[i]), Math.abs(busR[i]));
    if (a > maxAbs) maxAbs = a;
  }

  const ceilingLin = Math.pow(10, -3.0 / 20);
  const scale = maxAbs > ceilingLin ? ceilingLin / maxAbs : clamp(ceilingLin / Math.max(1e-6, maxAbs), 0, 1.5);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    left[i] = busL[i] * scale;
    right[i] = busR[i] * scale;
  }
  left[0] = 0;
  right[0] = 0;
  left[n - 1] = 0;
  right[n - 1] = 0;

  const audit = measureAndAudit(left, right, sr);
  return { left, right, sr, bpm: safeBpm, style, audit };
}

#!/usr/bin/env node
/**
 * Median-signature proof render: builds a ~40 s soundtrack in the style of the
 * @median-lab channel — sparse generative bell melody over a sub-bass chord
 * drone (AmbientPad v3) + a dense tactile SFX stream (~40 events/min) — then
 * masters the bus to -13.5 LUFS / TP <= -1.0 dBTP with the built-in limiter.
 *
 * Prints the measured acoustic signature next to the reference numbers
 * extracted from median's "The true nature of Pi" so the match is verifiable.
 *
 * Usage: node scripts/render-median-demo.mjs [--out <path.wav>] [--dur 40]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { mixTimeline } from '../src/sfx/Mixer.js';
import { renderAmbientPad } from '../src/sfx/AmbientPad.js';
import { encodeWav } from '../src/sfx/SoundBank.js';
import {
  measureIntegratedLufs,
  measureLoudnessRange,
  measureTruePeak,
  masterToLufs,
} from '../src/sfx/dsp.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
function argOf(flag, fallback) {
  const i = args.indexOf(flag);
  return i >= 0 && args[i + 1] != null ? args[i + 1] : fallback;
}

const SR = 48000;
const DUR = Number(argOf('--dur', 40));
const OUT = path.resolve(argOf('--out', path.join(__dirname, '..', '..', 'demo', 'median-signature-demo.wav')));

// Dense tactile cue stream (~40 events/min) like median's sound design.
const FAMILIES = [
  'pop', 'pop-soft', 'tick', 'key-tap', 'snap', 'bubble-rise',
  'draw-stroke', 'chalk-write', 'paper-slide', 'place-soft',
  'whoosh', 'swish', 'strike-slash', 'swell-emphasis', 'chime',
];

function buildCues() {
  const cues = [];
  let t = 0.7;
  let k = 0;
  while (t < DUR - 1.2) {
    const name = FAMILIES[k % FAMILIES.length];
    const opts = { volume: 0.32 + (k % 3) * 0.05, pan: ((k % 5) - 2) * 0.08 };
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
    t += 1.42 + ((k * 37) % 10) / 22;
    k++;
  }
  return cues;
}

const cues = buildCues();
console.log(`rendering ${cues.length} cues over ${DUR}s (${(cues.length / (DUR / 60)).toFixed(1)} events/min)`);

const sfx = mixTimeline({ cues, duration: DUR, sr: SR });
if (!sfx.audit.pass) throw new Error(`sfx audit failed: ${JSON.stringify(sfx.audit)}`);

const ambient = renderAmbientPad({ duration: DUR, sr: SR, key: 'D', seed: 314159, melody: true, melodyGain: 0.34 });
if (!ambient.audit.pass) throw new Error(`pad audit failed: ${JSON.stringify(ambient.audit)}`);

// Blend bed + tactile layer at the median ratio (bed ~ -23 dBFS vs master target).
const n = Math.round(DUR * SR);
const bedGain = Math.pow(10, -14 / 20);
const busL = new Float64Array(n);
const busR = new Float64Array(n);
for (let i = 0; i < n; i++) {
  busL[i] = ambient.left[Math.min(i, ambient.left.length - 1)] * bedGain + sfx.left[i] * 0.32;
  busR[i] = ambient.right[Math.min(i, ambient.right.length - 1)] * bedGain + sfx.right[i] * 0.32;
}

const mastered = masterToLufs(busL, busR, SR, { targetLufs: -13.5, ceilingDb: -1.0, maxGainDb: 30 });

// Median reference measured from "The true nature of Pi" (678 s).
const REF = { lufs: -13.5, lra: 2.4, tp: -0.7 };
const lufs = measureIntegratedLufs(mastered.left, mastered.right, SR);
const lra = measureLoudnessRange(mastered.left, mastered.right, SR);
const tp = measureTruePeak(mastered.left, mastered.right, SR);

// Coverage: share of 100 ms windows above -45 dBFS.
let active = 0;
let total = 0;
const win = Math.round(0.1 * SR);
for (let s = 0; s + win <= n; s += Math.round(0.05 * SR)) {
  let sumSq = 0;
  for (let i = s; i < s + win; i++) {
    const m = 0.5 * (mastered.left[i] + mastered.right[i]);
    sumSq += m * m;
  }
  total++;
  if (20 * Math.log10(Math.sqrt(sumSq / win) + 1e-12) > -45) active++;
}
const cov = (active / total) * 100;

console.log('\n=== median signature proof ===');
console.log(`metric           this render   median ref`);
console.log(`integrated LUFS  ${lufs.toFixed(2).padStart(10)}   ${REF.lufs}`);
console.log(`loudness range   ${lra.toFixed(2).padStart(10)}   ${REF.lra} LU`);
console.log(`true peak dBTP   ${tp.toFixed(2).padStart(10)}   ${REF.tp}`);
console.log(`coverage %       ${cov.toFixed(1).padStart(10)}   98.8`);
console.log(`SFX/min          ${(cues.length / (DUR / 60)).toFixed(1).padStart(10)}   ~40`);
console.log(`master gain      ${mastered.gainDb.toFixed(2)} dB`);

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, Buffer.from(encodeWav(mastered.left, mastered.right, SR)));
console.log(`\nwrote ${OUT} (${(fs.statSync(OUT).size / 1e6).toFixed(2)} MB)`);

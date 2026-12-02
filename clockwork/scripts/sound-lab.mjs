/**
 * Sound Lab — renders every SoundForge recipe and every geo-sound material x interaction
 * into listening reels + log-frequency spectrograms, so versions can be compared A/B.
 *
 *   node scripts/sound-lab.mjs --tag=baseline
 *   node scripts/sound-lab.mjs --tag=v2
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { renderSound, encodeWav } from '../src/sfx/SoundBank.js';
import { RECIPE_META } from '../src/sfx/recipes.js';
import { renderProceduralTrack } from '../src/sfx/ProceduralTrack.js';
import { GeoSoundEngine, MATERIAL_IDS } from '../../geo-sound/dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SR = 48000;
const INTERACTIONS = ['collision', 'bounce', 'rolling', 'friction', 'breaking', 'merging', 'stretching', 'snapping'];

const tag = (process.argv.find((a) => a.startsWith('--tag=')) || '--tag=current').slice(6);
const onlyArg = process.argv.find((a) => a.startsWith('--only='))?.slice(7) || null;
const outDir = path.join(ROOT, 'out', 'sound-lab', tag);
fs.mkdirSync(outDir, { recursive: true });

function buildReel(items, gap = 0.3) {
  // items: [{ label, left, right }]
  let total = 0.2;
  const placed = items.map((it) => {
    const at = total;
    total += it.left.length / SR + gap;
    return { ...it, at };
  });
  const n = Math.ceil((total + 0.2) * SR);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  for (const it of placed) {
    const i0 = Math.round(it.at * SR);
    for (let i = 0; i < it.left.length && i0 + i < n; i++) {
      L[i0 + i] += it.left[i];
      R[i0 + i] += it.right[i];
    }
  }
  return { L, R, labels: placed.map((p) => ({ label: p.label, at: Number(p.at.toFixed(3)) })), dur: n / SR };
}

function writeReel(name, reel) {
  const wavPath = path.join(outDir, `${name}.wav`);
  fs.writeFileSync(wavPath, encodeWav(reel.L, reel.R, SR));
  const w = Math.min(7680, Math.max(800, Math.round(reel.dur * 140)));
  execFileSync('ffmpeg', [
    '-y', '-loglevel', 'error', '-i', wavPath,
    '-lavfi', `showspectrumpic=s=${w}x480:mode=combined:color=intensity:scale=log:fscale=log:legend=1:start=40:stop=20000`,
    path.join(outDir, `${name}.png`),
  ]);
  return { name, dur: Number(reel.dur.toFixed(2)), labels: reel.labels };
}

const manifestPath = path.join(outDir, 'manifest.json');
const existingManifest = onlyArg && fs.existsSync(manifestPath)
  ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
  : null;
const reelsMap = new Map((existingManifest?.reels || []).map((r) => [r.name, r]));
const record = (entry) => reelsMap.set(entry.name, entry);

if (!onlyArg || onlyArg === 'soundforge') {
  // 1) SoundForge — every recipe once
  const sfItems = Object.keys(RECIPE_META).map((name) => {
    const r = renderSound(name, { seed: 1 });
    return { label: name, left: r.left, right: r.right };
  });
  record(writeReel('soundforge', buildReel(sfItems)));
}

if (!onlyArg || onlyArg === 'repetition') {
  // 2) Repetition check — same recipe, 6 consecutive seeds
  const repItems = [];
  for (const name of ['key-tap', 'step', 'pop', 'tick']) {
    for (let s = 1; s <= 6; s++) {
      const r = renderSound(name, { seed: s });
      repItems.push({ label: `${name}#${s}`, left: r.left, right: r.right });
    }
  }
  record(writeReel('repetition', buildReel(repItems, 0.18)));
}

if (!onlyArg || onlyArg === 'groove') {
  // 3) ProceduralTrack 120 BPM groove (8s intro+drop+groove snippet: bars 1..5 -> t=2..10 or 0..8)
  const g = renderProceduralTrack({ duration: 8.0, sr: SR, bpm: 120, style: 'pi-groove', seed: 314159 });
  const barLabels = [
    { label: 'Bar 0 (Intro)', at: 0.0 },
    { label: 'Bar 1', at: 2.0 },
    { label: 'Bar 2 (Kick Drop)', at: 4.0 },
    { label: 'Bar 3 (Groove)', at: 6.0 },
  ];
  record(writeReel('groove', { L: g.left, R: g.right, dur: g.left.length / SR, labels: barLabels }));
}

if (!onlyArg || onlyArg.startsWith('geo')) {
  // 4) geo-sound — one reel per material, all 8 interactions
  for (const material of MATERIAL_IDS) {
    const engine = new GeoSoundEngine({ realtime: false, sampleRate: SR, cooldownMs: 0, maxVoicesPerWindow: 999, seed: 7 });
    const items = INTERACTIONS.map((interaction, k) => {
      const res = engine.trigger({
        interaction,
        material,
        force: 0.7,
        size: 0.45,
        velocity: 2.5,
        time: k,
        pairId: `${material}-${interaction}`,
        quantize: false,
      });
      const buf = res.buffer;
      return { label: interaction, left: buf.left, right: buf.right };
    });
    record(writeReel(`geo-${material}`, buildReel(items)));
  }
}

const manifest = { tag, reels: Array.from(reelsMap.values()) };
fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
console.log(`Sound lab "${tag}" -> ${path.relative(ROOT, outDir)} (${manifest.reels.length} reels)`);

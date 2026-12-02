#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { listSounds, renderSound, encodeWav } from '../src/sfx/SoundBank.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.resolve(__dirname, '../assets/sfx');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const VARIATION_PRESETS = ['key-tap', 'pop', 'step', 'clock-tick'];
const VARIATION_SEEDS = [101, 202, 303];

fs.mkdirSync(OUT_DIR, { recursive: true });

const catalog = listSounds();
const entries = {};
let failures = 0;

function writePreset(id, name, opts, relFile) {
  const rendered = renderSound(name, opts);
  const absFile = path.join(OUT_DIR, relFile);
  fs.mkdirSync(path.dirname(absFile), { recursive: true });
  fs.writeFileSync(absFile, encodeWav(rendered.left, rendered.right, rendered.sr));
  entries[id] = {
    file: relFile.replace(/\\/g, '/'),
    ...rendered.meta,
  };
  if (!rendered.meta.pass) {
    failures++;
    console.error(`FAIL ${id}: ${JSON.stringify(rendered.meta)}`);
  } else {
    console.log(
      `PASS ${id.padEnd(18)} dur=${rendered.meta.dur_s.toFixed(3)}s apex=${rendered.meta.apex_s.toFixed(3)}s peak=${rendered.meta.peak_dbfs}dB lufs=${rendered.meta.lufs_i}`
    );
  }
}

for (const item of catalog) {
  writePreset(item.name, item.name, { seed: 1 }, `${item.name}.wav`);
}

for (const name of VARIATION_PRESETS) {
  VARIATION_SEEDS.forEach((seed, idx) => {
    const varId = `${name}-v${idx + 1}`;
    writePreset(varId, name, { seed }, `${varId}.wav`);
  });
}

let existing = {};
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    existing = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch {
    existing = {};
  }
}

const manifest = {
  generator: 'clockwork-soundforge',
  sr: 48000,
  total: Object.keys(entries).length,
  passed: Object.values(entries).filter((e) => e.pass).length,
  entries,
  ...(existing.earshot ? { earshot: existing.earshot } : {}),
};

fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
console.log(`\nGenerated ${manifest.total} WAV files -> ${MANIFEST_PATH} (${manifest.passed}/${manifest.total} passed)`);

if (failures > 0) {
  console.error(`Error: ${failures} preset(s) failed acoustic audit.`);
  process.exit(1);
}

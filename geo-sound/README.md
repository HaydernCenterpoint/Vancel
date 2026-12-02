# `@clockwork/geo-sound` — Procedural Geometry Sound Engine

A standalone, reusable TypeScript audio synthesis engine that generates physics-driven, musical, and tactile geometry sound effects **100% procedurally** (zero external audio files), built on **Three.js**, **Rapier.js**, **Tone.js**, **`@audio/synth-modal`**, **`collision-synth`**, **`ZzFX`**, and **Anime.js**.

**Thư viện âm thanh hình học thủ tục** (không cần file âm thanh ngoài), tích hợp cả chạy **Real-time trên trình duyệt (Tone.js 3D Spatial + Reverb + Compressor)** và **Offline Render 48 kHz WAV** cho sản xuất video.

---

## Features / Tính năng chính

- **Zero External Audio Files**: Synthesizes everything from physical modal banks (`@audio/synth-modal`), metallic harmonic falloff (`collision-synth`), retro/elastic oscillators (`ZzFX`), and Cytomic TPT state-variable noise filters.
- **8 Geometric Interactions**: `collision`, `bounce`, `rolling`, `friction`, `breaking`, `merging`, `stretching`, `snapping`.
- **7 Physical Materials**: `wood`, `metal`, `glass`, `plastic`, `rubber`, `stone`, `cartoon` (plus automatic two-material blending on impact).
- **Physical Mapping**:
  - `force` → perceptual volume/loudness
  - `size` → inverse log-power pitch (smaller objects sound higher, larger objects deeper)
  - `material` → modal ratios, damping, `metalness`, surface `roughness`, `elasticity`
- **4 Style Presets + 12 Named Presets**: `satisfying`, `musical`, `minimalist`, `realistic` + `marimba-drop`, `crystal-chime`, `anvil-clang`, `rubber-bounce`, `comic-boing`, `kinetic-snap`, `magnetic-merge`, `elastic-stretch`, `glass-shatter`, `stone-impact`, `marble-roll`, `chalk-friction`.
- **Pentatonic Scale Quantization**: `majorPentatonic`, `minorPentatonic`, `suspendedPentatonic`, `hirajoshi`, `lydianPentatonic`.
- **Anti-Repetition**: Per-pair/interaction collision cooldowns, polyphony cap, and deterministic seeded micro-variation.
- **Spatial & Mastering**: Real-time `Tone.Panner3D` + `Tone.Reverb` + `Tone.Compressor` + `Tone.Limiter`, and deterministic 48 kHz offline Schroeder reverb + compressor + 16-bit RIFF WAV export + ITU-R BS.1770 acoustic audit.
- **First-Class Bridges**: `RapierSoundBridge` (`@dimforge/rapier3d-compat`), `createSoundTimeline` (`animejs` v4), and `clockwork/src/sfx/geoSound.js`.

---

## Quick Start / Bắt đầu nhanh

```bash
cd geo-sound
npm install

# Interactive 3D Testing Playground (http://127.0.0.1:4174)
npm run dev

# Build TypeScript library (dist/) + Playground bundle (dist-playground/)
npm run build

# Run full test suite (materials, interactions, Rapier 3D, Anime.js, WAV)
npm test

# Generate headless 9s offline WAV demo
npm run demo:wav

# Render 30s 1080p @ 60fps 3D showcase video (renders/geo-sound-30s.mp4)
npm run render:30s
```

---

## Programmatic Usage / Ví dụ sử dụng

### 1. Basic Trigger & Offline WAV Export
```ts
import { GeoSoundEngine } from '@clockwork/geo-sound';

const engine = new GeoSoundEngine({
  preset: 'musical',
  scale: 'majorPentatonic',
  rootNote: 'D4',
  quantizePitch: true,
});

await engine.start(); // On browser user gesture

engine.trigger({
  interaction: 'collision',
  material: 'glass',
  secondaryMaterial: 'wood',
  force: 0.8,
  size: 0.35,
  position: { x: -1.5, y: 1.2, z: 0 },
  time: 0.5,
});

const { wav, audit } = engine.renderOffline({ duration: 2.5 });
// audit: { pass: true, peak_dbfs, lufs_i, dc_db, edge_db, clip_runs: 0 }
```

### 2. Rapier.js 3D Physics Auto-Sound
```ts
import RAPIER from '@dimforge/rapier3d-compat';
import { GeoSoundEngine, RapierSoundBridge } from '@clockwork/geo-sound';

await RAPIER.init();
const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
const engine = new GeoSoundEngine({ preset: 'satisfying' });
const bridge = new RapierSoundBridge(RAPIER, world, engine);

bridge.registerBody(sphereBody, {
  id: 'glass_orb',
  material: 'glass',
  size: 0.35,
  breakThreshold: 7.5,
});

// Inside animation / render step:
bridge.step(simTimeSeconds);
```

### 3. Anime.js Timeline Integration
```ts
import { GeoSoundEngine, createSoundTimeline } from '@clockwork/geo-sound';

const engine = new GeoSoundEngine({ preset: 'satisfying' });
const tl = createSoundTimeline(engine, { autoplay: false });

tl.animateWithSound(
  box.scale,
  { x: 1.8, y: 0.6, duration: 400, ease: 'inOutQuad' },
  { interaction: 'stretching', material: 'rubber', size: 0.4, force: 0.8, strain: 1.6 },
  0
);
tl.addGeoSound(450, { interaction: 'snapping', material: 'plastic', size: 0.3, force: 0.9 });
```

### 4. Clockwork Integration
```js
import { geoSfx, renderClockworkGeoAudio } from '../src/sfx/geoSound.js';

geoSfx(tl, { interaction: 'collision', material: 'glass', size: 0.3, force: 0.85 }, 1.2);
const mix = renderClockworkGeoAudio(tl, 10.0, { preset: 'musical' });
```

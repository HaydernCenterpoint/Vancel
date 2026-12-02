# `@clockwork/geo-sound` — Procedural Geometry Sound Engine

A standalone, reusable TypeScript audio synthesis engine that generates physics-driven, musical, and tactile geometry sound effects **100% procedurally** (zero external audio files), built on **Three.js**, **Rapier.js**, **Tone.js**, **`@audio/synth-modal`**, **`collision-synth`**, **`ZzFX`**, and **Anime.js v5**.

Designed for both **real-time browser playback** (Tone.js 3D spatial panner, reverb, compressor, and limiter) and **deterministic 48 kHz offline WAV rendering** for video production pipelines.

---

## Features

- **Zero External Audio Files**: Synthesizes everything from physical modal resonator banks (`src/physical/modal.ts`, `@audio/synth-modal`), metallic harmonic falloff (`collision-synth`), aerodynamic/noise exciters (`src/physical/aero.ts`, `excite.ts`), textured foley (`src/physical/foley.ts`), elastic/retro oscillators (`ZzFX`), and room reflections (`src/physical/room.ts`).
- **8 Geometric Interactions**: `collision`, `bounce`, `rolling`, `friction`, `breaking`, `merging`, `stretching`, `snapping`.
- **7 Physical Materials**: `wood`, `metal`, `glass`, `plastic`, `rubber`, `stone`, `cartoon` (plus automatic two-material spectral blending on impact).
- **Physical Mapping**:
  - `force` &rarr; perceptual loudness and modal brightness
  - `size` &rarr; inverse log-power fundamental pitch (smaller bodies resonate higher, larger bodies deeper)
  - `material` &rarr; modal ratios, internal damping, `metalness`, surface `roughness`, `elasticity`
- **4 Style Presets + 12 Named Presets**: `satisfying`, `musical`, `minimalist`, `realistic` + `marimba-drop`, `crystal-chime`, `anvil-clang`, `rubber-bounce`, `comic-boing`, `kinetic-snap`, `magnetic-merge`, `elastic-stretch`, `glass-shatter`, `stone-impact`, `marble-roll`, `chalk-friction`.
- **Pentatonic Scale Quantization**: `majorPentatonic`, `minorPentatonic`, `suspendedPentatonic`, `hirajoshi`, `lydianPentatonic`.
- **Anti-Repetition**: Per-pair/interaction collision cooldowns, polyphony cap, and deterministic seeded micro-variation.
- **Spatial &amp; Mastering**: Real-time `Tone.Panner3D` + `Tone.Reverb` + `Tone.Compressor` + `Tone.Limiter`, alongside deterministic 48 kHz offline room synthesis + mastering compressor + 16-bit RIFF WAV export + ITU-R BS.1770 acoustic audit.
- **First-Class Bridges**: `RapierSoundBridge` (`@dimforge/rapier3d-compat`), `createSoundTimeline` / `staggerWithSound` (`animejs` v5 with `animejs/adapters/three` and `spring()`), and `clockwork/src/sfx/geoSound.js`.

---

## Quick Start

```bash
cd geo-sound
npm install

# Interactive 3D Testing Playground (http://127.0.0.1:4174)
npm run dev

# Build TypeScript library (dist/) + Playground bundle (dist-playground/)
npm run build

# Run full test suite (materials, interactions, Rapier 3D, Anime.js v5, WAV)
npm test

# Generate headless offline WAV demo
npm run demo:wav

# Render 30s 1080p @ 60fps 3D showcase video (renders/geo-sound-30s.mp4)
npm run render:30s
```

---

## Programmatic Usage

### 1. Basic Trigger &amp; Offline WAV Export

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

### 3. Anime.js v5 Timeline Integration

```ts
import { GeoSoundEngine, createSoundTimeline, spring } from '@clockwork/geo-sound';

const engine = new GeoSoundEngine({ preset: 'satisfying' });
const tl = createSoundTimeline(engine, { autoplay: false });

tl.animateWithSound(
  box.scale,
  { x: 1.8, y: 0.6, ease: spring({ stiffness: 240, damping: 16 }) },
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

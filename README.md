<p align="center">
  <a href="assets/vancel-logo.svg">
    <img src="assets/vancel-logo.png" alt="Vancel Logo" width="180" />
  </a>
</p>

<h1 align="center">Vancel</h1>

<p align="center">
  <strong>Deterministic Math &amp; Canvas Animation Engine (Clockwork v5) + Physical-Modeling Procedural Audio Engine (<code>@clockwork/geo-sound</code>)</strong>
</p>

<p align="center">
  <a href="assets/vancel-logo.svg">Vector Logo (SVG)</a> &bull;
  <a href="#demo-english">English Demo Video</a> &bull;
  <a href="clockwork/README.md">Clockwork v5 Docs</a> &bull;
  <a href="geo-sound/README.md">@clockwork/geo-sound Docs</a>
</p>

---

## Demo (English)

**Flagship 1080p @ 60fps Pi Explainer** (`63.01s`, full English narration, word-synced subtitles, `-13.9 LUFS` broadcast-safe physical-modeling SFX &amp; ambience):

[![Why Is Pi Everywhere? — English Demo](demo/images/01-hook-why-pi.jpg)](demo/pi-v5-en-demo.mp4)

- **Watch / Download MP4**: [`demo/pi-v5-en-demo.mp4`](demo/pi-v5-en-demo.mp4) ([direct raw link](https://github.com/HaydernCenterpoint/Vancel/raw/main/demo/pi-v5-en-demo.mp4))
- **Specifications**: `1920x1080`, `60 fps`, `63.01s`, `-13.9 LUFS`, neural English voiceover + word-highlighted subtitles, Clockwork v5 spring physics, and OKLab/OKLCH perceptual color interpolation.

### Preview Stills &amp; Contact Sheets

| Act / Showcase | Preview |
|---|---|
| **01 — Hook: Why Is $\pi$ Everywhere?** (`08.40s`) | ![Hook: Why is Pi everywhere?](demo/images/01-hook-why-pi.jpg) |
| **02 — Monte Carlo Probability** (`21.00s`) | ![Monte Carlo dart convergence](demo/images/02-monte-carlo.jpg) |
| **03 — Archimedes $N=96$ Polygon Squeeze** (`33.60s`) | ![Archimedes N=96 inscribed/circumscribed bounds](demo/images/03-archimedes-n96.jpg) |
| **04 — Harmonic Spring Oscillation &amp; Euler** (`46.20s`) | ![Spring oscillation & Euler identity](demo/images/04-spring-oscillation.jpg) |
| **05 — 3D Rotational Symmetry Finale** (`58.79s`) | ![3D rotational symmetry finale](demo/images/05-3d-symmetry-finale.jpg) |
| **Pi v5 Contact Sheet (16 frames)** | ![Pi v5 contact sheet](demo/images/pi-v5-en-contact-sheet.jpg) |
| **Clockwork v5 Feature Showcase** | ![Clockwork v5 showcase sheet](demo/images/clockwork-v5-showcase-sheet.jpg) |
| **SoundForge v2 60s Physical Audio Demo** | ![SoundForge v2 demo sheet](demo/images/sound-v2-demo-sheet.jpg) |

---

## Repository Structure

```text
Vancel/
├── assets/        # Vancel brand emblem (vancel-logo.png & vancel-logo.svg)
├── clockwork/     # Zero-build ES-module 2D/3D canvas animation engine + SoundForge v3 physical SFX
├── geo-sound/     # TypeScript procedural geometry sound engine (Three.js + Rapier.js + Anime.js v5 + Tone.js)
├── demo/          # Flagship English demo video (pi-v5-en-demo.mp4) and preview images
├── package.json   # Root workspace scripts
└── .gitignore
```

Both packages live as sibling directories because `clockwork` imports compiled `@clockwork/geo-sound` modules directly from `../geo-sound/dist/` and serves `/geo-sound/` in its dev server.

### What's Inside

- **`clockwork/` (Clockwork v5 + SoundForge v3)**
  - **Engine Architecture**: `Spring` solver (`SPRING_PRESETS`, velocity/duration-driven springs), `Color` (`oklab` / `oklch` perceptual color mixing &amp; multi-stop gradients), `Stagger` (grid/index/random stagger distributions), `Adapter` (universal target property &amp; Three.js/canvas adapters), deterministic `Timeline`, `Camera`, `Mobject`, 2-bone IK `Stickman`, and kinetic `effects/text.js`.
  - **SoundForge v3 (`clockwork/src/sfx/`)**: Pure-JS 48 kHz physical-modeling synthesizer, `SoundBank`, `BeatGrid`, `ProceduralTrack`, generative-melody `AmbientPad` v3, multi-track `Mixer` with built-in lookahead limiter mastering to `-13.5 LUFS` / TP `-1.0 dBTP`, anti-repetition cue variation, 27 tactile presets, and ITU-R BS.1770 acoustic QA including loudness-range & true-peak measurement plus median-channel signature gates (`tests/sfx.test.mjs`, `tests/median-signature.test.mjs`). Proof render: `node clockwork/scripts/render-median-demo.mjs`.
  - **New in v1.1**: `mobject/Morph.js` 3Blue1Brown-style shape morphing (arc-length resampling + minimal-displacement ring alignment) and `drawOdometer` rolling mechanical digit counter in `effects/text.js`.
  - **Scenes (`clockwork/scenes/`)**: Includes `pi-v5-en.js`, `pi-median-en.js`, `clockwork-v5-showcase.js`, `sound-v2-demo-60s.js`, `stickman-showcase-20s.js`, `demo-showcase.js`, and `zero-factorial.js`.
- **`geo-sound/` (`@clockwork/geo-sound`)**
  - Physical modal &amp; aero/foley synthesis (`src/physical/*`), `collision-synth` metallic spectra, `ZzFX`, 8 geometric interactions, 7 physical materials, pentatonic pitch quantization, real-time `Tone.js` 3D spatial audio, and offline 48 kHz WAV export.
  - First-class `RapierSoundBridge` and `Anime.js v5` bridge (`src/integrations/animeBridge.ts` using `animejs/adapters/three` and `spring()`).

---

## Quick Start

> **Note on `geo-sound/dist/`**: Build outputs are gitignored. Build `geo-sound` once before running `clockwork` scenes or tests that import `@clockwork/geo-sound`.

```bash
# 1. Install @clockwork/geo-sound dependencies and build dist/
npm run setup

# 2. Run both test suites (geo-sound + clockwork)
npm test

# 3. Launch Clockwork Studio HUD (http://127.0.0.1:4173)
npm run dev:clockwork

# 4. Launch Geo-Sound 3D Playground (http://127.0.0.1:4174)
npm run dev:geo-sound
```

### Video Rendering &amp; Voiceover Regeneration

To render scenes in `clockwork/scenes/` into 1080p60 MP4s or 4x4 visual QA contact sheets:

- **Prerequisites**: Node.js 20+, Google Chrome (or Chromium), `ffmpeg`, and `puppeteer-core` accessible to `clockwork/scripts/render.mjs`.
- **Optional English Neural VO**: Generated `clockwork/assets/vo/*.wav` files are excluded from git; regenerate them before rendering narrated Pi scenes using Python + `edge-tts`:
  ```bash
  python clockwork/scripts/build-pi-v5-vo.py
  node clockwork/scripts/render.mjs --scene=pi-v5-en --fps=60
  ```

# Clockwork v5 + SoundForge v3 Studio

**Clockwork** is a deterministic, zero-build ES-module 2D/3D math &amp; stickman motion engine paired with **SoundForge v3**, a pure-JS 48 kHz physical-modeling SFX synthesizer, generative melodic bed composer, and broadcast-safe mastering pipeline calibrated to the YouTube-education reference (`-13.5 LUFS` integrated, true peak `<= -1.0 dBTP`).

---

## Architecture

```text
clockwork/
├── index.html                  # Studio preview shell + ?render=1 headless export hook
├── sound-lab.html              # Interactive SoundForge v2 audition & waveform lab
├── package.json                # dev, sfx, render, test scripts
├── scenes/
│   ├── pi-v5-en.js             # 63s English Pi explainer built on Clockwork v5
│   ├── pi-median-en.js         # 175s Median-style full-English Pi explainer
│   ├── clockwork-v5-showcase.js# Clockwork v5 Spring/OKLab/Stagger/Adapter showcase
│   ├── sound-v2-demo-60s.js    # 60s SoundForge v2 physical audio showcase
│   ├── stickman-showcase-20s.js# 2-bone IK Stickman & prop physics demo
│   ├── demo-showcase.js        # 18s (1080f @ 60fps) 3-act showcase
│   └── zero-factorial.js       # 12s kinetic 0! = 1 intro
├── src/
│   ├── Clock.js / Camera.js / Layer.js / Timeline.js / Player.js
│   ├── Spring.js               # Analytical & velocity-preserving spring solver + SPRING_PRESETS
│   ├── Color.js                # OKLab / OKLCH perceptual mixing & multi-stop gradients
│   ├── Stagger.js              # Deterministic index, grid, and seeded random staggers
│   ├── Adapter.js              # Target property & coordinate/Three.js adapters
│   ├── Hud.js                  # Interactive transport, bezier inspector, SFX meter
│   ├── palette.js              # Median Obsidian palette & typography tokens
│   ├── effects/                # text.js (typing, reel, math, drawOdometer), hammer.js (smear)
│   ├── mobject/                # Mobject.js, Morph.js (shape transform), Shapes.js, Graph.js, Cube3D.js
│   ├── stickman/               # brush.js (safe bentPath), Stickman.js (2-bone IK), props.js, vfx.js
│   ├── layers/                 # AudioLayer.js, SubtitleLayer.js
│   └── sfx/                    # dsp.js, recipes.js, geoSound.js, SoundBank.js, BeatGrid.js,
│                               # ProceduralTrack.js, AmbientPad.js, Mixer.js
├── scripts/
│   ├── dev-server.mjs          # Zero-dep static HTTP server (127.0.0.1:4173) + /geo-sound mount
│   ├── render.mjs              # Headless Chrome -> JPEG pipe -> FFmpeg MP4 / 4x4 sheet
│   ├── generate-sfx-pack.mjs   # Renders SFX presets + variations + manifest.json
│   ├── render-median-demo.mjs  # 40s median-signature proof soundtrack + acoustic report
│   ├── sound-lab.mjs           # SoundForge v2 benchmark & lab CLI
│   ├── build-pi-v5-vo.py       # Optional Edge-TTS neural voiceover builder for pi-v5-en
│   ├── build-pi-median-vo.py   # Optional Edge-TTS neural voiceover builder for pi-median-en
│   └── import-earshot.py       # Optional Earshot Python bridge
└── tests/
    ├── engine.test.mjs         # Timeline, Spring, OKLab/OKLCH, Stagger, Adapter, Morph, Odometer, Stickman tests
    ├── sfx.test.mjs            # ITU-R BS.1770 acoustic QA & SoundForge synthesis tests
    └── median-signature.test.mjs # Median-channel loudness/coverage/density QA gates
```

---

## Quick Start

> Run `npm run setup` at the repository root (or build `../geo-sound`) first so `../geo-sound/dist/` exists for `sfx` / `geoSound.js` imports.

```bash
cd clockwork

# 1. Start interactive Studio HUD (http://127.0.0.1:4173)
npm run dev

# 2. Run unit & acoustic QA tests
npm test

# 3. Generate standalone SoundForge WAV pack & manifest.json
npm run sfx

# 4. Render 4x4 visual QA contact sheet (snapshots/pi-v5-en_sheet.jpg)
node scripts/render.mjs --scene=pi-v5-en --sheet

# 5. Render deterministic 1920x1080 @ 60fps MP4 with -14 LUFS audio
node scripts/render.mjs --scene=pi-v5-en --fps=60
```

### Keyboard Shortcuts (Studio HUD)
- `Space`: Play / Pause
- `ArrowLeft` / `ArrowRight`: Step 1 frame backward / forward
- Drag timeline scrub bar: Random-access deterministic `player.seek(t)`
- Drag P1 / P2 handles in the Ease Curve Inspector: Live `cubic-bezier(x1, y1, x2, y2)` preview

---

## Scene API

Every scene module exports `meta` and a default builder function `scene(player, { t0 = 0 } = {})`:

```js
import { createTimeline, createSpring, sfx, PALETTE } from '../src/index.js';

export const meta = {
  id: 'my-scene',
  title: 'My Math Scene',
  duration: 10.0,
  fps: 60,
};

export default function myScene(player, { t0 = 0 } = {}) {
  const state = { progress: 0, angle: 0 };
  const tl = createTimeline({ t0 });
  const popSpring = createSpring({ stiffness: 260, damping: 18 });

  tl.to(state, { progress: 1, duration: 0.8, ease: popSpring }, 0.5);
  sfx(tl, 'whoosh', 1.2, { align: 'apex', dur: 0.35 });
  sfx(tl, 'hammer-hit', 1.2, { volume: 0.9 });

  player.bindTimeline(tl, t0);
  player.add({
    zIndex: 1,
    render(ctx, t) {
      // Pure deterministic render from state / t (ctx is null in Node!)
      if (!ctx) return;
      // Draw with PALETTE, Shapes, Graph, Cube3D, Stickman...
    },
  });
}
```

**Note:** Keep scene files pure ES modules (no `node:fs`) and guard Canvas drawing so `player.renderAt(t)` and cue collection also run cleanly in Node with `canvas = null`.

---

## SoundForge Physical Presets

All presets synthesize at **48 kHz stereo** with physical modal/aerodynamic modeling backed by `@clockwork/geo-sound`, zero static white-noise hiss, zero DC offset (`dc_db <= -40`), click-free edges (`edge_db <= -40`), and peak ceiling (`<= -1.0 dBFS`):

| Family | Presets |
|---|---|
| **Tactile &amp; UI** | `key-tap`, `tick`, `clock-tick`, `snap`, `reel-click`, `pop`, `pop-soft`, `place-soft`, `bubble-rise` |
| **Motion &amp; Impact** | `whoosh` (`apex`), `whoosh-big` (`apex`), `swish`, `hammer-hit`, `strike-slash` |
| **Drawing &amp; Rig** | `draw-stroke`, `step`, `jump`, `land`, `chalk-write`, `erase-rub`, `paper-slide` |
| **Musical &amp; Emphasis** | `chime` (`note`/`pitch`), `chord-reveal` (`note`), `sub-drop`, `riser`, `error-buzz`, `swell-emphasis` (`apex`) |

Repeated unnamed cues automatically rotate physical-take variation seeds (anti-repetition round-robin), so a stream of `pop`s never plays the exact same take twice. Pin a take explicitly with `seed` to opt out.

Use `align: 'apex'` on `whoosh`, `whoosh-big`, `riser`, or `swell-emphasis` so peak acoustic energy lands on the exact visual impact timestamp `at`:

```js
sfx(tl, 'whoosh', 2.4, { align: 'apex', dur: 0.4 });
sfx(tl, 'hammer-hit', 2.4);
```

---

## SoundForge v3: Median-Calibrated Mastering & Melodic Beds

`mixVoiceoverMaster({ ..., targetLufs: -13.5 })` masters the bus to the YouTube-education loudness reference with a built-in pure-JS lookahead limiter (5 ms sliding-window minimum, slow release, hard per-sample safety, 0.35 dB inter-sample margin) — no ffmpeg/sox needed. The acoustic audit (`measureAndAudit`) now also reports `lra_lu` (BS.1770-4 Annex 1 loudness range) and `tp_dbfs` (4x-oversampled true peak); `masterToLufs` iterates gain + limiting until integrated loudness lands within 0.1 LU of target.

`renderAmbientPad({ ..., melody: true })` (default) layers a generative melodic line over the chord drone: sparse felt-glass bell phrases in the key scale, humanized timing jitter, stepwise random-walk motion resolving onto the current chord root — the beatless, deep-sub-bass + sparse-melody signature of top math-explainer channels. `melody: false` reproduces the v2 behavior exactly.

`tests/median-signature.test.mjs` codifies the reference signature measured from the `@median-lab` channel as QA gates: integrated loudness `-13.5 ± 0.4 LUFS`, true peak `<= -0.9 dBTP`, tight loudness range, `>= 90%` audio coverage, `>= 30` tactile events/minute, and `>= 15 dB` narration-to-bed separation. `node scripts/render-median-demo.mjs` renders a 40 s proof soundtrack (`demo/median-signature-demo.wav`) and prints its measured signature next to the reference numbers.

---

## Earshot Bridge (`import-earshot.py`)

Optional Python bridge to render curated Earshot catalog sounds into `assets/sfx/earshot/` and merge metadata into `assets/sfx/manifest.json`:

```bash
python scripts/import-earshot.py --ids typing_key/crisp whoosh_fast/crisp --dry-run
python scripts/import-earshot.py --ids typing_key/crisp whoosh_fast/crisp
```

---

## Excalidraw &rarr; Code &rarr; Hand-Tune Workflow

1. **Layout &amp; Beat Blocking**: Sketch key compositions, negative space (85–92% obsidian `#080808` void), and act transitions (`0! = 1` &rarr; Monte Carlo convergence &rarr; Archimedes squeeze &rarr; harmonic spring &amp; rotation).
2. **Deterministic Clockwork Scene**: Translate beats into `createTimeline({ t0 })` + `Spring` / `Color.mix` / `Shapes` / `Graph` / `Cube3D` / `Stickman` + `sfx(tl, ...)` cues + `SubtitleLayer`.
3. **Hand-Tune &amp; QA**:
   - Run `npm run dev` to tweak `cubic-bezier(...)` curves live in the Ease Curve Inspector, step frame-by-frame (`ArrowLeft`/`ArrowRight`), and inspect the SFX waveform pill.
   - Run `node scripts/render.mjs --scene=<id> --sheet` to visually inspect 16 evenly spaced frames in `snapshots/<id>_sheet.jpg` before final 60fps MP4 export.

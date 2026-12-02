# Clockwork + SoundForge Studio

**Clockwork** is a deterministic, zero-build ES-module 2D/3D math & stickman motion engine paired with **SoundForge**, a pure-JS 48 kHz physical-modeling SFX synthesizer & broadcast-safe (`-14.0 LUFS`) mastering pipeline.

**Clockwork** là engine hoạt hình toán học & stickman 2D/3D xác định (deterministic) chạy trực tiếp bằng ES modules (không cần bundler), đi kèm **SoundForge** — bộ tổng hợp SFX mô phỏng vật lý 48 kHz thuần JS và pipeline master chuẩn phát sóng (`-14.0 LUFS`).

---

## Architecture / Kiến trúc

```
clockwork/
├── index.html                  # Studio preview shell + ?render=1 headless export hook
├── package.json                # dev, sfx, render, test scripts
├── scenes/
│   ├── demo-showcase.js        # 18s (1080f @ 60fps) 3-act showcase
│   └── zero-factorial.js       # 12s kinetic 0! = 1 intro
├── src/
│   ├── Clock.js / Camera.js / Layer.js / Timeline.js / Player.js
│   ├── Hud.js                  # Interactive transport, bezier inspector, SFX meter
│   ├── palette.js              # Median Obsidian palette & typography tokens
│   ├── effects/                # text.js (typing, reel, math), hammer.js (smear)
│   ├── mobject/                # Mobject.js, Shapes.js, Graph.js, Cube3D.js
│   ├── stickman/               # brush.js (safe bentPath), Stickman.js (2-bone IK)
│   ├── layers/                 # AudioLayer.js, SubtitleLayer.js
│   └── sfx/                    # dsp.js, recipes.js (21 presets), SoundBank.js, Mixer.js
├── scripts/
│   ├── dev-server.mjs          # Zero-dep static HTTP server (127.0.0.1:4173)
│   ├── render.mjs              # Headless Chrome -> JPEG pipe -> FFmpeg MP4 / 4x4 sheet
│   ├── generate-sfx-pack.mjs   # Renders 21 SFX presets + variations + manifest.json
│   └── import-earshot.py       # Optional Earshot Python bridge
└── tests/
    ├── engine.test.mjs
    └── sfx.test.mjs
```

---

## Quick Start / Bắt đầu nhanh

```bash
cd clockwork

# 1. Start interactive Studio HUD (http://127.0.0.1:4173)
npm run dev

# 2. Run unit & acoustic QA tests
npm test

# 3. Generate standalone SoundForge WAV pack & manifest.json
npm run sfx

# 4. Render 4x4 visual QA contact sheet (snapshots/demo-showcase_sheet.jpg)
node scripts/render.mjs --scene=demo-showcase --sheet

# 5. Render deterministic 1920x1080 @ 60fps MP4 with -14 LUFS audio
npm run render
# or: node scripts/render.mjs --scene=zero-factorial --fps=60 --out=renders/zero-factorial.mp4
```

### Keyboard Shortcuts (Studio HUD)
- `Space`: Play / Pause
- `ArrowLeft` / `ArrowRight`: Step 1 frame backward / forward
- Drag timeline scrub bar: Random-access deterministic `player.seek(t)`
- Drag P1 / P2 handles in Ease Curve Inspector: Live `cubic-bezier(x1, y1, x2, y2)` preview

---

## Scene API / API tạo Scene

Every scene module exports `meta` and a default builder function `scene(player, { t0 = 0 } = {})`:

```js
import { createTimeline, sfx, SubtitleLayer, PALETTE } from '../src/index.js';

export const meta = {
  id: 'my-scene',
  title: 'My Math Scene',
  duration: 10.0,
  fps: 60,
};

export default function myScene(player, { t0 = 0 } = {}) {
  const state = { progress: 0, angle: 0 };
  const tl = createTimeline({ t0 });

  tl.to(state, { progress: 1, duration: 0.8, ease: 'power3.out' }, 0.5);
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

**Important / Lưu ý:** Keep scene files pure ES modules (no `node:fs`) and guard Canvas drawing so `player.renderAt(t)` or cue collection also runs cleanly in Node with `canvas = null`.

---

## SoundForge 21 Presets

All presets synthesize at **48 kHz stereo** with physical modeling, zero static white-noise hiss, zero DC offset (`dc_db <= -40`), click-free edges (`edge_db <= -40`), and peak ceiling (`<= -1.0 dBFS`):

| Family | Presets |
|---|---|
| **Tactile & UI** | `key-tap`, `tick`, `clock-tick`, `snap`, `reel-click`, `pop`, `pop-soft` |
| **Motion & Impact** | `whoosh` (`apex`), `whoosh-big` (`apex`), `swish`, `hammer-hit`, `strike-slash` |
| **Drawing & Rig** | `draw-stroke`, `step`, `jump`, `land` |
| **Musical & Emphasis** | `chime` (`note`/`pitch`), `chord-reveal` (`note`), `sub-drop`, `riser`, `error-buzz` |

Use `align: 'apex'` on `whoosh` / `whoosh-big` / `riser` so the peak energy lands at the exact impact timestamp `at`:

```js
sfx(tl, 'whoosh', 2.4, { align: 'apex', dur: 0.4 });
sfx(tl, 'hammer-hit', 2.4);
```

---

## Earshot Bridge (`import-earshot.py`)

Optional Python bridge to render curated Earshot catalog sounds into `assets/sfx/earshot/` and merge metadata into `assets/sfx/manifest.json`:

```bash
python scripts/import-earshot.py --ids typing_key/crisp whoosh_fast/crisp --dry-run
python scripts/import-earshot.py --ids typing_key/crisp whoosh_fast/crisp
```

---

## Excalidraw -> Code -> Hand-tune Workflow / Quy trình thiết kế

1. **Excalidraw (Layout & Beat Blocking)**: Sketch key compositions, negative space (85–92% obsidian `#080808` void), and act transitions (`0! = 1` -> `(x²)' = 2x` -> `(x³)' = 3x²` -> Stickman tangent).
2. **Code (Deterministic Clockwork Scene)**: Translate beats into `createTimeline({ t0 })` + `Shapes` / `Graph` / `Cube3D` / `Stickman` + `sfx(tl, ...)` cues + `SubtitleLayer`.
3. **Hand-tune (Studio HUD + Contact Sheet QA)**:
   - Run `npm run dev` and tweak `cubic-bezier(...)` curves live in the Ease Curve Inspector, step frame-by-frame (`ArrowLeft`/`ArrowRight`), and watch the SFX waveform pill.
   - Run `node scripts/render.mjs --scene=<id> --sheet` to visually inspect 16 evenly spaced frames in `snapshots/<id>_sheet.jpg` before final 60fps MP4 export.

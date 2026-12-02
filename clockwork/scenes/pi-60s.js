import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import {
  FONT_MATH,
  FONT_MONO,
  FONT_SANS,
  drawTyped,
  flash,
  glyph,
  strikeThrough,
} from '../src/effects/text.js';
import { drawHammer, hammer } from '../src/effects/hammer.js';
import {
  drawArc,
  drawArrow,
  drawChapterCard,
  drawCircle,
  drawDimensionBracket,
  drawLine,
  drawPolygon,
  drawRect,
  drawSpotlight,
} from '../src/mobject/Shapes.js';
import { Axes2D } from '../src/mobject/Graph.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';

export const meta = {
  id: 'pi-60s',
  title: '60s Explainer — Bí Mật Số π',
  duration: 60.0,
  fps: 60,
};

const PI_DIGITS = '3.141592653589793238462643383279502884197169399375105820974944';
const PI_FIRST_TEN = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3];

function buildMonteCarloDarts(count = 240, seed = 314159) {
  const rng = mulberry32(seed);
  const darts = [];
  let insideCount = 0;
  for (let i = 0; i < count; i++) {
    const dx = rng() * 2 - 1;
    const dy = rng() * 2 - 1;
    const inside = dx * dx + dy * dy <= 1.0;
    if (inside) insideCount++;
    const piEst = (4 * insideCount) / (i + 1);
    const tDrop = 32.55 + (i / Math.max(1, count - 1)) * 8.2;
    darts.push({ i, dx, dy, inside, insideCount, piEst, tDrop });
  }
  return darts;
}

function drawPolygonVertexPoints(cx, cy, r, sides, circumscribed = false) {
  const pts = [];
  const rad = circumscribed ? r / Math.cos(Math.PI / sides) : r;
  const rotOffset = -Math.PI / 2 + (circumscribed ? Math.PI / sides : 0);
  for (let i = 0; i < sides; i++) {
    const a = rotOffset + (i / sides) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
    });
  }
  return pts;
}

export default function pi60s(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const cam = player.camera;
  const darts = buildMonteCarloDarts(240, 314159);

  const st = {
    // Act 1: Hook (0s - 8s)
    act1Alpha: 1,
    typedCount: 0,
    hookMode: 0,
    hammer: 0,
    resolved: 0,
    hookY: 470,
    hookScale: 1,
    wrongAlpha: 0,
    strikeP: 0,
    heroStickAlpha: 0,
    heroStickX: 430,
    chapterAlpha: 0,
    chapterP: 0,

    // Act 2: Unrolling Circle (8s - 19s)
    act2Alpha: 0,
    circleDrawP: 0,
    diamP: 0,
    rulerP: 0,
    rollT: 0,
    pusherAlpha: 0,
    formulaCardAlpha: 0,
    scalePulseAlpha: 0,

    // Act 3: Archimedes (19s - 31s)
    act3Alpha: 0,
    archCircleP: 0,
    polyStage: 0, // 0..4 => n = 6, 12, 24, 48, 96
    polyRevealP: 0,
    archPanelAlpha: 0,
    archJumpP: 0,

    // Act 4: Monte Carlo (31s - 43s)
    act4Alpha: 0,
    mcBoardP: 0,
    mcAxesP: 0,
    mcStickAlpha: 0,

    // Act 5: Area S = pi r^2 (43s - 52s)
    act5Alpha: 0,
    sliceP: 0,
    unfoldP: 0, // 0: circle -> 0.45: split halves -> 1.0: interlocked rectangle
    bracketAreaP: 0,
    areaFormulaAlpha: 0,

    // Act 6: Digits & Finale (52s - 60s)
    act6Alpha: 0,
    spiralP: 0,
    activeDigitIdx: -1,
    pillsAlpha: 0,
    pill1: 0,
    pill2: 0,
    pill3: 0,
    finaleAlpha: 0,
    finaleJumpP: 0,
  };

  // =========================================================================
  // ACT 1 (0.00s - 8.00s): Kinetic Hook "π = ?" + Myth Refutation + Hammer
  // =========================================================================
  const heroPrompt = 'π = ?';
  [
    [1, 0.25],
    [2, 0.48],
    [4, 0.76],
    [5, 1.06],
  ].forEach(([chars, at], i) => {
    tl.set(st, { typedCount: chars }, at);
    sfx(tl, 'key-tap', at, { volume: 0.56, seed: i + 1 });
  });

  const heroStick = new Stickman({ x: 430, y: 745, scale: 1.05, facing: 1, profile: 'white' });
  tl.to(st, { heroStickAlpha: 1, duration: 0.30, ease: 'power2.out' }, 0.40);
  tl.to(st, { heroStickX: 605, duration: 1.25, ease: 'power1.out' }, 0.42);
  for (const ev of heroStick.getFootContactEvents(0, 1.2, 1.25)) {
    sfx(tl, 'step', 0.42 + ev.t, { volume: 0.42 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }

  tl.to(st, { wrongAlpha: 1, duration: 0.30, ease: 'back.out(2)' }, 2.00);
  sfx(tl, 'pop-soft', 2.02, { volume: 0.62, seed: 3 });

  tl.to(st, { strikeP: 1, duration: 0.28, ease: 'power3.out' }, 2.75);
  sfx(tl, 'strike-slash', 2.75, { volume: 0.72 });
  sfx(tl, 'error-buzz', 2.82, { volume: 0.32 });
  geoCue(
    tl,
    {
      interaction: 'breaking',
      material: 'glass',
      preset: 'satisfying',
      force: 0.48,
      size: 0.42,
      position: { x: 0.4, y: 0.2, z: 0 },
    },
    2.78
  );

  tl.set(st, { hookMode: 1 }, 3.35);
  sfx(tl, 'whoosh', 3.92, { align: 'apex', dur: 0.45, volume: 0.78 });
  hammer(tl, st, { at: 3.92, back: -18, hit: 38, key: 'hammer' });
  tl.set(st, { resolved: 1 }, 3.92);
  sfx(tl, 'hammer-hit', 3.92, { volume: 0.88 });
  sfx(tl, 'pop', 3.96, { volume: 0.58, seed: 2 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'metal',
      secondaryMaterial: 'stone',
      preset: 'satisfying',
      force: 0.88,
      size: 0.9,
      position: { x: 0, y: 0, z: 0 },
    },
    3.92
  );
  cam.shake({ intensity: 12, duration: 0.26, freq: 42, at: t0 + 3.92 });

  tl.to(st, { hookY: 220, hookScale: 0.74, wrongAlpha: 0, heroStickAlpha: 0, duration: 0.58, ease: 'power3.out' }, 4.55);
  sfx(tl, 'swish', 4.58, { volume: 0.48 });

  tl.to(st, { chapterAlpha: 1, chapterP: 1, duration: 0.45, ease: 'power2.out' }, 5.15);
  sfx(tl, 'chord-reveal', 5.18, { note: 'D3', volume: 0.68 });
  geoCue(
    tl,
    {
      interaction: 'snapping',
      material: 'glass',
      preset: 'musical',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.52,
      size: 0.35,
      position: { x: 0, y: 0, z: 0 },
    },
    5.22
  );

  tl.to(st, { act1Alpha: 0, chapterAlpha: 0, duration: 0.45, ease: 'power2.out' }, 7.45);

  // =========================================================================
  // ACT 2 (8.00s - 19.00s): Unrolling the Unit Circle (C = π × d)
  // =========================================================================
  tl.to(st, { act2Alpha: 1, circleDrawP: 1, duration: 0.85, ease: 'power2.out' }, 8.00);
  sfx(tl, 'draw-stroke', 8.05, { dur: 0.70, volume: 0.58 });
  geoCue(
    tl,
    {
      interaction: 'snapping',
      material: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.45,
      size: 0.55,
      position: { x: -3.2, y: 0, z: 0 },
    },
    8.75
  );

  tl.to(st, { diamP: 1, rulerP: 1, duration: 0.75, ease: 'power2.out' }, 9.20);
  sfx(tl, 'tick', 9.25, { volume: 0.52, seed: 1 });
  sfx(tl, 'tick', 9.58, { volume: 0.52, seed: 2 });

  tl.to(st, { pusherAlpha: 1, duration: 0.32, ease: 'power2.out' }, 10.35);
  sfx(tl, 'pop-soft', 10.38, { volume: 0.48, seed: 7 });

  // Roll one full circumference (11.20s -> 15.60s): 4.40s smooth roll
  const rollStart = 11.20;
  const rollDur = 4.40;
  tl.to(st, { rollT: 1, duration: rollDur, ease: 'power1.inOut' }, rollStart);

  // Rolling wood texture (spaced at >= 0.34s so zero buzz) + subtle rubber stretch
  for (let i = 0; i < 12; i++) {
    const u = i / 11;
    const at = rollStart + 0.12 + u * (rollDur - 0.35);
    const panPos = lerp(-4.2, 4.2, u);
    geoCue(
      tl,
      {
        interaction: 'rolling',
        material: 'wood',
        preset: 'realistic',
        quantize: false,
        force: 0.14 + 0.05 * Math.sin(u * Math.PI),
        size: 0.62,
        velocity: 2.2,
        position: { x: panPos, y: 0, z: 0 },
      },
      at
    );
  }
  geoCue(
    tl,
    {
      interaction: 'stretching',
      material: 'rubber',
      preset: 'satisfying',
      force: 0.32,
      size: 0.48,
      position: { x: -1.5, y: 0, z: 0 },
    },
    rollStart + 0.35
  );

  // Ruler integer milestone ticks at d = 1, 2, 3 and golden hit at π
  [1 / Math.PI, 2 / Math.PI, 3 / Math.PI].forEach((frac, idx) => {
    // inverse approximation for power1.inOut progress curve
    const tApprox = rollStart + frac * rollDur;
    const xPos = lerp(-3.6, 3.6, frac);
    sfx(tl, 'clock-tick', tApprox, { volume: 0.56, seed: idx + 1 });
    geoCue(
      tl,
      {
        interaction: 'snapping',
        material: 'metal',
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: 0.48 + idx * 0.06,
        size: 0.45 - idx * 0.06,
        position: { x: xPos, y: 0, z: 0 },
      },
      tApprox
    );
  });

  // Landing on π!
  sfx(tl, 'chime', rollStart + rollDur, { note: 'A5', volume: 0.64 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'glass',
      preset: 'satisfying',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.72,
      size: 0.32,
      position: { x: 3.4, y: 0.3, z: 0 },
    },
    rollStart + rollDur
  );

  tl.to(st, { formulaCardAlpha: 1, scalePulseAlpha: 1, duration: 0.50, ease: 'back.out(1.6)' }, 15.85);
  sfx(tl, 'pop', 15.90, { volume: 0.54, seed: 8 });
  // Small circle (high pitch) vs large circle (low pitch) sharing the exact same π ratio
  geoCue(
    tl,
    {
      interaction: 'bounce',
      material: 'glass',
      preset: 'musical',
      quantize: true,
      force: 0.56,
      size: 0.16,
      position: { x: 2.2, y: 0.2, z: 0 },
    },
    16.35
  );
  geoCue(
    tl,
    {
      interaction: 'bounce',
      material: 'glass',
      preset: 'musical',
      quantize: true,
      force: 0.62,
      size: 0.92,
      position: { x: 4.0, y: 0.2, z: 0 },
    },
    17.05
  );

  tl.to(st, { act2Alpha: 0, duration: 0.45, ease: 'power2.out' }, 18.45);

  // =========================================================================
  // ACT 3 (19.00s - 31.00s): Archimedes' Polygon Trap (n = 6 -> 96)
  // =========================================================================
  tl.to(st, { act3Alpha: 1, archCircleP: 1, duration: 0.75, ease: 'power2.out' }, 19.00);
  sfx(tl, 'draw-stroke', 19.04, { dur: 0.60, volume: 0.54 });
  tl.to(st, { archPanelAlpha: 1, duration: 0.45, ease: 'power2.out' }, 19.55);

  const archStages = [
    { at: 20.15, mat: 'stone', size: 0.85, force: 0.54 },
    { at: 22.35, mat: 'wood', size: 0.66, force: 0.58 },
    { at: 24.45, mat: 'plastic', size: 0.50, force: 0.62 },
    { at: 26.45, mat: 'metal', size: 0.36, force: 0.66 },
    { at: 28.25, mat: 'glass', size: 0.24, force: 0.72 },
  ];
  archStages.forEach((sg, idx) => {
    tl.set(st, { polyStage: idx, polyRevealP: 0 }, sg.at);
    tl.to(st, { polyRevealP: 1, duration: 0.72, ease: 'power2.out' }, sg.at + 0.02);
    sfx(tl, idx < 3 ? 'pop' : 'tick', sg.at + 0.03, { volume: 0.52, seed: idx + 11 });
    geoCue(
      tl,
      {
        interaction: 'snapping',
        material: sg.mat,
        preset: 'satisfying',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: sg.force,
        size: sg.size,
        position: { x: -1.8 + idx * 0.45, y: 0.2, z: 0 },
      },
      sg.at + 0.04
    );
  });

  // At n = 96: convergence celebration!
  sfx(tl, 'chord-reveal', 28.90, { note: 'D3', volume: 0.64 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'glass',
      preset: 'musical',
      force: 0.64,
      size: 0.35,
      position: { x: 0, y: 0.4, z: 0 },
    },
    28.92
  );
  tl.to(st, { archJumpP: 1, duration: 0.82, ease: 'none' }, 29.05);
  sfx(tl, 'jump', 29.10, { volume: 0.52 });
  sfx(tl, 'land', 29.68, { volume: 0.54 });

  tl.to(st, { act3Alpha: 0, duration: 0.45, ease: 'power2.out' }, 30.45);

  // =========================================================================
  // ACT 4 (31.00s - 43.00s): Monte Carlo Rain & Pentatonic Geo-Sound Music
  // =========================================================================
  tl.to(st, { act4Alpha: 1, mcBoardP: 1, mcAxesP: 1, duration: 0.75, ease: 'power2.out' }, 31.00);
  tl.to(st, { mcStickAlpha: 1, duration: 0.35, ease: 'power2.out' }, 31.40);
  sfx(tl, 'draw-stroke', 31.05, { dur: 0.65, volume: 0.52 });

  // Trigger musical quantized pentatonic dart hits across stereo field (every 5th dart => 48 hits)
  for (let i = 0; i < darts.length; i += 5) {
    const d = darts[i];
    const dist = Math.hypot(d.dx, d.dy);
    geoCue(
      tl,
      {
        interaction: d.inside ? 'collision' : 'bounce',
        material: d.inside ? (i % 10 === 0 ? 'glass' : 'metal') : (i % 2 === 0 ? 'wood' : 'plastic'),
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: d.inside ? 0.42 : 0.28,
        size: d.inside ? clamp(0.18 + dist * 0.42, 0.16, 0.72) : clamp(0.55 + (dist - 1) * 0.6, 0.52, 1.05),
        position: { x: d.dx * 4.5, y: -d.dy * 1.4, z: 0 },
      },
      d.tDrop
    );
  }

  sfx(tl, 'chime', 41.15, { note: 'D5', volume: 0.62 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'metal',
      preset: 'musical',
      force: 0.56,
      size: 0.42,
      position: { x: 1.5, y: 0.3, z: 0 },
    },
    41.18
  );

  tl.to(st, { act4Alpha: 0, duration: 0.45, ease: 'power2.out' }, 42.45);

  // =========================================================================
  // ACT 5 (43.00s - 52.00s): Geometric Proof of Area S = π r²
  // =========================================================================
  tl.to(st, { act5Alpha: 1, sliceP: 1, duration: 0.85, ease: 'power2.out' }, 43.00);
  sfx(tl, 'draw-stroke', 43.04, { dur: 0.65, volume: 0.52 });
  geoCue(
    tl,
    {
      interaction: 'breaking',
      material: 'plastic',
      preset: 'satisfying',
      force: 0.54,
      size: 0.48,
      position: { x: -2.4, y: 0, z: 0 },
    },
    44.05
  );

  // Wedges unfold & interlock smoothly
  tl.to(st, { unfoldP: 0.45, duration: 1.25, ease: 'power2.inOut' }, 44.35);
  sfx(tl, 'whoosh-big', 45.20, { align: 'apex', dur: 0.58, volume: 0.62 });
  geoCue(
    tl,
    {
      interaction: 'friction',
      material: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.24,
      size: 0.58,
      position: { x: -0.5, y: 0, z: 0 },
    },
    44.55
  );
  geoCue(
    tl,
    {
      interaction: 'stretching',
      material: 'cartoon',
      preset: 'satisfying',
      force: 0.46,
      size: 0.42,
      position: { x: 0.6, y: 0, z: 0 },
    },
    45.25
  );

  tl.to(st, { unfoldP: 1.0, duration: 1.40, ease: 'back.out(1.2)' }, 45.90);
  sfx(tl, 'snap', 47.25, { volume: 0.68 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'glass',
      preset: 'satisfying',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.62,
      size: 0.40,
      position: { x: 1.2, y: 0, z: 0 },
    },
    47.28
  );

  tl.to(st, { bracketAreaP: 1, duration: 0.65, ease: 'power2.out' }, 47.65);
  sfx(tl, 'tick', 47.70, { volume: 0.52, seed: 3 });
  sfx(tl, 'tick', 48.02, { volume: 0.52, seed: 4 });

  tl.to(st, { areaFormulaAlpha: 1, duration: 0.55, ease: 'back.out(1.6)' }, 48.55);
  sfx(tl, 'chord-reveal', 48.60, { note: 'D3', volume: 0.70 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'glass',
      preset: 'musical',
      force: 0.66,
      size: 0.30,
      position: { x: 1.2, y: 0.3, z: 0 },
    },
    48.62
  );

  tl.to(st, { act5Alpha: 0, duration: 0.45, ease: 'power2.out' }, 51.45);

  // =========================================================================
  // ACT 6 (52.00s - 60.00s): Infinite Digits Symphony & Finale
  // =========================================================================
  tl.to(st, { act6Alpha: 1, spiralP: 1, duration: 0.85, ease: 'power2.out' }, 52.00);
  sfx(tl, 'swish', 52.04, { volume: 0.48 });

  // Play the first 10 digits of π as a crystalline minimalist pentatonic melody
  PI_FIRST_TEN.forEach((digit, idx) => {
    const at = 52.35 + idx * 0.28;
    const xPos = lerp(-3.6, 3.6, idx / 9);
    const sizeMapped = clamp(0.95 - digit * 0.085, 0.14, 0.96);
    tl.set(st, { activeDigitIdx: idx }, at);
    geoCue(
      tl,
      {
        interaction: 'collision',
        material: idx % 2 === 0 ? 'glass' : 'metal',
        preset: 'minimalist',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        reverbWet: 0.36,
        force: 0.46 + (idx === 9 ? 0.14 : 0),
        size: sizeMapped,
        position: { x: xPos, y: 0.3, z: 0 },
      },
      at
    );
  });

  tl.to(st, { pillsAlpha: 1, pill1: 1, duration: 0.35, ease: 'back.out(1.7)' }, 54.95);
  sfx(tl, 'pop-soft', 54.98, { volume: 0.56, seed: 1 });
  tl.to(st, { pill2: 1, duration: 0.35, ease: 'back.out(1.7)' }, 55.40);
  sfx(tl, 'pop-soft', 55.43, { volume: 0.56, seed: 2 });
  tl.to(st, { pill3: 1, duration: 0.35, ease: 'back.out(1.7)' }, 55.85);
  sfx(tl, 'pop-soft', 55.88, { volume: 0.56, seed: 3 });

  tl.to(st, { finaleAlpha: 1, duration: 0.65, ease: 'power2.out' }, 56.60);
  tl.to(st, { finaleJumpP: 1, duration: 0.90, ease: 'none' }, 56.80);
  sfx(tl, 'jump', 56.90, { volume: 0.48 });
  sfx(tl, 'land', 57.50, { volume: 0.50 });
  sfx(tl, 'chord-reveal', 56.72, { note: 'D3', volume: 0.72 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'metal',
      preset: 'minimalist',
      reverbWet: 0.40,
      force: 0.64,
      size: 0.34,
      position: { x: 0, y: 0, z: 0 },
    },
    56.75
  );

  // =========================================================================
  // MAIN SCENE RENDER LAYER
  // =========================================================================
  player.add({
    zIndex: 10,
    render(ctx, t) {
      // Subtle radial stage backdrop
      drawSpotlight(ctx, 960, 500, 760, 420, PALETTE.blue, 0.045);

      // ---------------------------------------------------------------------
      // TOP TELEMETRY & ACT HEADER BAR (y = 24..86, zero overlap with content)
      // ---------------------------------------------------------------------
      const acts = [
        { start: 0, end: 8, label: '01 · KHÁI NIỆM π' },
        { start: 8, end: 19, label: '02 · CHU VI & ĐƯỜNG KÍNH' },
        { start: 19, end: 31, label: '03 · ĐA GIÁC ARCHIMEDES' },
        { start: 31, end: 43, label: '04 · CƠN MƯA MONTE CARLO' },
        { start: 43, end: 52, label: '05 · DIỆN TÍCH S = πr²' },
        { start: 52, end: 60, label: '06 · BẢN GIAO HƯỞNG π' },
      ];
      const curAct = acts.find((a) => t >= a.start && t < a.end) || acts[acts.length - 1];

      glyph(ctx, curAct.label, 68, 48, {
        size: 16,
        weight: 700,
        family: FONT_MONO,
        color: PALETTE.blue,
        pill: 'rgba(122, 162, 247, 0.12)',
        pillBorder: 'rgba(122, 162, 247, 0.35)',
        pillPadX: 14,
        pillPadY: 6,
      });

      // Top center progress bar (0..60s)
      drawRect(ctx, 560, 39, 800, 6, { fill: '#1a1d24', stroke: false, radius: 3 });
      drawRect(ctx, 560, 39, 800 * clamp(t / 60, 0, 1), 6, { fill: PALETTE.amber, stroke: false, radius: 3 });
      const secInt = Math.floor(t);
      const secStr = `00:${String(secInt).padStart(2, '0')} / 01:00`;
      glyph(ctx, secStr, 960, 66, {
        size: 14,
        family: FONT_MONO,
        weight: 600,
        color: PALETTE.inkDim,
        align: 'center',
      });

      glyph(ctx, 'CLOCKWORK × @CLOCKWORK/GEO-SOUND', 1852, 48, {
        size: 14,
        weight: 600,
        family: FONT_MONO,
        color: PALETTE.inkDim,
        align: 'right',
        pill: 'rgba(255,255,255,0.04)',
        pillBorder: 'rgba(255,255,255,0.12)',
        pillPadX: 12,
        pillPadY: 5,
      });

      // ---------------------------------------------------------------------
      // ACT 1 LAYER (0 - 8s)
      // ---------------------------------------------------------------------
      if (st.act1Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act1Alpha;

        // Subtle circle watermark behind hook
        drawCircle(ctx, 960, st.hookY - 40, 175 * st.hookScale, {
          stroke: 'rgba(122, 162, 247, 0.14)',
          lineWidth: 2,
          dash: [8, 8],
        });

        if (st.hookMode === 0) {
          drawTyped(ctx, heroPrompt, 960, st.hookY, {
            chars: st.typedCount,
            size: 122,
            weight: 700,
            family: FONT_MATH,
            align: 'center',
            centerFull: true,
            time: t,
            color: PALETTE.ink,
          });
        } else {
          ctx.save();
          ctx.translate(960, st.hookY);
          ctx.scale(st.hookScale, st.hookScale);
          if (st.resolved === 0) {
            glyph(ctx, 'π = ', -16, 0, {
              size: 112,
              weight: 700,
              family: FONT_MATH,
              align: 'right',
              color: PALETTE.ink,
            });
            drawHammer(ctx, '?', 10, 0, st.hammer, {
              size: 112,
              weight: 700,
              family: FONT_MATH,
              color: PALETTE.amber,
              smear: st.hammer * 0.65,
            });
          } else {
            glyph(ctx, 'π  =  3.1415926535...', 0, 0, {
              size: 96,
              weight: 700,
              family: FONT_MATH,
              align: 'center',
              color: PALETTE.amber,
              glow: PALETTE.amber,
              glowBlur: 22,
            });
          }
          ctx.restore();
        }

        if (st.wrongAlpha > 0.01) {
          const wy = 620;
          glyph(ctx, 'Chỉ là 3,14?', 960, wy, {
            size: 42,
            weight: 600,
            color: PALETTE.red,
            align: 'center',
            alpha: st.wrongAlpha,
            pill: 'rgba(224, 108, 117, 0.12)',
            pillBorder: 'rgba(224, 108, 117, 0.45)',
            pillPadX: 24,
            pillPadY: 12,
          });
          if (st.strikeP > 0.01) {
            strikeThrough(ctx, 795, wy - 10, 330, st.strikeP, {
              color: PALETTE.red,
              lineWidth: 5,
              tilt: -18,
              glow: true,
            });
          }
        }

        if (st.heroStickAlpha > 0.01) {
          heroStick.x = st.heroStickX;
          heroStick.opacity = st.heroStickAlpha * st.act1Alpha;
          if (t < 1.67) heroStick.walk(t - 0.42, 1.0);
          else if (t < 3.85) heroStick.think(t);
          else heroStick.pointAt(960, st.hookY);
          heroStick.draw(ctx);
        }

        if (st.chapterAlpha > 0.01) {
          drawChapterCard(ctx, 'CHƯƠNG 01 / BÍ MẬT CỦA HÌNH TRÒN', 'Một hằng số điều khiển mọi vòng tròn', st.chapterP, {
            x: 960,
            y: 525,
            alpha: st.chapterAlpha,
            watermark: 'π',
            watermarkSize: 280,
          });
        }

        flash(ctx, t - 3.92, 0.24, { x: 960, y: 470, radius: 520, color: PALETTE.amber, maxAlpha: 0.25 });
        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 2 LAYER (8 - 19s): Unrolling the Unit Circle (C = π × d)
      // ---------------------------------------------------------------------
      if (st.act2Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act2Alpha;

        const R = 135;
        const D = R * 2; // 270px represents d = 1
        const startX = 430;
        const groundY = 670;
        const angle = st.rollT * Math.PI * 2;
        const cx = startX + st.rollT * Math.PI * D;
        const cy = groundY - R;

        // Baseline & ruler
        const rulerEndX = startX + 3.65 * D;
        drawLine(ctx, startX - 40, groundY, rulerEndX, groundY, {
          stroke: '#3a3f4b',
          lineWidth: 3,
          progress: st.rulerP,
        });

        // Tick marks at 0, 1, 2, 3, 4 (or 3.5) and π
        if (st.rulerP > 0.25) {
          const tickAlpha = smoothstep(0.25, 0.9, st.rulerP);
          [0, 1, 2, 3].forEach((k) => {
            const tx = startX + k * D;
            const passed = cx >= tx - 1;
            drawLine(ctx, tx, groundY - 10, tx, groundY + 14, {
              stroke: passed ? PALETTE.ink : PALETTE.inkDim,
              lineWidth: 2.5,
              alpha: tickAlpha,
            });
            glyph(ctx, String(k), tx, groundY + 42, {
              size: 24,
              weight: 600,
              family: FONT_MONO,
              color: passed ? PALETTE.ink : PALETTE.inkDim,
              align: 'center',
              alpha: tickAlpha,
            });
          });

          const piX = startX + Math.PI * D;
          drawLine(ctx, piX, groundY - 18, piX, groundY + 18, {
            stroke: PALETTE.amber,
            lineWidth: 3.5,
            alpha: tickAlpha,
            glow: PALETTE.amber,
          });
          glyph(ctx, 'π ≈ 3.14159', piX, groundY + 46, {
            size: 26,
            weight: 700,
            family: FONT_MONO,
            color: PALETTE.amber,
            align: 'center',
            alpha: tickAlpha,
            glow: st.rollT > 0.96 ? PALETTE.amber : false,
          });
        }

        // Unrolled circumference ribbon laid flat on ruler (0 -> cx)
        const unrolledLen = cx - startX;
        if (unrolledLen > 2) {
          drawLine(ctx, startX, groundY - 3, cx, groundY - 3, {
            stroke: PALETTE.blue,
            lineWidth: 7,
            glow: PALETTE.blue,
            glowBlur: 12,
          });
        }

        // Rolling wheel & remaining wrapped arc
        drawCircle(ctx, cx, cy, R, {
          fill: 'rgba(122, 162, 247, 0.08)',
          stroke: '#2b3240',
          lineWidth: 2.5,
          progress: st.circleDrawP,
        });

        // Remaining circumference paint still on the wheel
        if (st.circleDrawP >= 0.95) {
          const remFrac = clamp(1 - st.rollT, 0, 1);
          if (remFrac > 0.004) {
            const contactAng = Math.PI / 2;
            const endAng = contactAng - remFrac * Math.PI * 2;
            drawArc(ctx, cx, cy, R, contactAng, endAng, {
              stroke: PALETTE.blue,
              lineWidth: 6.5,
              anticlockwise: true,
              glow: PALETTE.blue,
            });
          }
          // Spoke lines rotating with the wheel so rotation is unmistakable
          for (let s = 0; s < 4; s++) {
            const sa = angle + (s * Math.PI) / 2;
            drawLine(ctx, cx, cy, cx + Math.cos(sa) * (R - 6), cy + Math.sin(sa) * (R - 6), {
              stroke: s === 0 ? PALETTE.amber : 'rgba(242,242,242,0.22)',
              lineWidth: s === 0 ? 3 : 1.5,
            });
          }
          // Center hub dot
          drawCircle(ctx, cx, cy, 6, { fill: PALETTE.ink, stroke: false });
        }

        // Diameter callout above the wheel
        if (st.diamP > 0.02) {
          drawDimensionBracket(ctx, cx - R, cy - R - 26, cx + R, cy - R - 26, 'd = 1', {
            color: PALETTE.amber,
            labelColor: PALETTE.amber,
            offset: 0,
            progress: st.diamP,
            labelGap: 34,
          });
        }

        // Stickman pushing/guiding the wheel from behind
        if (st.pusherAlpha > 0.01) {
          const stPosX = cx - R - 52;
          const helper = new Stickman({ x: stPosX, y: groundY, scale: 0.94, facing: 1, profile: 'white' });
          helper.opacity = st.pusherAlpha * st.act2Alpha;
          if (st.rollT > 0.01 && st.rollT < 0.99) {
            helper.walk(t * 1.15, 0.95);
          } else {
            helper.pointAt(cx, groundY);
          }
          helper.draw(ctx);
        }

        // Formula box & Scale invariance circles (upper right)
        if (st.formulaCardAlpha > 0.01) {
          drawRect(ctx, 560, 170, 560, 128, {
            fill: 'rgba(22, 26, 34, 0.85)',
            stroke: PALETTE.amber,
            lineWidth: 2,
            radius: 16,
            alpha: st.formulaCardAlpha,
          });
          glyph(ctx, 'π  =  C / d  =  3.14159...', 840, 224, {
            size: 38,
            weight: 700,
            family: FONT_MATH,
            color: PALETTE.amber,
            align: 'center',
            alpha: st.formulaCardAlpha,
          });
          glyph(ctx, 'Mọi hình tròn — lớn hay nhỏ — đều giữ nguyên tỉ lệ này', 840, 268, {
            size: 20,
            weight: 500,
            color: PALETTE.inkDim,
            align: 'center',
            alpha: st.formulaCardAlpha,
          });
        }

        if (st.scalePulseAlpha > 0.01) {
          const pSmall = t >= 16.35 ? Math.exp(-(t - 16.35) * 4) * 0.22 : 0;
          const pBig = t >= 17.05 ? Math.exp(-(t - 17.05) * 4) * 0.16 : 0;
          drawCircle(ctx, 1340, 234, 34 * (1 + pSmall), {
            stroke: PALETTE.green,
            fill: 'rgba(82, 183, 136, 0.14)',
            lineWidth: 3,
            alpha: st.scalePulseAlpha,
          });
          glyph(ctx, 'Nhỏ', 1340, 294, { size: 17, color: PALETTE.green, align: 'center', alpha: st.scalePulseAlpha });
          drawCircle(ctx, 1520, 234, 72 * (1 + pBig), {
            stroke: PALETTE.blue,
            fill: 'rgba(122, 162, 247, 0.12)',
            lineWidth: 3,
            alpha: st.scalePulseAlpha,
          });
          glyph(ctx, 'Lớn', 1520, 326, { size: 17, color: PALETTE.blue, align: 'center', alpha: st.scalePulseAlpha });
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 3 LAYER (19 - 31s): Archimedes' Polygon Trap (n = 6 -> 96)
      // ---------------------------------------------------------------------
      if (st.act3Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act3Alpha;

        const sideCounts = [6, 12, 24, 48, 96];
        const stageIdx = clamp(Math.floor(st.polyStage), 0, sideCounts.length - 1);
        const n = sideCounts[stageIdx];
        const cx = 600;
        const cy = 515;
        const R = 220;

        const lowerBound = (n * Math.sin(Math.PI / n)).toFixed(5);
        const upperBound = (n * Math.tan(Math.PI / n)).toFixed(5);

        // Outer circumscribed polygon (red)
        const outerPts = drawPolygonVertexPoints(cx, cy, R, n, true);
        drawPolygon(ctx, outerPts, {
          stroke: PALETTE.red,
          fill: 'rgba(224, 108, 117, 0.06)',
          lineWidth: 2.8,
          progress: st.polyRevealP,
        });

        // True circle (blue glow)
        drawCircle(ctx, cx, cy, R, {
          stroke: PALETTE.blue,
          lineWidth: 3.5,
          progress: st.archCircleP,
          glow: PALETTE.blue,
        });

        // Inner inscribed polygon (green)
        const innerPts = drawPolygonVertexPoints(cx, cy, R, n, false);
        drawPolygon(ctx, innerPts, {
          stroke: PALETTE.green,
          fill: 'rgba(82, 183, 136, 0.12)',
          lineWidth: 2.8,
          progress: st.polyRevealP,
        });

        // Live Precision Readout Panel on the right
        if (st.archPanelAlpha > 0.01) {
          drawRect(ctx, 940, 220, 680, 560, {
            fill: 'rgba(20, 23, 30, 0.88)',
            stroke: '#2e3545',
            lineWidth: 2,
            radius: 18,
            alpha: st.archPanelAlpha,
          });
          glyph(ctx, `SỐ CẠNH ĐA GIÁC:  n = ${n}`, 985, 290, {
            size: 30,
            weight: 700,
            family: FONT_MONO,
            color: PALETTE.ink,
            alpha: st.archPanelAlpha,
          });
          glyph(ctx, `Đa giác nội tiếp (xanh):   ${lowerBound}`, 985, 370, {
            size: 25,
            weight: 600,
            family: FONT_MONO,
            color: PALETTE.green,
            alpha: st.archPanelAlpha,
          });
          glyph(ctx, `Đa giác ngoại tiếp (đỏ):  ${upperBound}`, 985, 425, {
            size: 25,
            weight: 600,
            family: FONT_MONO,
            color: PALETTE.red,
            alpha: st.archPanelAlpha,
          });

          // Interval squeeze visualizer bar around π
          const barX = 985;
          const barW = 585;
          const barY = 540;
          const minV = 2.95;
          const maxV = 3.55;
          const mapV = (v) => barX + clamp((v - minV) / (maxV - minV), 0, 1) * barW;
          const xLo = mapV(Number(lowerBound));
          const xHi = mapV(Number(upperBound));
          const xPi = mapV(Math.PI);

          drawRect(ctx, barX, barY, barW, 18, { fill: '#12151c', stroke: '#2c3240', radius: 9, alpha: st.archPanelAlpha });
          drawRect(ctx, xLo, barY, Math.max(4, xHi - xLo), 18, {
            fill: 'rgba(229, 192, 123, 0.48)',
            stroke: PALETTE.amber,
            lineWidth: 2,
            radius: 6,
            alpha: st.archPanelAlpha,
          });
          drawLine(ctx, xPi, barY - 16, xPi, barY + 34, { stroke: PALETTE.amber, lineWidth: 3, alpha: st.archPanelAlpha });
          glyph(ctx, 'π', xPi, barY - 26, { size: 24, weight: 700, color: PALETTE.amber, align: 'center', alpha: st.archPanelAlpha });

          glyph(ctx, n === 96 ? '223/71  <  π  <  22/7   (3.1408 < π < 3.1429)' : 'Kẹp chặt dần hai biên để khóa giá trị π', 1280, 665, {
            size: 20,
            weight: 600,
            family: n === 96 ? FONT_MONO : FONT_SANS,
            color: n === 96 ? PALETTE.amber : PALETTE.inkDim,
            align: 'center',
            alpha: st.archPanelAlpha,
          });

          // Stickman standing cleanly outside panel to the right
          const archMan = new Stickman({ x: 1745, y: 745, scale: 0.85, facing: -1, profile: 'white' });
          archMan.opacity = st.archPanelAlpha * st.act3Alpha;
          if (st.archJumpP > 0 && st.archJumpP < 1) archMan.jump(st.archJumpP);
          else archMan.pointAt(cx + R, cy);
          archMan.draw(ctx);
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 4 LAYER (31 - 43s): Monte Carlo Darts + Pentatonic Graph
      // ---------------------------------------------------------------------
      if (st.act4Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act4Alpha;

        const sqSize = 480;
        const sqLeft = 240;
        const sqTop = 265;
        const mcCx = sqLeft + sqSize / 2;
        const mcCy = sqTop + sqSize / 2;
        const mcR = sqSize / 2;

        drawRect(ctx, sqLeft, sqTop, sqSize, sqSize, {
          fill: 'rgba(20, 23, 30, 0.72)',
          stroke: '#64748b',
          lineWidth: 2.5,
          progress: st.mcBoardP,
        });
        drawCircle(ctx, mcCx, mcCy, mcR, {
          fill: 'rgba(82, 183, 136, 0.07)',
          stroke: PALETTE.blue,
          lineWidth: 2.5,
          progress: st.mcBoardP,
        });

        let shown = 0;
        let inNow = 0;
        let lastEst = 3.0;
        for (const d of darts) {
          if (t >= d.tDrop) {
            shown++;
            if (d.inside) inNow++;
            lastEst = d.piEst;
            const px = mcCx + d.dx * mcR;
            const py = mcCy + d.dy * mcR;
            const age = t - d.tDrop;
            const rad = age < 0.16 ? lerp(7.5, 4.3, age / 0.16) : 4.3;
            drawCircle(ctx, px, py, rad, {
              fill: d.inside ? PALETTE.green : PALETTE.red,
              stroke: false,
            });
          }
        }

        // Right-hand convergence chart + telemetry
        const axes = new Axes2D({
          x: 1320,
          y: 590,
          width: 720,
          height: 310,
          xRange: [0, 240],
          yRange: [2.2, 4.0],
          xStep: 60,
          yStep: 0.4,
          showGrid: true,
          xLabel: 'Số điểm N',
          yLabel: 'π ước lượng',
        });
        axes.draw(ctx, st.mcAxesP, { alpha: 1 });

        if (st.mcAxesP > 0.35) {
          // Reference y = π dashed line
          const pLeft = axes.toScreen(0, Math.PI);
          const pRight = axes.toScreen(240, Math.PI);
          drawLine(ctx, pLeft.x, pLeft.y, pRight.x, pRight.y, {
            stroke: PALETTE.amber,
            lineWidth: 2,
            dash: [8, 6],
          });
          glyph(ctx, 'π = 3.14159', pRight.x - 10, pLeft.y - 14, {
            size: 16,
            weight: 700,
            family: FONT_MONO,
            color: PALETTE.amber,
            align: 'right',
          });

          // Live plotted curve across dropped darts
          if (shown >= 2) {
            ctx.save();
            ctx.strokeStyle = PALETTE.green;
            ctx.lineWidth = 3;
            ctx.beginPath();
            for (let k = 0; k < shown; k++) {
              const pt = axes.toScreen(k + 1, clamp(darts[k].piEst, 2.2, 4.0));
              if (k === 0) ctx.moveTo(pt.x, pt.y);
              else ctx.lineTo(pt.x, pt.y);
            }
            ctx.stroke();
            ctx.restore();
          }
        }

        // Live HUD readout card above chart
        drawRect(ctx, 960, 210, 720, 140, {
          fill: 'rgba(20, 23, 30, 0.88)',
          stroke: '#2e3545',
          lineWidth: 2,
          radius: 16,
        });
        glyph(ctx, `Trong tròn: ${inNow}   /   Tổng: ${shown}`, 1005, 260, {
          size: 25,
          weight: 600,
          family: FONT_MONO,
          color: PALETTE.green,
        });
        glyph(ctx, `π  ≈  4 × (Trong / Tổng)  =  ${shown > 0 ? lastEst.toFixed(4) : '0.0000'}`, 1005, 315, {
          size: 29,
          weight: 700,
          family: FONT_MONO,
          color: PALETTE.amber,
        });

        if (st.mcStickAlpha > 0.01) {
          const thrower = new Stickman({ x: 830, y: 745, scale: 0.86, facing: -1, profile: 'white' });
          thrower.opacity = st.mcStickAlpha * st.act4Alpha;
          thrower.pointAt(mcCx, mcCy);
          thrower.draw(ctx);
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 5 LAYER (43 - 52s): Visual Proof of Area S = π r²
      // ---------------------------------------------------------------------
      if (st.act5Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act5Alpha;

        const wedges = 16;
        const R = 178;
        const dTheta = (Math.PI * 2) / wedges;
        const chordW = 2 * R * Math.sin(dTheta / 2);
        const hWedge = R * Math.cos(dTheta / 2);

        const circCx = 420;
        const circCy = 520;
        const rectCenterX = 1190;
        const rectCenterY = 520;
        const stepX = chordW * 0.5;
        const rowOffset = rectCenterX - ((wedges - 1) * stepX) / 2;

        for (let i = 0; i < wedges; i++) {
          const isEven = i % 2 === 0;
          const revealU = clamp(st.sliceP * wedges - i * 0.45, 0, 1);
          if (revealU <= 0) continue;

          // Circle vertex angle & pose
          const cAngle = -Math.PI / 2 + i * dTheta + dTheta / 2;
          // Final interlocked rectangle pose:
          const tx = rowOffset + i * stepX;
          const ty = isEven ? rectCenterY + hWedge * 0.5 : rectCenterY - hWedge * 0.5;
          const targetAngle = isEven ? -Math.PI / 2 : Math.PI / 2;

          const curX = lerp(circCx, tx, st.unfoldP);
          const curY = lerp(circCy, ty, st.unfoldP);
          // Shortest angular lerp
          let diffAng = targetAngle - cAngle;
          while (diffAng > Math.PI) diffAng -= Math.PI * 2;
          while (diffAng < -Math.PI) diffAng += Math.PI * 2;
          const curAng = cAngle + diffAng * st.unfoldP;

          const a0 = curAng - dTheta / 2;
          const a1 = curAng + dTheta / 2;
          const curR = R * smoothstep(0, 1, revealU);

          ctx.save();
          ctx.beginPath();
          ctx.moveTo(curX, curY);
          ctx.arc(curX, curY, curR, a0, a1);
          ctx.closePath();
          ctx.fillStyle = isEven ? 'rgba(122, 162, 247, 0.34)' : 'rgba(229, 192, 123, 0.34)';
          ctx.fill();
          ctx.strokeStyle = isEven ? PALETTE.blue : PALETTE.amber;
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.restore();
        }

        // Reference ghost outline of the original circle
        if (st.unfoldP > 0.05) {
          drawCircle(ctx, circCx, circCy, R, {
            stroke: 'rgba(255,255,255,0.12)',
            lineWidth: 1.8,
            dash: [6, 6],
          });
        }

        // Dimension brackets around interlocked parallelogram / rectangle
        if (st.bracketAreaP > 0.01) {
          const leftR = rowOffset - chordW / 2 - 4;
          const rightR = rowOffset + (wedges - 1) * stepX + chordW / 2 + 4;
          const topR = rectCenterY - hWedge * 0.5;
          const botR = rectCenterY + hWedge * 0.5;

          drawDimensionBracket(ctx, leftR, topR, rightR, topR, 'π r', {
            color: PALETTE.blue,
            labelColor: PALETTE.blue,
            offset: -28,
            progress: st.bracketAreaP,
            labelGap: 36,
          });
          drawDimensionBracket(ctx, rightR + 24, topR, rightR + 24, botR, 'r', {
            color: PALETTE.amber,
            labelColor: PALETTE.amber,
            offset: 0,
            progress: st.bracketAreaP,
            labelGap: 22,
          });
        }

        if (st.areaFormulaAlpha > 0.01) {
          drawRect(ctx, 840, 195, 700, 120, {
            fill: 'rgba(20, 23, 30, 0.88)',
            stroke: PALETTE.green,
            lineWidth: 2.2,
            radius: 16,
            alpha: st.areaFormulaAlpha,
          });
          glyph(ctx, 'S  =  r × (π r)  =  π r²', 1190, 266, {
            size: 44,
            weight: 700,
            family: FONT_MATH,
            color: PALETTE.green,
            align: 'center',
            alpha: st.areaFormulaAlpha,
            glow: PALETTE.green,
          });
        }

        // Stickman helping push wedges into rectangle
        const areaMan = new Stickman({
          x: lerp(615, 760, st.unfoldP),
          y: 745,
          scale: 0.90,
          facing: 1,
          profile: 'white',
        });
        areaMan.opacity = st.act5Alpha;
        if (st.unfoldP > 0.05 && st.unfoldP < 0.96) areaMan.push(t);
        else areaMan.pointAt(1190, 520);
        areaMan.draw(ctx);

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 6 LAYER (52 - 60s): Infinite Digits Symphony & Finale
      // ---------------------------------------------------------------------
      if (st.act6Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act6Alpha;

        // 60 digits spiral behind finale
        const totalShow = Math.floor(PI_DIGITS.length * st.spiralP);
        const spiralDim = 1 - 0.55 * st.finaleAlpha;
        for (let i = 0; i < totalShow; i++) {
          const ch = PI_DIGITS[i];
          const a = i * 0.34 - Math.PI / 2;
          const rad = 120 + i * 5.2;
          const dx = 960 + Math.cos(a) * rad;
          const dy = 450 + Math.sin(a) * rad * 0.56;
          glyph(ctx, ch, dx, dy, {
            size: Math.max(15, 28 - i * 0.18),
            weight: 700,
            family: FONT_MONO,
            color: i < 2 ? PALETTE.amber : 'rgba(122, 162, 247, 0.35)',
            alpha: spiralDim,
            align: 'center',
            baseline: 'middle',
          });
        }

        // Sequentially lit top arc for first 10 digits synced to minimalist pentatonic collisions
        if (st.activeDigitIdx >= 0) {
          for (let j = 0; j < PI_FIRST_TEN.length; j++) {
            const lit = j <= st.activeDigitIdx;
            const current = j === st.activeDigitIdx;
            const px = 465 + j * 110;
            const py = 200;
            glyph(ctx, String(PI_FIRST_TEN[j]), px, py, {
              size: current ? 52 : 34,
              weight: 700,
              family: FONT_MONO,
              color: current ? PALETTE.amber : lit ? PALETTE.blue : '#3a404d',
              align: 'center',
              baseline: 'middle',
              glow: current ? PALETTE.amber : false,
              pill: current ? 'rgba(229, 192, 123, 0.18)' : false,
              pillBorder: current ? PALETTE.amber : false,
            });
          }
        }

        // Three summary pills
        if (st.pillsAlpha > 0.01) {
          const pillItems = [
            { text: 'C / d = π', val: st.pill1, x: 460, color: PALETTE.blue },
            { text: 'S = π r²', val: st.pill2, x: 890, color: PALETTE.green },
            { text: '∞ chữ số không lặp', val: st.pill3, x: 1340, color: PALETTE.amber },
          ];
          pillItems.forEach((p) => {
            if (p.val > 0.01) {
              glyph(ctx, p.text, p.x, 665, {
                size: 28,
                weight: 700,
                family: FONT_MONO,
                color: p.color,
                align: 'center',
                alpha: p.val,
                pill: 'rgba(18, 21, 28, 0.9)',
                pillBorder: p.color,
                pillPadX: 26,
                pillPadY: 14,
              });
            }
          });
        }

        // Hero finale card
        if (st.finaleAlpha > 0.01) {
          drawSpotlight(ctx, 960, 445, 340, 220, PALETTE.amber, 0.14 * st.finaleAlpha);
          glyph(ctx, 'π', 960, 405, {
            size: 165,
            weight: 700,
            family: FONT_MATH,
            color: PALETTE.amber,
            align: 'center',
            baseline: 'middle',
            alpha: st.finaleAlpha,
            glow: PALETTE.amber,
            glowBlur: 28,
          });
          glyph(ctx, 'π  —  VẺ ĐẸP VÔ TẬN CỦA HÌNH TRÒN', 960, 540, {
            size: 40,
            weight: 700,
            color: PALETTE.ink,
            align: 'center',
            alpha: st.finaleAlpha,
          });

          const endMan = new Stickman({ x: 1735, y: 755, scale: 0.94, facing: -1, profile: 'white' });
          endMan.opacity = st.finaleAlpha * st.act6Alpha;
          if (st.finaleJumpP > 0 && st.finaleJumpP < 1) endMan.jump(st.finaleJumpP);
          else endMan.pointAt(960, 405);
          endMan.draw(ctx);
        }

        ctx.restore();
      }
    },
  });

  // =========================================================================
  // VIETNAMESE SUBTITLE LAYER (Bottom safe margin y ~ 950..1030)
  // =========================================================================
  player.add(
    new SubtitleLayer({
      fontSize: 33,
      bottomOffset: 58,
      color: PALETTE.ink,
      highlightColor: PALETTE.amber,
      wordHighlight: true,
      segments: [
        { start: 0.2, end: 4.1, text: 'Số Pi có phải chỉ là 3,14 như ta vẫn nhớ? Thực ra nó vô tận!' },
        { start: 4.3, end: 7.8, text: '3,1415926535... kéo dài mãi mãi mà không bao giờ lặp lại.' },
        { start: 8.1, end: 13.0, text: 'Hãy mở một hình tròn có đường kính bằng 1 lên thước đo thẳng.' },
        { start: 13.2, end: 18.7, text: 'Một vòng lăn tròn dài đúng bằng Pi — mọi hình tròn đều chung tỉ lệ C / d.' },
        { start: 19.1, end: 24.8, text: 'Hơn 2.000 năm trước, Archimedes kẹp hình tròn bằng hai đa giác trong và ngoài.' },
        { start: 25.0, end: 30.7, text: 'Tăng lên 96 cạnh, ông khóa chặt Pi nằm giữa 223/71 và 22/7.' },
        { start: 31.1, end: 37.2, text: 'Thả ngẫu nhiên hàng trăm điểm vào hình vuông: mỗi điểm chạm vang lên một nốt ngũ cung.' },
        { start: 37.4, end: 42.7, text: 'Tỉ lệ 4 × (điểm trong tròn / tổng số điểm) hội tụ thẳng về 3,14159.' },
        { start: 43.1, end: 47.6, text: 'Cắt hình tròn thành 16 múi và đan xen lại thành một hình chữ nhật.' },
        { start: 47.8, end: 51.8, text: 'Chiều cao là r, cạnh đáy là nửa chu vi πr — nên diện tích chính xác là πr².' },
        { start: 52.1, end: 56.4, text: 'Từ chu vi, diện tích đến xác suất, chữ số của Pi hòa thành một bản nhạc số học.' },
        { start: 56.5, end: 59.8, text: 'Pi: hằng số kết nối hình học, âm thanh và vũ trụ quanh ta.' },
      ],
    })
  );

  player.bindTimeline(tl, t0);
  return tl;
}

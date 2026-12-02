import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { createBeatGrid } from '../src/sfx/BeatGrid.js';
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
  id: 'pi-60s-beat',
  title: '60s Beat Explainer — Nhịp Điệu Số π (120 BPM)',
  duration: 60.0,
  fps: 60,
  music: {
    bpm: 120,
    style: 'pi-groove',
    key: 'D',
  },
};

const PI_DIGITS = '3.141592653589793238462643383279502884197169399375105820974944';
const PI_FIRST_16 = [3, 1, 4, 1, 5, 9, 2, 6, 5, 3, 5, 8, 9, 7, 9, 3];

function buildMonteCarloDartsBeat(grid, count = 240, seed = 314159) {
  const rng = mulberry32(seed);
  const darts = [];
  let insideCount = 0;
  // Lock all 240 darts into 76 sixteenth-note slots across 33.00s..42.375s (beats 66..84.75)
  const slots = 76;
  for (let i = 0; i < count; i++) {
    const dx = rng() * 2 - 1;
    const dy = rng() * 2 - 1;
    const inside = dx * dx + dy * dy <= 1.0;
    if (inside) insideCount++;
    const piEst = (4 * insideCount) / (i + 1);
    const slot = Math.floor((i * slots) / count);
    const tDrop = grid.beat(66 + slot * 0.25);
    darts.push({ i, dx, dy, inside, insideCount, piEst, tDrop, slot });
  }
  return { darts, slots };
}

function getPolygonVertices(cx, cy, r, sides, circumscribed = false) {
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

export default function pi60sBeat(player, { t0 = 0 } = {}) {
  const grid = createBeatGrid({ bpm: 120, beatsPerBar: 4, offset: 0 });
  const tl = createTimeline({ t0 });
  const cam = player.camera;
  const { darts, slots } = buildMonteCarloDartsBeat(grid, 240, 314159);

  const st = {
    // Act 1: Bars 0..3 (0s - 8s)
    act1Alpha: 1,
    typedCount: 0,
    hookMode: 0,
    hammer: 0,
    resolved: 0,
    hookY: 465,
    hookScale: 1,
    wrongAlpha: 0,
    strikeP: 0,
    heroStickAlpha: 0,
    heroStickX: 430,
    chapterAlpha: 0,
    chapterP: 0,

    // Act 2: Bars 4..9 (8s - 20s)
    act2Alpha: 0,
    circleDrawP: 0,
    diamP: 0,
    rulerP: 0,
    rollT: 0,
    pusherAlpha: 0,
    formulaCardAlpha: 0,
    scalePulseAlpha: 0,

    // Act 3: Bars 10..15 (20s - 32s)
    act3Alpha: 0,
    archCircleP: 0,
    polyStage: 0,
    polyRevealP: 0,
    archPanelAlpha: 0,
    archJumpP: 0,

    // Act 4: Bars 16..21 (32s - 44s)
    act4Alpha: 0,
    mcBoardP: 0,
    mcAxesP: 0,
    mcStickAlpha: 0,

    // Act 5: Bars 22..25 (44s - 52s)
    act5Alpha: 0,
    sliceP: 0,
    unfoldP: 0,
    bracketAreaP: 0,
    areaFormulaAlpha: 0,

    // Act 6: Bars 26..29 (52s - 60s)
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

  // Helper to get beat-locked Stickman head/hip bob when standing
  const beatBobOffset = (t, amp = 7) => Math.sin(grid.beatInfo(t).phase * Math.PI) * amp;

  // =========================================================================
  // ACT 1 (Bars 0..3 = 0.00s - 8.00s): On-Beat Hook & Hammer Drop at Bar 2!
  // =========================================================================
  const heroPrompt = 'π = ?';
  [
    [1, grid.beat(0.5)],
    [2, grid.beat(1.0)],
    [4, grid.beat(1.5)],
    [5, grid.beat(2.0)],
  ].forEach(([chars, at], i) => {
    tl.set(st, { typedCount: chars }, at);
    sfx(tl, 'key-tap', at, { volume: 0.56, seed: i + 1 });
  });

  const heroStick = new Stickman({ x: 430, y: 745, scale: 1.02, facing: 1, profile: 'white' });
  tl.to(st, { heroStickAlpha: 1, duration: 0.25, ease: 'power2.out' }, grid.beat(1.0));
  tl.to(st, { heroStickX: 615, duration: grid.beat(3.0), ease: 'none' }, grid.beat(1.0));
  [1.0, 2.0, 3.0, 3.9].forEach((b, idx) => {
    sfx(tl, 'step', grid.beat(b), { volume: 0.44, seed: (idx % 2) + 1 });
  });

  // Myth pill pops on beat 4 (2.0s), slashed right on snare beat 6 (3.0s)
  tl.to(st, { wrongAlpha: 1, duration: 0.24, ease: 'back.out(2)' }, grid.beat(4.0));
  sfx(tl, 'pop-soft', grid.beat(4.0), { volume: 0.62, seed: 3 });

  tl.to(st, { strikeP: 1, duration: 0.24, ease: 'power3.out' }, grid.beat(6.0));
  sfx(tl, 'strike-slash', grid.beat(6.0), { volume: 0.72 });
  sfx(tl, 'error-buzz', grid.beat(6.15), { volume: 0.28 });
  geoCue(
    tl,
    {
      interaction: 'breaking',
      material: 'glass',
      preset: 'satisfying',
      force: 0.46,
      size: 0.40,
      position: { x: 0.4, y: 0.2, z: 0 },
    },
    grid.beat(6.0)
  );

  // Hammer drops right on Bar 2 downbeat (beat 8 = 4.00s)!
  const dropT = grid.bar(2, 0);
  tl.set(st, { hookMode: 1 }, dropT - 0.55);
  sfx(tl, 'whoosh', dropT, { align: 'apex', dur: 0.45, volume: 0.78 });
  hammer(tl, st, { at: dropT, back: -18, hit: 38, key: 'hammer' });
  tl.set(st, { resolved: 1 }, dropT);
  sfx(tl, 'hammer-hit', dropT, { volume: 0.88 });
  sfx(tl, 'pop', dropT + 0.04, { volume: 0.58, seed: 2 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'metal',
      secondaryMaterial: 'stone',
      preset: 'satisfying',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.88,
      size: 0.88,
      position: { x: 0, y: 0, z: 0 },
    },
    dropT
  );
  cam.shake({ intensity: 13, duration: 0.28, freq: 44, at: t0 + dropT });

  tl.to(st, { hookY: 225, hookScale: 0.72, wrongAlpha: 0, heroStickAlpha: 0, duration: 0.46, ease: 'power3.out' }, grid.beat(9.0));
  sfx(tl, 'swish', grid.beat(9.0), { volume: 0.46 });

  // Chapter card enters at beat 10 (5.0s), exits cleanly by beat 15.6 (7.8s)
  tl.to(st, { chapterAlpha: 1, chapterP: 1, duration: 0.45, ease: 'power2.out' }, grid.beat(10.0));
  sfx(tl, 'chord-reveal', grid.beat(10.0), { note: 'D3', volume: 0.65 });
  geoCue(
    tl,
    {
      interaction: 'snapping',
      material: 'glass',
      preset: 'musical',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.55,
      size: 0.34,
      position: { x: 0, y: 0, z: 0 },
    },
    grid.beat(10.5)
  );
  tl.to(st, { act1Alpha: 0, chapterAlpha: 0, duration: 0.42, ease: 'power2.out' }, grid.beat(15.0));

  // =========================================================================
  // ACT 2 (Bars 4..9 = 8.00s - 20.00s): Wheel Rolls Exactly 8 Beats (C = π d)
  // =========================================================================
  tl.to(st, { act2Alpha: 1, circleDrawP: 1, duration: 0.85, ease: 'power2.out' }, grid.bar(4, 0));
  sfx(tl, 'draw-stroke', grid.bar(4, 0), { dur: 0.72, volume: 0.56 });
  geoCue(
    tl,
    {
      interaction: 'snapping',
      material: 'wood',
      preset: 'satisfying',
      force: 0.48,
      size: 0.54,
      position: { x: -3.2, y: 0, z: 0 },
    },
    grid.bar(4, 1.5)
  );

  tl.to(st, { diamP: 1, rulerP: 1, duration: 0.65, ease: 'power2.out' }, grid.bar(4, 2));
  sfx(tl, 'tick', grid.bar(4, 2), { volume: 0.50, seed: 1 });
  sfx(tl, 'tick', grid.bar(4, 3), { volume: 0.50, seed: 2 });

  tl.to(st, { pusherAlpha: 1, duration: 0.28, ease: 'power2.out' }, grid.bar(4, 3.2));

  // Roll 1 full circumference from Bar 5.0 (10.00s) -> Bar 7.0 (14.00s) = 8 exact beats
  const rollStart = grid.bar(5, 0);
  const rollDur = grid.beat(8);
  tl.to(st, { rollT: 1, duration: rollDur, ease: 'none' }, rollStart);

  // Beat-locked rolling texture + stretching on each beat of the 8-beat roll
  for (let b = 0; b < 8; b++) {
    const u = b / 7;
    const at = rollStart + grid.beat(b);
    geoCue(
      tl,
      {
        interaction: 'rolling',
        material: 'wood',
        preset: 'realistic',
        quantize: false,
        force: 0.16 + 0.04 * (b % 2 === 0 ? 1 : 0.4),
        size: 0.60,
        velocity: 2.3,
        position: { x: lerp(-4.0, 4.0, u), y: 0, z: 0 },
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
      force: 0.34,
      size: 0.46,
      position: { x: -1.4, y: 0, z: 0 },
    },
    rollStart + grid.beat(1)
  );

  // Ticks aligned closely with 1, 2, 3 and Bar 7 downbeat arrival at π (14.00s)
  [1 / Math.PI, 2 / Math.PI, 3 / Math.PI].forEach((frac, idx) => {
    const at = rollStart + frac * rollDur;
    sfx(tl, 'clock-tick', at, { volume: 0.56, seed: idx + 1 });
    geoCue(
      tl,
      {
        interaction: 'snapping',
        material: 'metal',
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: 0.52 + idx * 0.06,
        size: 0.44 - idx * 0.07,
        position: { x: lerp(-3.6, 3.6, frac), y: 0, z: 0 },
      },
      at
    );
  });

  const piArriveT = grid.bar(7, 0);
  sfx(tl, 'chime', piArriveT, { note: 'A5', volume: 0.65 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'glass',
      preset: 'musical',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.78,
      size: 0.30,
      position: { x: 3.4, y: 0.3, z: 0 },
    },
    piArriveT
  );

  // Formula box pops on Bar 7 beat 1 (14.50s), then call-and-response small vs large circle bounces on beat!
  tl.to(st, { formulaCardAlpha: 1, scalePulseAlpha: 1, duration: 0.42, ease: 'back.out(1.6)' }, grid.bar(7, 1));
  sfx(tl, 'pop', grid.bar(7, 1), { volume: 0.54, seed: 8 });

  const bounceBeats = [
    { b: grid.beat(30), small: true },
    { b: grid.beat(31), small: false },
    { b: grid.beat(32), small: true },
    { b: grid.beat(33), small: false },
    { b: grid.beat(34), small: true },
    { b: grid.beat(35), small: false },
    { b: grid.beat(36), small: true },
  ];
  bounceBeats.forEach(({ b, small }) => {
    geoCue(
      tl,
      {
        interaction: 'bounce',
        material: small ? 'glass' : 'metal',
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: small ? 0.56 : 0.64,
        size: small ? 0.16 : 0.90,
        position: { x: small ? 2.1 : 3.9, y: 0.2, z: 0 },
      },
      b
    );
  });

  tl.to(st, { act2Alpha: 0, duration: 0.42, ease: 'power2.out' }, grid.bar(9, 3.1));

  // =========================================================================
  // ACT 3 (Bars 10..15 = 20.00s - 32.00s): Archimedes Beat-Doubling (n = 6 -> 96)
  // =========================================================================
  tl.to(st, { act3Alpha: 1, archCircleP: 1, archPanelAlpha: 1, duration: 0.65, ease: 'power2.out' }, grid.bar(10, 0));
  sfx(tl, 'draw-stroke', grid.bar(10, 0), { dur: 0.55, volume: 0.52 });

  const archBars = [
    { at: grid.bar(10, 0), mat: 'stone', size: 0.84, force: 0.56 },
    { at: grid.bar(11, 0), mat: 'wood', size: 0.64, force: 0.60 },
    { at: grid.bar(12, 0), mat: 'plastic', size: 0.48, force: 0.64 },
    { at: grid.bar(13, 0), mat: 'metal', size: 0.34, force: 0.68 },
    { at: grid.bar(14, 0), mat: 'glass', size: 0.22, force: 0.74 },
  ];
  archBars.forEach((sg, idx) => {
    tl.set(st, { polyStage: idx, polyRevealP: 0 }, sg.at);
    tl.to(st, { polyRevealP: 1, duration: 0.48, ease: 'power2.out' }, sg.at + 0.02);
    sfx(tl, idx < 3 ? 'pop' : 'tick', sg.at, { volume: 0.54, seed: idx + 11 });
    geoCue(
      tl,
      {
        interaction: 'snapping',
        material: sg.mat,
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: sg.force,
        size: sg.size,
        position: { x: -1.6 + idx * 0.4, y: 0.2, z: 0 },
      },
      sg.at
    );
  });

  // Celebration right on Bar 14.5 (29.00s) -> land on Bar 15.0 (30.00s)!
  const archMergeT = grid.bar(14, 2);
  sfx(tl, 'chord-reveal', archMergeT, { note: 'D3', volume: 0.64 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'glass',
      preset: 'musical',
      force: 0.66,
      size: 0.34,
      position: { x: 0, y: 0.4, z: 0 },
    },
    archMergeT
  );
  tl.to(st, { archJumpP: 1, duration: grid.beat(2), ease: 'none' }, archMergeT);
  sfx(tl, 'jump', archMergeT, { volume: 0.50 });
  sfx(tl, 'land', grid.bar(15, 0), { volume: 0.54 });

  tl.to(st, { act3Alpha: 0, duration: 0.42, ease: 'power2.out' }, grid.bar(15, 3.1));

  // =========================================================================
  // ACT 4 (Bars 16..21 = 32.00s - 44.00s): Monte Carlo 16th-Note Pentatonic Jam
  // =========================================================================
  tl.to(st, { act4Alpha: 1, mcBoardP: 1, mcAxesP: 1, duration: 0.72, ease: 'power2.out' }, grid.bar(16, 0));
  tl.to(st, { mcStickAlpha: 1, duration: 0.35, ease: 'power2.out' }, grid.bar(16, 1));
  sfx(tl, 'draw-stroke', grid.bar(16, 0), { dur: 0.60, volume: 0.50 });

  // Trigger 1 musical quantized note on every 16th-note dart slot (76 rhythmic notes!)
  for (let slot = 0; slot < slots; slot++) {
    const sampleDart = darts.find((d) => d.slot === slot);
    if (!sampleDart) continue;
    const dist = Math.hypot(sampleDart.dx, sampleDart.dy);
    const accent = slot % 4 === 0 ? 1.15 : slot % 2 === 0 ? 1.0 : 0.82;
    geoCue(
      tl,
      {
        interaction: sampleDart.inside ? 'collision' : 'bounce',
        material: sampleDart.inside ? (slot % 4 === 0 ? 'glass' : 'metal') : (slot % 2 === 0 ? 'wood' : 'plastic'),
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: clamp((sampleDart.inside ? 0.40 : 0.25) * accent, 0.14, 0.72),
        size: sampleDart.inside
          ? clamp(0.16 + dist * 0.42, 0.14, 0.72)
          : clamp(0.55 + (dist - 1) * 0.5, 0.50, 1.02),
        position: { x: sampleDart.dx * 4.5, y: -sampleDart.dy * 1.4, z: 0 },
      },
      sampleDart.tDrop
    );
  }

  const mcFinishT = grid.bar(21, 1);
  sfx(tl, 'chime', mcFinishT, { note: 'D5', volume: 0.62 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'metal',
      preset: 'musical',
      force: 0.58,
      size: 0.40,
      position: { x: 1.5, y: 0.3, z: 0 },
    },
    mcFinishT
  );

  tl.to(st, { act4Alpha: 0, duration: 0.42, ease: 'power2.out' }, grid.bar(21, 3.1));

  // =========================================================================
  // ACT 5 (Bars 22..25 = 44.00s - 52.00s): 16th-Note Slice & Bar 24 Downbeat Slam
  // =========================================================================
  tl.to(st, { act5Alpha: 1, sliceP: 1, duration: 0.90, ease: 'power2.out' }, grid.bar(22, 0));
  sfx(tl, 'draw-stroke', grid.bar(22, 0), { dur: 0.65, volume: 0.52 });

  // Rhythmic 8th-note wedge slice accents on Bar 22
  [0.5, 1.0, 1.5, 2.0].forEach((bOff, idx) => {
    geoCue(
      tl,
      {
        interaction: idx % 2 === 0 ? 'breaking' : 'snapping',
        material: 'plastic',
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: 0.42 + idx * 0.05,
        size: 0.52 - idx * 0.06,
        position: { x: -2.4, y: 0, z: 0 },
      },
      grid.bar(22, bOff)
    );
  });

  // Unfold across Bar 23 -> Slam interlocked RIGHT on Bar 24 downbeat (48.00s)!
  tl.to(st, { unfoldP: 0.45, duration: grid.beat(2), ease: 'power2.inOut' }, grid.bar(23, 0));
  sfx(tl, 'whoosh-big', grid.bar(24, 0), { align: 'apex', dur: 0.58, volume: 0.64 });
  geoCue(
    tl,
    {
      interaction: 'friction',
      material: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.22,
      size: 0.58,
      position: { x: -0.5, y: 0, z: 0 },
    },
    grid.bar(23, 0.5)
  );
  geoCue(
    tl,
    {
      interaction: 'stretching',
      material: 'cartoon',
      preset: 'satisfying',
      force: 0.48,
      size: 0.40,
      position: { x: 0.6, y: 0, z: 0 },
    },
    grid.bar(23, 2.0)
  );

  tl.to(st, { unfoldP: 1.0, duration: grid.beat(2), ease: 'back.out(1.25)' }, grid.bar(23, 2));
  const areaSlamT = grid.bar(24, 0);
  sfx(tl, 'snap', areaSlamT, { volume: 0.70 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'glass',
      preset: 'satisfying',
      scale: 'majorPentatonic',
      rootNote: 'D4',
      quantize: true,
      force: 0.66,
      size: 0.38,
      position: { x: 1.2, y: 0, z: 0 },
    },
    areaSlamT
  );

  tl.to(st, { bracketAreaP: 1, duration: 0.42, ease: 'power2.out' }, grid.bar(24, 1));
  sfx(tl, 'tick', grid.bar(24, 1), { volume: 0.52, seed: 3 });
  sfx(tl, 'tick', grid.bar(24, 2), { volume: 0.52, seed: 4 });

  tl.to(st, { areaFormulaAlpha: 1, duration: 0.42, ease: 'back.out(1.6)' }, grid.bar(24, 3));
  sfx(tl, 'chord-reveal', grid.bar(24, 3), { note: 'D3', volume: 0.70 });
  geoCue(
    tl,
    {
      interaction: 'collision',
      material: 'glass',
      preset: 'musical',
      force: 0.68,
      size: 0.28,
      position: { x: 1.2, y: 0.3, z: 0 },
    },
    grid.bar(24, 3)
  );

  tl.to(st, { act5Alpha: 0, duration: 0.42, ease: 'power2.out' }, grid.bar(25, 3.1));

  // =========================================================================
  // ACT 6 (Bars 26..29 = 52.00s - 60.00s): 16-Digit Pi Arpeggio & Groove Finale
  // =========================================================================
  tl.to(st, { act6Alpha: 1, spiralP: 1, duration: 0.72, ease: 'power2.out' }, grid.bar(26, 0));
  sfx(tl, 'swish', grid.bar(26, 0), { volume: 0.46 });

  // 16 digits of π played strictly on 8th notes across Bars 26 & 27 (52.00s -> 55.75s)
  PI_FIRST_16.forEach((digit, idx) => {
    const at = grid.bar(26, idx * 0.5);
    const xPos = lerp(-3.8, 3.8, idx / 15);
    const sizeMapped = clamp(0.94 - digit * 0.082, 0.14, 0.96);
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
        reverbWet: 0.34,
        force: idx % 4 === 0 ? 0.58 : 0.42,
        size: sizeMapped,
        position: { x: xPos, y: 0.3, z: 0 },
      },
      at
    );
  });

  // Summary pills enter on Bar 28 beats 0, 1, 2 (56.0s, 56.5s, 57.0s)
  tl.to(st, { pillsAlpha: 1, pill1: 1, duration: 0.30, ease: 'back.out(1.7)' }, grid.bar(28, 0));
  sfx(tl, 'pop-soft', grid.bar(28, 0), { volume: 0.56, seed: 1 });
  tl.to(st, { pill2: 1, duration: 0.30, ease: 'back.out(1.7)' }, grid.bar(28, 1));
  sfx(tl, 'pop-soft', grid.bar(28, 1), { volume: 0.56, seed: 2 });
  tl.to(st, { pill3: 1, duration: 0.30, ease: 'back.out(1.7)' }, grid.bar(28, 2));
  sfx(tl, 'pop-soft', grid.bar(28, 2), { volume: 0.56, seed: 3 });

  // Hero Finale lands on Bar 28 beat 3 -> Bar 29 downbeat (58.00s)
  tl.to(st, { finaleAlpha: 1, duration: 0.48, ease: 'power2.out' }, grid.bar(28, 3));
  tl.to(st, { finaleJumpP: 1, duration: grid.beat(2), ease: 'none' }, grid.bar(29, 0));
  sfx(tl, 'jump', grid.bar(29, 0), { volume: 0.48 });
  sfx(tl, 'land', grid.bar(29, 2), { volume: 0.50 });
  sfx(tl, 'chord-reveal', grid.bar(29, 0), { note: 'D3', volume: 0.72 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'metal',
      preset: 'minimalist',
      reverbWet: 0.42,
      force: 0.66,
      size: 0.32,
      position: { x: 0, y: 0, z: 0 },
    },
    grid.bar(29, 0)
  );

  // =========================================================================
  // MAIN SCENE RENDER LAYER (Beat-Synced Graphics + Live 120 BPM Visualizer)
  // =========================================================================
  player.add({
    zIndex: 10,
    render(ctx, t) {
      const info = grid.beatInfo(t);
      const qPulse = grid.pulse(t, 8.0);
      const barPulse = grid.downbeatPulse(t, 5.5);
      const grooveActive = t >= 4.0 && t < 59.0;
      const stagePulse = grooveActive ? qPulse : qPulse * 0.35;

      // Subtle beat-reactive ambient spotlight
      drawSpotlight(
        ctx,
        960,
        500,
        740 + stagePulse * 55,
        410 + barPulse * 35,
        t >= 52 ? PALETTE.amber : PALETTE.blue,
        0.04 + stagePulse * 0.032
      );

      // ---------------------------------------------------------------------
      // TOP RHYTHM HUD & LIVE 16-BAR EQUALIZER (y = 24..88)
      // ---------------------------------------------------------------------
      const acts = [
        { start: 0, end: 8, label: '01 · INTRO 120 BPM' },
        { start: 8, end: 20, label: '02 · CHU VI C = πd' },
        { start: 20, end: 32, label: '03 · ĐA GIÁC ARCHIMEDES' },
        { start: 32, end: 44, label: '04 · MONTE CARLO JAM' },
        { start: 44, end: 52, label: '05 · DIỆN TÍCH S = πr²' },
        { start: 52, end: 60, label: '06 · GIAO HƯỞNG SỐ π' },
      ];
      const curAct = acts.find((a) => t >= a.start && t < a.end) || acts[acts.length - 1];

      glyph(ctx, curAct.label, 64, 46, {
        size: 16,
        weight: 700,
        family: FONT_MONO,
        color: PALETTE.blue,
        pill: 'rgba(122, 162, 247, 0.12)',
        pillBorder: 'rgba(122, 162, 247, 0.36)',
        pillPadX: 14,
        pillPadY: 6,
      });

      // Top center progress bar + 4 beat dots
      drawRect(ctx, 510, 36, 560, 6, { fill: '#1a1d24', stroke: false, radius: 3 });
      drawRect(ctx, 510, 36, 560 * clamp(t / 60, 0, 1), 6, { fill: PALETTE.amber, stroke: false, radius: 3 });

      const secInt = Math.floor(t);
      const secStr = `00:${String(secInt).padStart(2, '0')} / 01:00  ·  120 BPM · D MAJ`;
      glyph(ctx, secStr, 790, 64, {
        size: 13,
        family: FONT_MONO,
        weight: 600,
        color: PALETTE.inkDim,
        align: 'center',
      });

      // 4 live beat indicator dots (x = 1120..1210)
      for (let b = 0; b < 4; b++) {
        const isOn = info.beatInBar === b;
        const bx = 1120 + b * 24;
        const by = 43;
        const rDot = isOn ? 6 + qPulse * 3.2 : 4.2;
        drawCircle(ctx, bx, by, rDot, {
          fill: isOn ? (b === 0 ? PALETTE.amber : PALETTE.blue) : '#2a303d',
          stroke: false,
          glow: isOn ? (b === 0 ? PALETTE.amber : PALETTE.blue) : false,
        });
      }

      // Live 16-band beat equalizer (x = 1236..1396, y = 24..56)
      const bars = grid.eqBars(t, 16, t >= 58.2 ? clamp((60 - t) / 1.8, 0, 1) : grooveActive ? 1.0 : 0.45);
      for (let i = 0; i < bars.length; i++) {
        const bh = 4 + bars[i] * 28;
        const bx = 1236 + i * 10;
        const by = 54 - bh;
        drawRect(ctx, bx, by, 6, bh, {
          fill: i < 5 ? PALETTE.amber : i < 11 ? PALETTE.blue : PALETTE.green,
          stroke: false,
          radius: 2,
        });
      }

      glyph(ctx, 'CLOCKWORK × GEO-SOUND · BEAT', 1856, 46, {
        size: 14,
        weight: 600,
        family: FONT_MONO,
        color: PALETTE.inkDim,
        align: 'right',
        pill: 'rgba(255,255,255,0.04)',
        pillBorder: 'rgba(255,255,255,0.14)',
        pillPadX: 12,
        pillPadY: 5,
      });

      // ---------------------------------------------------------------------
      // ACT 1 LAYER (0 - 8s)
      // ---------------------------------------------------------------------
      if (st.act1Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act1Alpha;

        drawCircle(ctx, 960, st.hookY - 40, (172 + stagePulse * 10) * st.hookScale, {
          stroke: 'rgba(122, 162, 247, 0.16)',
          lineWidth: 2,
          dash: [8, 8],
        });

        // Radial shockwave on hammer hit (dropT = 4.00s)
        if (t >= 4.0 && t < 4.9) {
          const u = (t - 4.0) / 0.9;
          drawCircle(ctx, 960, st.hookY - 30, 80 + u * 340, {
            stroke: PALETTE.amber,
            lineWidth: (1 - u) * 5,
            alpha: (1 - u) * 0.75,
          });
        }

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
          const bounceS = st.resolved ? st.hookScale * (1 + qPulse * 0.03) : st.hookScale;
          ctx.scale(bounceS, bounceS);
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
          heroStick.y = 745 - (t >= 2.0 ? beatBobOffset(t, 4) : 0);
          heroStick.opacity = st.heroStickAlpha * st.act1Alpha;
          if (t < 2.0) heroStick.walk(t - 0.5, 1.0, { freq: 2.0 }); // 2 steps/sec = 120 BPM!
          else if (t < 3.9) heroStick.think(t);
          else heroStick.pointAt(960, st.hookY);
          heroStick.draw(ctx);
        }

        if (st.chapterAlpha > 0.01) {
          drawChapterCard(ctx, 'CHƯƠNG 01 / NHỊP ĐIỆU CỦA HÌNH TRÒN', 'Một hằng số điều khiển mọi vòng tròn', st.chapterP, {
            x: 960,
            y: 525,
            alpha: st.chapterAlpha,
            watermark: 'π',
            watermarkSize: 280,
          });
        }

        flash(ctx, t - dropT, 0.24, { x: 960, y: 465, radius: 520, color: PALETTE.amber, maxAlpha: 0.26 });
        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 2 LAYER (8 - 20s): Unrolling Circle On-Beat + Scale Groove
      // ---------------------------------------------------------------------
      if (st.act2Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act2Alpha;

        const R = 135;
        const D = R * 2;
        const startX = 430;
        const groundY = 670;
        const angle = st.rollT * Math.PI * 2;
        const cx = startX + st.rollT * Math.PI * D;
        const cy = groundY - R;

        const rulerEndX = startX + 3.65 * D;
        drawLine(ctx, startX - 40, groundY, rulerEndX, groundY, {
          stroke: '#3a3f4b',
          lineWidth: 3,
          progress: st.rulerP,
        });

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

        // Beat arrival ring when hitting π at 14.00s
        if (t >= 14.0 && t < 14.9) {
          const u = (t - 14.0) / 0.9;
          drawCircle(ctx, startX + Math.PI * D, groundY, 20 + u * 160, {
            stroke: PALETTE.amber,
            lineWidth: (1 - u) * 4,
            alpha: (1 - u) * 0.85,
          });
        }

        const unrolledLen = cx - startX;
        if (unrolledLen > 2) {
          drawLine(ctx, startX, groundY - 3, cx, groundY - 3, {
            stroke: PALETTE.blue,
            lineWidth: 7 + stagePulse * 2,
            glow: PALETTE.blue,
            glowBlur: 12,
          });
        }

        drawCircle(ctx, cx, cy, R, {
          fill: 'rgba(122, 162, 247, 0.08)',
          stroke: '#2b3240',
          lineWidth: 2.5,
          progress: st.circleDrawP,
        });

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
          for (let s = 0; s < 4; s++) {
            const sa = angle + (s * Math.PI) / 2;
            drawLine(ctx, cx, cy, cx + Math.cos(sa) * (R - 6), cy + Math.sin(sa) * (R - 6), {
              stroke: s === 0 ? PALETTE.amber : 'rgba(242,242,242,0.22)',
              lineWidth: s === 0 ? 3 : 1.5,
            });
          }
          drawCircle(ctx, cx, cy, 6 + stagePulse * 3, { fill: PALETTE.amber, stroke: false });
        }

        if (st.diamP > 0.02) {
          drawDimensionBracket(ctx, cx - R, cy - R - 26, cx + R, cy - R - 26, 'd = 1', {
            color: PALETTE.amber,
            labelColor: PALETTE.amber,
            offset: 0,
            progress: st.diamP,
            labelGap: 34,
          });
        }

        if (st.pusherAlpha > 0.01) {
          const helper = new Stickman({
            x: cx - R - 52,
            y: groundY - (st.rollT >= 0.99 ? beatBobOffset(t, 6) : 0),
            scale: 0.94,
            facing: 1,
            profile: 'white',
          });
          helper.opacity = st.pusherAlpha * st.act2Alpha;
          if (st.rollT > 0.01 && st.rollT < 0.99) helper.walk(t, 0.95, { freq: 2.0 });
          else helper.pointAt(cx, groundY);
          helper.draw(ctx);
        }

        if (st.formulaCardAlpha > 0.01) {
          drawRect(ctx, 520, 170, 560, 128, {
            fill: 'rgba(22, 26, 34, 0.88)',
            stroke: PALETTE.amber,
            lineWidth: 2,
            radius: 16,
            alpha: st.formulaCardAlpha,
          });
          glyph(ctx, 'π  =  C / d  =  3.14159...', 800, 224, {
            size: 38,
            weight: 700,
            family: FONT_MATH,
            color: PALETTE.amber,
            align: 'center',
            alpha: st.formulaCardAlpha,
          });
          glyph(ctx, 'Mọi hình tròn — lớn hay nhỏ — đều giữ nguyên tỉ lệ này', 800, 268, {
            size: 20,
            weight: 500,
            color: PALETTE.inkDim,
            align: 'center',
            alpha: st.formulaCardAlpha,
          });
        }

        // Call-and-response scale circles visibly bouncing on alternating beats!
        if (st.scalePulseAlpha > 0.01) {
          const bSmall = info.beatInBar % 2 === 0 && t >= 15.0 ? Math.exp(-info.phase * 7) : 0;
          const bLarge = info.beatInBar % 2 === 1 && t >= 15.5 ? Math.exp(-info.phase * 7) : 0;
          drawCircle(ctx, 1300, 234 - bSmall * 14, 34 * (1 + bSmall * 0.24), {
            stroke: PALETTE.green,
            fill: 'rgba(82, 183, 136, 0.16)',
            lineWidth: 3,
            alpha: st.scalePulseAlpha,
            glow: bSmall > 0.35 ? PALETTE.green : false,
          });
          glyph(ctx, 'Nhỏ · Cao', 1300, 294, { size: 17, color: PALETTE.green, align: 'center', alpha: st.scalePulseAlpha });

          drawCircle(ctx, 1500, 234 - bLarge * 10, 70 * (1 + bLarge * 0.18), {
            stroke: PALETTE.blue,
            fill: 'rgba(122, 162, 247, 0.14)',
            lineWidth: 3,
            alpha: st.scalePulseAlpha,
            glow: bLarge > 0.35 ? PALETTE.blue : false,
          });
          glyph(ctx, 'Lớn · Trầm', 1500, 326, { size: 17, color: PALETTE.blue, align: 'center', alpha: st.scalePulseAlpha });
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 3 LAYER (20 - 32s): Archimedes Beat-Snap Polygon Doubling
      // ---------------------------------------------------------------------
      if (st.act3Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act3Alpha;

        const sideCounts = [6, 12, 24, 48, 96];
        const stageIdx = clamp(Math.floor(st.polyStage), 0, sideCounts.length - 1);
        const n = sideCounts[stageIdx];
        const cx = 580;
        const cy = 515;
        const R = 215 + barPulse * 6;

        const lowerBound = (n * Math.sin(Math.PI / n)).toFixed(5);
        const upperBound = (n * Math.tan(Math.PI / n)).toFixed(5);

        // Bar-beat shockwave ring around Archimedes circle
        const barAge = (t - 20.0) % grid.secPerBar;
        if (barAge < 0.7 && t < 30.0) {
          const u = barAge / 0.7;
          drawCircle(ctx, cx, cy, 215 + u * 65, {
            stroke: PALETTE.amber,
            lineWidth: (1 - u) * 3,
            alpha: (1 - u) * 0.55,
          });
        }

        drawPolygon(ctx, getPolygonVertices(cx, cy, R, n, true), {
          stroke: PALETTE.red,
          fill: 'rgba(224, 108, 117, 0.06)',
          lineWidth: 2.8,
          progress: st.polyRevealP,
        });

        drawCircle(ctx, cx, cy, R, {
          stroke: PALETTE.blue,
          lineWidth: 3.5,
          progress: st.archCircleP,
          glow: PALETTE.blue,
        });

        drawPolygon(ctx, getPolygonVertices(cx, cy, R, n, false), {
          stroke: PALETTE.green,
          fill: 'rgba(82, 183, 136, 0.12)',
          lineWidth: 2.8,
          progress: st.polyRevealP,
        });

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

          glyph(ctx, n === 96 ? '223/71  <  π  <  22/7   (3.1408 < π < 3.1429)' : 'Mỗi ô nhịp gấp đôi số cạnh — siết chặt π', 1280, 665, {
            size: 20,
            weight: 600,
            family: n === 96 ? FONT_MONO : FONT_SANS,
            color: n === 96 ? PALETTE.amber : PALETTE.inkDim,
            align: 'center',
            alpha: st.archPanelAlpha,
          });

          const archMan = new Stickman({
            x: 1745,
            y: 745 - (st.archJumpP <= 0 || st.archJumpP >= 1 ? beatBobOffset(t, 6) : 0),
            scale: 0.85,
            facing: -1,
            profile: 'white',
          });
          archMan.opacity = st.archPanelAlpha * st.act3Alpha;
          if (st.archJumpP > 0 && st.archJumpP < 1) archMan.jump(st.archJumpP);
          else archMan.pointAt(cx + 215, cy);
          archMan.draw(ctx);
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 4 LAYER (32 - 44s): Monte Carlo 16th-Note Pentatonic Jam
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
          lineWidth: 2.5 + qPulse * 1.2,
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
            if (age < 0.22) {
              drawCircle(ctx, px, py, 6 + (age / 0.22) * 18, {
                stroke: d.inside ? PALETTE.green : PALETTE.red,
                lineWidth: 1.5,
                alpha: 1 - age / 0.22,
              });
            }
            const rad = age < 0.14 ? lerp(8.0, 4.3, age / 0.14) : 4.3;
            drawCircle(ctx, px, py, rad, {
              fill: d.inside ? PALETTE.green : PALETTE.red,
              stroke: false,
            });
          }
        }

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

        drawRect(ctx, 960, 195, 720, 138, {
          fill: 'rgba(20, 23, 30, 0.88)',
          stroke: '#2e3545',
          lineWidth: 2,
          radius: 16,
        });
        glyph(ctx, `Trong tròn: ${inNow}   /   Tổng: ${shown}`, 1005, 245, {
          size: 25,
          weight: 600,
          family: FONT_MONO,
          color: PALETTE.green,
        });
        glyph(ctx, `π  ≈  4 × (Trong / Tổng)  =  ${shown > 0 ? lastEst.toFixed(4) : '0.0000'}`, 1005, 300, {
          size: 29,
          weight: 700,
          family: FONT_MONO,
          color: PALETTE.amber,
        });

        if (st.mcStickAlpha > 0.01) {
          const thrower = new Stickman({
            x: 830,
            y: 745 - beatBobOffset(t, 7),
            scale: 0.86,
            facing: -1,
            profile: 'white',
          });
          thrower.opacity = st.mcStickAlpha * st.act4Alpha;
          thrower.pointAt(mcCx, mcCy);
          thrower.draw(ctx);
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 5 LAYER (44 - 52s): Beat-Cut Area Proof (S = π r²)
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

        // Beat slam flash at 48.00s
        if (t >= 48.0 && t < 48.8) {
          const u = (t - 48.0) / 0.8;
          drawRect(ctx, rectCenterX - 310 - u * 40, rectCenterY - 120 - u * 30, 620 + u * 80, 240 + u * 60, {
            stroke: PALETTE.green,
            lineWidth: (1 - u) * 4,
            radius: 14,
            alpha: (1 - u) * 0.75,
          });
        }

        for (let i = 0; i < wedges; i++) {
          const isEven = i % 2 === 0;
          const revealU = clamp(st.sliceP * wedges - i * 0.45, 0, 1);
          if (revealU <= 0) continue;

          const cAngle = -Math.PI / 2 + i * dTheta + dTheta / 2;
          const tx = rowOffset + i * stepX;
          const ty = isEven ? rectCenterY + hWedge * 0.5 : rectCenterY - hWedge * 0.5;
          const targetAngle = isEven ? -Math.PI / 2 : Math.PI / 2;

          const curX = lerp(circCx, tx, st.unfoldP);
          const curY = lerp(circCy, ty, st.unfoldP);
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

        if (st.unfoldP > 0.05) {
          drawCircle(ctx, circCx, circCy, R, {
            stroke: 'rgba(255,255,255,0.12)',
            lineWidth: 1.8,
            dash: [6, 6],
          });
        }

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

        const areaMan = new Stickman({
          x: lerp(615, 760, st.unfoldP),
          y: 745 - (st.unfoldP >= 0.99 ? beatBobOffset(t, 5) : 0),
          scale: 0.90,
          facing: 1,
          profile: 'white',
        });
        areaMan.opacity = st.act5Alpha;
        if (st.unfoldP > 0.05 && st.unfoldP < 0.96) areaMan.push(t);
        else areaMan.pointAt(rectCenterX, rectCenterY);
        areaMan.draw(ctx);

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 6 LAYER (52 - 60s): 16-Digit Pi Arpeggio & Rhythm Finale
      // ---------------------------------------------------------------------
      if (st.act6Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act6Alpha;

        const totalShow = Math.floor(PI_DIGITS.length * st.spiralP);
        const spiralDim = 1 - 0.58 * st.finaleAlpha;
        for (let i = 0; i < totalShow; i++) {
          const ch = PI_DIGITS[i];
          const a = i * 0.34 - Math.PI / 2 + t * 0.04;
          const rad = 120 + i * 5.2 + qPulse * 4;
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

        // 16 digits of π lit sequentially on 8th-note beats!
        if (st.activeDigitIdx >= 0) {
          for (let j = 0; j < PI_FIRST_16.length; j++) {
            const lit = j <= st.activeDigitIdx;
            const current = j === st.activeDigitIdx;
            const px = 330 + j * 84;
            const py = 195;
            glyph(ctx, String(PI_FIRST_16[j]), px, py, {
              size: current ? 48 : 30,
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

        if (st.finaleAlpha > 0.01) {
          drawSpotlight(ctx, 960, 445, 340 + qPulse * 35, 220 + barPulse * 20, PALETTE.amber, 0.14 * st.finaleAlpha);
          glyph(ctx, 'π', 960, 405, {
            size: 165 + qPulse * 6,
            weight: 700,
            family: FONT_MATH,
            color: PALETTE.amber,
            align: 'center',
            baseline: 'middle',
            alpha: st.finaleAlpha,
            glow: PALETTE.amber,
            glowBlur: 28,
          });
          glyph(ctx, 'π  —  NHỊP ĐIỆU VÔ TẬN CỦA HÌNH TRÒN', 960, 540, {
            size: 38,
            weight: 700,
            color: PALETTE.ink,
            align: 'center',
            alpha: st.finaleAlpha,
          });

          const endMan = new Stickman({
            x: 1735,
            y: 755 - (st.finaleJumpP >= 1 ? beatBobOffset(t, 4) : 0),
            scale: 0.94,
            facing: -1,
            profile: 'white',
          });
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
        { start: 0.25, end: 4.0, text: 'Số Pi có phải chỉ là 3,14? Đúng nhịp 4 giây, cú đập mở khóa chuỗi vô tận!' },
        { start: 4.15, end: 7.8, text: '3,1415926535... chạy mãi theo nhịp điệu của hình học.' },
        { start: 8.1, end: 13.8, text: 'Đặt đường tròn đường kính d = 1 lên thước và lăn trọn 8 phách.' },
        { start: 14.0, end: 19.6, text: 'Một vòng chạm đúng π — hình nhỏ nốt cao, hình lớn nốt trầm vẫn chung tỉ lệ C / d.' },
        { start: 20.1, end: 25.8, text: 'Cứ mỗi ô nhịp, Archimedes lại nhân đôi số cạnh đa giác nội và ngoại tiếp.' },
        { start: 26.0, end: 31.6, text: 'Chạm mốc 96 cạnh, giá trị của π bị khóa chặt trong khoảng 223/71 đến 22/7.' },
        { start: 32.1, end: 37.8, text: 'Mưa Monte Carlo rơi đều theo phách 16: mỗi chấm chạm vang lên nốt ngũ cung Rê trưởng.' },
        { start: 38.0, end: 43.6, text: 'Hàng trăm nốt nhạc xác suất hòa quyện và hội tụ thẳng về 3,14159.' },
        { start: 44.1, end: 48.0, text: 'Cắt hình tròn thành 16 múi theo tiết tấu rồi khớp chặt thành hình chữ nhật.' },
        { start: 48.2, end: 51.7, text: 'Chiều cao r nhân đáy πr — chứng minh ngay công thức diện tích πr².' },
        { start: 52.0, end: 56.2, text: '16 chữ số đầu của π vang lên thành câu rải ngũ cung cùng beat 120 BPM.' },
        { start: 56.4, end: 59.8, text: 'Clockwork × Geo-Sound: khi toán học và âm nhạc đập chung một nhịp.' },
      ],
    })
  );

  player.bindTimeline(tl, t0);
  return tl;
}

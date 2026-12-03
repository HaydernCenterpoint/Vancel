/**
 * The Hidden Architecture of Pi — 5-Minute English Math Documentary
 *
 * Pure @median-lab Obsidian aesthetic — ZERO stickman, pure math & geometry.
 * Showcases Clockwork v5 (`Morph`, `drawOdometer`, `project3D`, `Shapes`,
 * `SubtitleLayer`) paired with SoundForge v3 (`AmbientPad v3` generative
 * melody, 27 physical SFX presets incl. chalk-write / erase-rub / paper-slide /
 * place-soft / swell-emphasis / bubble-rise, anti-repetition seed rotation,
 * and -13.5 LUFS mastering).
 */
import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import {
  FONT_MATH,
  FONT_MONO,
  FONT_SANS,
  drawOdometer,
  glyph,
} from '../src/effects/text.js';
import {
  drawArc,
  drawArrow,
  drawChapterCard,
  drawCircle,
  drawDimensionBracket,
  drawLine,
  drawSpotlight,
} from '../src/mobject/Shapes.js';
import { createMorph, drawMorph } from '../src/mobject/Morph.js';
import { project3D } from '../src/mobject/Cube3D.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';
import { TIMING, findWordTime } from './pi-5min-en-timing.js';

export const meta = {
  id: 'pi-5min-en',
  title: 'The Hidden Architecture of Pi (5-Min · No Stickman · SoundForge v3)',
  duration: TIMING.duration,
  fps: 30,
  voiceover: 'assets/vo/pi-5min-en-vo.wav',
  ambient: { key: 'D', db: -23, seed: 314159, melody: true, targetLufs: -13.5 },
};

const M = {
  chalk: '#ebebeb',
  dim: '#949494',
  muted: '#525252',
  ghost: '#232323',
  blue: '#6b8cae',
  gold: '#d4b46a',
  red: '#c96b6b',
  teal: '#5ea8a0',
  white: '#f8fafc',
};

const TAU = Math.PI * 2;

function regularPolyPts(cx, cy, r, sides, circumscribed = false) {
  const rad = circumscribed ? r / Math.cos(Math.PI / sides) : r;
  const rot = -Math.PI / 2 + (circumscribed ? Math.PI / sides : 0);
  const pts = [];
  for (let i = 0; i < sides; i++) {
    const a = rot + (i / sides) * TAU;
    pts.push({ x: cx + Math.cos(a) * rad, y: cy + Math.sin(a) * rad });
  }
  return pts;
}

function easeOutCubic(x) {
  const u = clamp(x, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

function easeInOutCubic(x) {
  const u = clamp(x, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

/** Precompute deterministic Monte Carlo darts so render(ctx, t) is O(k) & pure. */
function buildMonteCarloDarts(count = 600, seed = 314159) {
  const rng = mulberry32(seed);
  const darts = [];
  let hits = 0;
  for (let i = 0; i < count; i++) {
    const x = rng();
    const y = rng();
    const inside = x * x + y * y <= 1;
    if (inside) hits++;
    darts.push({ x, y, inside, est: (4 * hits) / (i + 1) });
  }
  return darts;
}

/** Precompute deterministic Buffon needles across parallel plank seams. */
function buildBuffonNeedles(count = 240, seed = 1777) {
  const rng = mulberry32(seed);
  const needles = [];
  let crossings = 0;
  // 5 horizontal plank rows, spacing = 1.0 in normalized units (seams at y = 0,1,2,3,4); needle length L = 1.0
  for (let i = 0; i < count; i++) {
    const x = 0.06 + rng() * 0.88;
    const y = rng() * 4.0; // across 4 plank bands [0 .. 4]
    const theta = rng() * Math.PI;
    const dy = 0.5 * Math.sin(theta);
    const y1 = y - dy;
    const y2 = y + dy;
    const crosses = Math.floor(y1) !== Math.floor(y2);
    if (crosses) crossings++;
    const est = crossings > 0 ? (2 * (i + 1)) / crossings : 3.0;
    needles.push({ x, y, theta, crosses, est });
  }
  return needles;
}

/** Precompute Leibniz partial sums & Basel partial sums. */
function buildSeriesData(leibnizN = 40, baselN = 32) {
  const leibniz = [];
  let sL = 0;
  for (let k = 0; k < leibnizN; k++) {
    sL += (k % 2 === 0 ? 1 : -1) / (2 * k + 1);
    leibniz.push({ k: k + 1, sum: sL, piEst: sL * 4 });
  }
  const basel = [];
  let sB = 0;
  for (let n = 1; n <= baselN; n++) {
    sB += 1 / (n * n);
    basel.push({ n, sum: sB, piEst: Math.sqrt(sB * 6) });
  }
  return { leibniz, basel };
}

export default function pi5MinEn(player, { t0 = 0 } = {}) {
  const S = TIMING.scenes;
  const tl = createTimeline({ t0 });

  // Precomputed geometry & datasets (deterministic, zero per-frame allocation)
  const ARCH_CX = 610;
  const ARCH_CY = 475;
  const ARCH_R = 235;
  const POLY_STAGES = [6, 12, 24, 48, 96];
  const inMorphs = [];
  const outMorphs = [];
  for (let i = 0; i < POLY_STAGES.length - 1; i++) {
    inMorphs.push(
      createMorph(
        regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, POLY_STAGES[i], false),
        regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, POLY_STAGES[i + 1], false),
        { samples: 120, closed: true }
      )
    );
    outMorphs.push(
      createMorph(
        regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, POLY_STAGES[i], true),
        regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, POLY_STAGES[i + 1], true),
        { samples: 120, closed: true }
      )
    );
  }
  // Final morph: 96-gon -> true circle
  const circlePts = regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, 120, false);
  inMorphs.push(createMorph(regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, 96, false), circlePts, { samples: 120, closed: true }));
  outMorphs.push(createMorph(regularPolyPts(ARCH_CX, ARCH_CY, ARCH_R, 96, true), circlePts, { samples: 120, closed: true }));

  const DARTS = buildMonteCarloDarts(600, 314159);
  const NEEDLES = buildBuffonNeedles(240, 1777);
  const SERIES = buildSeriesData(40, 32);

  // =========================================================================
  // Dense SoundForge v3 Tactile Audio Choreography (~35 cues/min)
  // Uses all 6 new v3 presets + anti-repetition automatic seed rotation
  // =========================================================================
  const addChapterAudio = (sc) => {
    sfx(tl, 'swell-emphasis', sc.start + 0.85, { align: 'apex', dur: 1.25, apex: 0.85, volume: 0.42 });
    sfx(tl, 'paper-slide', sc.start + 0.15, { volume: 0.36, pan: -0.08 });
    sfx(tl, 'place-soft', sc.start + sc.leadIn - 0.15, { volume: 0.40 });
  };

  // --- Act 0: Hook ---
  sfx(tl, 'sub-drop', 0.15, { volume: 0.42 });
  sfx(tl, 'chalk-write', findWordTime('s01-hook', 'Pi', 0, 1.4), { volume: 0.48, pan: -0.05 });
  sfx(tl, 'chime', findWordTime('s01-hook', 'three', 0, 3.0), { note: 'D4', volume: 0.45 });
  sfx(tl, 'tick', findWordTime('s01-hook', 'one', 0, 3.5), { volume: 0.32 });
  sfx(tl, 'tick', findWordTime('s01-hook', 'four', 0, 4.0), { volume: 0.34 });
  sfx(tl, 'draw-stroke', findWordTime('s01-hook', 'roll', 0, 6.2), { dur: 0.65, volume: 0.42 });
  sfx(tl, 'whoosh', findWordTime('s01-hook', 'traces', 0, 9.0), { align: 'apex', dur: 0.4, volume: 0.40 });
  sfx(tl, 'place-soft', findWordTime('s01-hook', 'simple', 0, 11.5), { volume: 0.36 });
  sfx(tl, 'swell-emphasis', findWordTime('s01-hook', 'except', 0, 15.0), { align: 'apex', dur: 1.1, apex: 0.72, volume: 0.45 });
  sfx(tl, 'bubble-rise', findWordTime('s01-hook', 'bell', 0, 18.0), { volume: 0.38, pan: -0.14 });
  sfx(tl, 'pop-soft', findWordTime('s01-hook', 'pendulums', 0, 20.5), { volume: 0.36, pan: 0.0 });
  sfx(tl, 'pop-soft', findWordTime('s01-hook', 'fractions', 0, 22.0), { volume: 0.36, pan: 0.08 });
  sfx(tl, 'chime', findWordTime('s01-hook', 'prime', 0, 23.8), { note: 'A4', volume: 0.46, pan: 0.12 });
  sfx(tl, 'erase-rub', S['s01-hook'].end - 0.65, { volume: 0.34 });

  // --- Act I: Archimedes Polygon Squeeze ---
  const sc1 = S['s02-archimedes'];
  addChapterAudio(sc1);
  sfx(tl, 'chalk-write', findWordTime('s02-archimedes', 'archimedes', 0, 3.2), { volume: 0.44 });
  sfx(tl, 'place-soft', findWordTime('s02-archimedes', 'trap', 0, 8.0), { volume: 0.44 });
  sfx(tl, 'draw-stroke', findWordTime('s02-archimedes', 'inside', 0, 11.5), { dur: 0.45, volume: 0.38, pan: -0.1 });
  sfx(tl, 'draw-stroke', findWordTime('s02-archimedes', 'outside', 0, 14.5), { dur: 0.45, volume: 0.38, pan: 0.1 });
  sfx(tl, 'pop-soft', findWordTime('s02-archimedes', 'hexagon', 0, 21.0), { volume: 0.40 });
  sfx(tl, 'swish', findWordTime('s02-archimedes', 'double', 0, 27.5), { align: 'apex', dur: 0.32, volume: 0.38 });
  sfx(tl, 'tick', findWordTime('s02-archimedes', 'twelve', 0, 29.0), { volume: 0.42 });
  sfx(tl, 'tick', findWordTime('s02-archimedes', 'twenty', 0, 30.2), { volume: 0.42 });
  sfx(tl, 'tick', findWordTime('s02-archimedes', 'forty', 0, 31.4), { volume: 0.44 });
  sfx(tl, 'bubble-rise', findWordTime('s02-archimedes', 'melt', 0, 35.0), { volume: 0.38 });
  sfx(tl, 'swell-emphasis', findWordTime('s02-archimedes', 'ninety', 0, 39.0), { align: 'apex', dur: 1.15, apex: 0.78, volume: 0.44 });
  sfx(tl, 'chime', findWordTime('s02-archimedes', 'curvature', 0, 46.0), { note: 'F4', volume: 0.48 });
  sfx(tl, 'erase-rub', sc1.end - 0.6, { volume: 0.34 });

  // --- Act II: Monte Carlo ---
  const sc2 = S['s03-montecarlo'];
  addChapterAudio(sc2);
  sfx(tl, 'chalk-write', findWordTime('s03-montecarlo', 'square', 0, 6.2), { volume: 0.44 });
  sfx(tl, 'draw-stroke', findWordTime('s03-montecarlo', 'quarter', 0, 8.2), { dur: 0.5, volume: 0.40 });
  sfx(tl, 'place-soft', findWordTime('s03-montecarlo', 'area', 0, 11.2), { volume: 0.38 });
  const rainT = findWordTime('s03-montecarlo', 'rain', 0, 16.0);
  // Tactile dart landing cascade (anti-repetition rotates every seed automatically!)
  for (let i = 0; i < 16; i++) {
    const dt = rainT + i * 1.15 + (i % 3) * 0.12;
    if (dt < sc2.end - 1.5) {
      sfx(tl, i % 4 === 0 ? 'bubble-rise' : 'pop-soft', dt, {
        volume: 0.24 + (i % 3) * 0.05,
        pan: ((i % 5) - 2) * 0.08,
      });
    }
  }
  sfx(tl, 'chime', findWordTime('s03-montecarlo', 'settles', 0, 36.0), { note: 'D5', volume: 0.46 });
  sfx(tl, 'paper-slide', sc2.end - 0.55, { volume: 0.34 });

  // --- Act III: Buffon's Needle ---
  const sc3 = S['s04-buffon'];
  addChapterAudio(sc3);
  sfx(tl, 'chalk-write', findWordTime('s04-buffon', 'floor', 0, 7.0), { volume: 0.42 });
  sfx(tl, 'place-soft', findWordTime('s04-buffon', 'needle', 0, 11.0), { volume: 0.44 });
  sfx(tl, 'swell-emphasis', findWordTime('s04-buffon', 'missing', 0, 15.5), { align: 'apex', dur: 1.0, apex: 0.7, volume: 0.42 });
  const dropT = findWordTime('s04-buffon', 'hundreds', 0, 23.0);
  for (let i = 0; i < 12; i++) {
    const dt = dropT + i * 1.1;
    if (dt < sc3.end - 1.5) {
      sfx(tl, i % 3 === 0 ? 'place-soft' : 'tick', dt, {
        volume: 0.26 + (i % 2) * 0.06,
        pan: ((i % 5) - 2) * 0.09,
      });
    }
  }
  sfx(tl, 'chime', findWordTime('s04-buffon', 'rotations', 0, 38.0), { note: 'G4', volume: 0.48 });
  sfx(tl, 'erase-rub', sc3.end - 0.6, { volume: 0.34 });

  // --- Act IV: Infinite Series & Basel ---
  const sc4 = S['s05-infinite'];
  addChapterAudio(sc4);
  const leibT = findWordTime('s05-infinite', 'start', 0, 5.0);
  for (let i = 0; i < 8; i++) {
    sfx(tl, 'tick', leibT + i * 1.25, { volume: 0.32, pan: (i % 2 === 0 ? -0.1 : 0.1) });
  }
  sfx(tl, 'bubble-rise', findWordTime('s05-infinite', 'spiraling', 0, 16.0), { volume: 0.40 });
  sfx(tl, 'paper-slide', findWordTime('s05-infinite', 'euler', 0, 20.5), { volume: 0.40 });
  sfx(tl, 'chalk-write', findWordTime('s05-infinite', 'square', 0, 25.0), { volume: 0.44 });
  sfx(tl, 'pop-soft', findWordTime('s05-infinite', 'fourth', 0, 28.0), { volume: 0.38 });
  sfx(tl, 'pop-soft', findWordTime('s05-infinite', 'ninth', 0, 29.0), { volume: 0.38 });
  sfx(tl, 'pop-soft', findWordTime('s05-infinite', 'sixteenth', 0, 30.0), { volume: 0.38 });
  sfx(tl, 'swell-emphasis', findWordTime('s05-infinite', 'squared', 0, 35.5), { align: 'apex', dur: 1.2, apex: 0.78, volume: 0.48 });
  sfx(tl, 'chord-reveal', findWordTime('s05-infinite', 'six', 1, 37.5), { note: 'D4', volume: 0.45 });
  sfx(tl, 'erase-rub', sc4.end - 0.6, { volume: 0.34 });

  // --- Act V: Rotation, Waves & Fourier ---
  const sc5 = S['s06-rotation'];
  addChapterAudio(sc5);
  sfx(tl, 'whoosh', findWordTime('s06-rotation', 'spin', 0, 10.5), { align: 'apex', dur: 0.42, volume: 0.38 });
  sfx(tl, 'draw-stroke', findWordTime('s06-rotation', 'sine', 0, 13.0), { dur: 0.6, volume: 0.40 });
  sfx(tl, 'place-soft', findWordTime('s06-rotation', 'spring', 0, 19.5), { volume: 0.42 });
  sfx(tl, 'pop-soft', findWordTime('s06-rotation', 'corners', 0, 26.0), { volume: 0.40 });
  const epT = findWordTime('s06-rotation', 'epicycles', 0, 29.0);
  sfx(tl, 'tick', epT + 0.5, { volume: 0.36 });
  sfx(tl, 'tick', epT + 1.3, { volume: 0.38 });
  sfx(tl, 'tick', epT + 2.1, { volume: 0.40 });
  sfx(tl, 'bubble-rise', epT + 3.2, { volume: 0.42 });
  sfx(tl, 'chime', findWordTime('s06-rotation', 'beat', 0, 40.0), { note: 'A4', volume: 0.48 });
  sfx(tl, 'paper-slide', sc5.end - 0.6, { volume: 0.34 });

  // --- Act VI: Gaussian Bell Curve & Euler's Identity ---
  const sc6 = S['s07-gaussian'];
  addChapterAudio(sc6);
  sfx(tl, 'chalk-write', findWordTime('s07-gaussian', 'bell', 0, 5.5), { volume: 0.44 });
  sfx(tl, 'chime', findWordTime('s07-gaussian', 'root', 0, 13.0), { note: 'F4', volume: 0.45 });
  sfx(tl, 'whoosh-big', findWordTime('s07-gaussian', 'lifts', 0, 20.5), { align: 'apex', dur: 0.65, volume: 0.44 });
  sfx(tl, 'bubble-rise', findWordTime('s07-gaussian', 'slice', 0, 25.0), { volume: 0.40 });
  sfx(tl, 'paper-slide', findWordTime('s07-gaussian', 'euler', 0, 32.5), { volume: 0.40 });
  sfx(tl, 'swell-emphasis', findWordTime('s07-gaussian', 'zero', 0, 37.0), { align: 'apex', dur: 1.25, apex: 0.8, volume: 0.48 });
  sfx(tl, 'chord-reveal', findWordTime('s07-gaussian', 'zero', 0, 37.2), { note: 'C4', volume: 0.46 });
  sfx(tl, 'erase-rub', sc6.end - 0.6, { volume: 0.34 });

  // --- Finale: Synthesis ---
  const sc7 = S['s08-synthesis'];
  addChapterAudio(sc7);
  const orbT = sc7.start + sc7.leadIn + 1.0;
  for (let i = 0; i < 6; i++) {
    sfx(tl, 'pop-soft', orbT + i * 1.45, { volume: 0.34, pan: ((i % 3) - 1) * 0.12 });
  }
  sfx(tl, 'swell-emphasis', findWordTime('s08-synthesis', 'universal', 0, 18.0), { align: 'apex', dur: 1.4, apex: 0.85, volume: 0.48 });
  sfx(tl, 'chord-reveal', findWordTime('s08-synthesis', 'three', 0, 22.0), { note: 'D4', volume: 0.50 });
  sfx(tl, 'chime', sc7.end - 2.4, { note: 'A4', volume: 0.38 });

  player.bindTimeline(tl, t0);

  // Word-highlighted Obsidian Subtitles (bottom safe zone)
  player.add(
    new SubtitleLayer({
      segments: TIMING.subtitles,
      fade: 0.14,
      fontSize: 32,
      font: `600 32px ${FONT_SANS}`,
      color: '#f2f2f2',
      highlightColor: M.gold,
      shadow: true,
      maxWidth: 0.78,
      bottomOffset: 58,
      lineHeight: 1.32,
      wordHighlight: true,
      zIndex: 100,
    })
  );

  // =========================================================================
  // Helper: Act envelope & Chapter Card timing
  // =========================================================================
  function actAlpha(sc, t, hasCard = true) {
    if (t < sc.start || t > sc.end) return { cardP: 0, cardA: 0, bodyA: 0, bodyT: 0 };
    const local = t - sc.start;
    const rem = sc.end - t;
    const fadeOut = smoothstep(0, 0.55, rem);
    if (!hasCard) {
      return { cardP: 0, cardA: 0, bodyA: smoothstep(0, 0.5, local) * fadeOut, bodyT: local };
    }
    const cardDur = sc.leadIn;
    const cardP = clamp(local / Math.max(0.5, cardDur - 0.35), 0, 1);
    const cardA = smoothstep(0, 0.35, local) * (1 - smoothstep(cardDur - 0.45, cardDur, local));
    const bodyT = Math.max(0, local - (cardDur - 0.25));
    const bodyA = smoothstep(cardDur - 0.3, cardDur + 0.35, local) * fadeOut;
    return { cardP, cardA, bodyA, bodyT };
  }

  // =========================================================================
  // Pure Deterministic Render Layer (ZERO Stickman)
  // =========================================================================
  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;

      // Obsidian void background + subtle radial ambient depth
      ctx.fillStyle = PALETTE?.bg || '#080808';
      ctx.fillRect(0, 0, 1920, 1080);
      drawSpotlight(ctx, 960, 440, 740, 480, 'rgba(255,255,255,0.025)', 1);

      // Subtle top-left act progress bar (whisper quiet)
      const prog = clamp(t / Math.max(1, TIMING.duration), 0, 1);
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, 0, 1920, 3);
      ctx.fillStyle = M.gold;
      ctx.fillRect(0, 0, 1920 * prog, 3);
      ctx.restore();

      // -------------------------------------------------------------------
      // ACT 0: HOOK (0 .. 29.79s)
      // -------------------------------------------------------------------
      {
        const sc = S['s01-hook'];
        const { bodyA, bodyT } = actAlpha(sc, t, false);
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const rollStart = findWordTime('s01-hook', 'roll', 0, 5.5) - sc.start;
          const exceptStart = findWordTime('s01-hook', 'except', 0, 15.0) - sc.start;

          // Hero π + rolling odometer
          const heroLift = easeInOutCubic((bodyT - rollStart + 0.5) / 1.2);
          const heroY = lerp(420, 190, heroLift);
          const heroScale = lerp(1.0, 0.58, heroLift);
          drawSpotlight(ctx, 960, heroY, 260 * heroScale, 170 * heroScale, M.gold, 0.09);
          glyph(ctx, 'π', 960, heroY, {
            size: Math.round(210 * heroScale),
            math: true,
            weight: 700,
            color: M.white,
            glow: M.gold,
            glowBlur: 24,
            alpha: smoothstep(0.15, 0.9, bodyT),
          });

          const odoVal = lerp(3.0, 3.14159, easeOutCubic((bodyT - 1.2) / 3.0));
          drawOdometer(ctx, odoVal, 960, heroY + Math.round(135 * heroScale), {
            decimals: 5,
            minDigits: 1,
            carry: true,
            size: Math.round(54 * heroScale),
            color: M.gold,
            alpha: smoothstep(0.8, 1.8, bodyT) * (1 - 0.35 * heroLift),
          });

          // Rolling unit circle unrolling onto number line
          const rollAlpha = smoothstep(rollStart - 0.5, rollStart + 0.4, bodyT) * (1 - smoothstep(exceptStart - 0.4, exceptStart + 0.4, bodyT));
          if (rollAlpha > 0.01) {
            ctx.save();
            ctx.globalAlpha *= rollAlpha;
            const r = 82;
            const lineY = 580;
            const x0 = 560;
            const unitPx = r * 2; // diameter = 1 unit
            const rollP = easeInOutCubic((bodyT - rollStart) / 4.2);
            const dist = rollP * Math.PI * unitPx;
            const cx = x0 + dist;
            const cy = lineY - r;

            // Number line 0..4
            drawLine(ctx, x0 - 40, lineY, x0 + 3.6 * unitPx, lineY, { stroke: M.muted, lineWidth: 2 });
            for (let k = 0; k <= 3; k++) {
              const tx = x0 + k * unitPx;
              drawLine(ctx, tx, lineY - 10, tx, lineY + 10, { stroke: M.dim, lineWidth: 2 });
              glyph(ctx, String(k), tx, lineY + 34, { size: 24, family: FONT_MONO, color: M.dim });
            }
            // Traced gold segment [0 .. dist]
            drawLine(ctx, x0, lineY, cx, lineY, { stroke: M.gold, lineWidth: 5, glow: M.gold, glowBlur: 12 });

            // Rolling circle + rotating radius spoke
            drawCircle(ctx, cx, cy, r, { stroke: M.chalk, lineWidth: 3.5 });
            const angle = Math.PI / 2 + rollP * TAU;
            const px = cx + Math.cos(angle) * r;
            const py = cy + Math.sin(angle) * r;
            drawLine(ctx, cx, cy, px, py, { stroke: M.blue, lineWidth: 2.5 });
            drawCircle(ctx, px, py, 6, { fill: M.gold, stroke: null });

            // Mark π at end of roll
            const markA = smoothstep(0.82, 1.0, rollP);
            if (markA > 0.01) {
              const piX = x0 + Math.PI * unitPx;
              drawLine(ctx, piX, lineY - 18, piX, lineY + 18, { stroke: M.gold, lineWidth: 3, alpha: markA });
              glyph(ctx, 'π = 3.14159…', piX, lineY + 62, {
                size: 32,
                family: FONT_MONO,
                color: M.gold,
                alpha: markA,
              });
            }
            drawDimensionBracket(ctx, x0, lineY - 2 * r - 28, x0 + unitPx, lineY - 2 * r - 28, 'd = 1', {
              color: M.dim,
              fontSize: 22,
            });
            ctx.restore();
          }

          // Mystery teaser cards: Bell Curve · Pendulum · Infinite Sums · Primes
          const cardBaseA = smoothstep(exceptStart, exceptStart + 0.8, bodyT);
          if (cardBaseA > 0.01) {
            const items = [
              { sym: '∫ e⁻ˣ² dx', label: 'Bell Curves', color: M.teal, x: 380, delay: 0.6 },
              { sym: '2π√(m/k)', label: 'Oscillations', color: M.blue, x: 765, delay: 2.4 },
              { sym: '∑ 1/n²', label: 'Infinite Sums', color: M.gold, x: 1155, delay: 4.0 },
              { sym: 'ζ(2) = π²/6', label: 'Prime Numbers', color: M.red, x: 1540, delay: 5.6 },
            ];
            for (const it of items) {
              const ia = smoothstep(it.delay, it.delay + 0.7, bodyT - exceptStart) * cardBaseA;
              if (ia <= 0.01) continue;
              ctx.save();
              ctx.globalAlpha *= ia;
              const cy = 560;
              drawSpotlight(ctx, it.x, cy, 175, 110, it.color, 0.10);
              ctx.strokeStyle = 'rgba(255,255,255,0.14)';
              ctx.lineWidth = 1.5;
              ctx.beginPath();
              ctx.roundRect(it.x - 165, cy - 88, 330, 176, 16);
              ctx.stroke();
              glyph(ctx, it.sym, it.x, cy - 16, { size: 40, math: true, color: it.color, glow: it.color, glowBlur: 12 });
              glyph(ctx, it.label, it.x, cy + 44, { size: 22, color: M.dim });
              ctx.restore();
            }
          }
          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT I: ARCHIMEDES POLYGON SQUEEZE (uses createMorph / drawMorph + drawOdometer)
      // -------------------------------------------------------------------
      {
        const sc = S['s02-archimedes'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const dblT = findWordTime('s02-archimedes', 'double', 0, 27.0) - (sc.start + sc.leadIn);
          const n96T = findWordTime('s02-archimedes', 'ninety', 0, 39.0) - (sc.start + sc.leadIn);

          // Stage progression across 5 morph transitions: 6->12->24->48->96 (by n96T), then 96->circle
          let stageFloat = 0;
          if (bodyT > dblT) {
            const to96Dur = Math.max(4, n96T - dblT);
            if (bodyT <= n96T) {
              stageFloat = ((bodyT - dblT) / to96Dur) * 4.0;
            } else {
              stageFloat = clamp(4.0 + ((bodyT - n96T) / 3.5) * 0.99, 4.0, 4.99);
            }
          }
          const seg = Math.min(inMorphs.length - 1, Math.floor(stageFloat));
          const segU = easeInOutCubic(stageFloat - seg);
          const stageSides = [6, 12, 24, 48, 96];
          const curSides = stageSides[Math.min(stageSides.length - 1, Math.round(stageFloat))];

          // Reference true circle
          drawSpotlight(ctx, ARCH_CX, ARCH_CY, 290, 290, M.chalk, 0.05);
          drawCircle(ctx, ARCH_CX, ARCH_CY, ARCH_R, {
            stroke: M.chalk,
            lineWidth: 2.5,
            alpha: smoothstep(0.2, 1.2, bodyT),
          });

          // Inscribed polygon (Morph, blue)
          const inA = smoothstep(3.5, 5.0, bodyT);
          if (inA > 0.01) {
            drawMorph(ctx, inMorphs[seg], null, segU, {
              stroke: M.blue,
              fill: M.blue,
              fillAlpha: 0.09,
              lineWidth: 3.2,
              glow: M.blue,
              glowBlur: 10,
              alpha: inA,
            });
          }

          // Circumscribed polygon (Morph, gold)
          const outA = smoothstep(6.2, 7.8, bodyT);
          if (outA > 0.01) {
            drawMorph(ctx, outMorphs[seg], null, segU, {
              stroke: M.gold,
              lineWidth: 3.0,
              glow: M.gold,
              glowBlur: 10,
              alpha: outA,
            });
          }

          // Right-hand telemetry panel with dual rolling odometers
          const px = 1320;
          glyph(ctx, 'ARCHIMEDES SQUEEZE', px, 185, { size: 22, family: FONT_MONO, color: M.dim });
          glyph(ctx, `n = ${stageFloat >= 4.7 ? '∞' : curSides} sides`, px, 255, {
            size: 56,
            family: FONT_MONO,
            color: M.white,
            glow: M.gold,
            glowBlur: 14,
          });

          // Exact polygon bounds interpolated with the same segU as the on-screen morph
          let lowerBound;
          let upperBound;
          if (seg < 4) {
            const nA = stageSides[seg];
            const nB = stageSides[seg + 1];
            lowerBound = lerp(nA * Math.sin(Math.PI / nA), nB * Math.sin(Math.PI / nB), segU);
            upperBound = lerp(nA * Math.tan(Math.PI / nA), nB * Math.tan(Math.PI / nB), segU);
          } else {
            lowerBound = lerp(96 * Math.sin(Math.PI / 96), Math.PI, segU);
            upperBound = lerp(96 * Math.tan(Math.PI / 96), Math.PI, segU);
          }

          glyph(ctx, 'INSCRIBED LOWER BOUND', px, 365, { size: 20, family: FONT_MONO, color: M.blue });
          drawOdometer(ctx, lowerBound, px, 425, { decimals: 5, minDigits: 1, carry: true, size: 54, color: M.blue });

          glyph(ctx, '<   π   <', px, 505, { size: 38, math: true, color: M.chalk });

          glyph(ctx, 'CIRCUMSCRIBED UPPER BOUND', px, 585, { size: 20, family: FONT_MONO, color: M.gold });
          drawOdometer(ctx, upperBound, px, 645, { decimals: 5, minDigits: 1, carry: true, size: 54, color: M.gold });

          // Squeeze gap bar
          const gap = Math.max(0.0001, upperBound - lowerBound);
          const barW = 420;
          const gapFrac = clamp(gap / 0.5, 0.015, 1);
          drawLine(ctx, px - barW / 2, 735, px + barW / 2, 735, { stroke: M.ghost, lineWidth: 8 });
          drawLine(ctx, px - (barW * gapFrac) / 2, 735, px + (barW * gapFrac) / 2, 735, {
            stroke: M.teal,
            lineWidth: 8,
            glow: M.teal,
            glowBlur: 10,
          });
          glyph(ctx, `gap = ${gap.toFixed(4)}`, px, 775, { size: 22, family: FONT_MONO, color: M.dim });

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT II: MONTE CARLO DARTS (uses drawOdometer)
      // -------------------------------------------------------------------
      {
        const sc = S['s03-montecarlo'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const bx = 360;
          const by = 185;
          const bSize = 540;

          // Unit square + quarter circle
          ctx.strokeStyle = M.chalk;
          ctx.lineWidth = 3;
          ctx.strokeRect(bx, by, bSize, bSize);
          ctx.save();
          ctx.fillStyle = 'rgba(212,180,106,0.06)';
          ctx.beginPath();
          ctx.moveTo(bx, by + bSize);
          ctx.arc(bx, by + bSize, bSize, -Math.PI / 2, 0);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          drawArc(ctx, bx, by + bSize, bSize, -Math.PI / 2, 0, {
            stroke: M.gold,
            lineWidth: 3.5,
            glow: M.gold,
            glowBlur: 12,
          });
          glyph(ctx, 'Area = 1', bx + bSize - 76, by + 34, { size: 22, family: FONT_MONO, color: M.dim });
          glyph(ctx, 'π / 4', bx + 150, by + bSize - 130, { size: 42, math: true, color: M.gold, alpha: 0.7 });

          // Progressive dart rain
          const rainStart = Math.max(4, findWordTime('s03-montecarlo', 'rain', 0, 15.0) - (sc.start + sc.leadIn));
          const rainFrac = clamp((bodyT - rainStart) / Math.max(8, sc.duration - sc.leadIn - rainStart - 2.0), 0, 1);
          const count = Math.floor(Math.pow(rainFrac, 1.35) * DARTS.length);

          for (let i = 0; i < count; i++) {
            const d = DARTS[i];
            const dx = bx + d.x * bSize;
            const dy = by + (1 - d.y) * bSize;
            ctx.fillStyle = d.inside ? M.gold : 'rgba(107,140,174,0.48)';
            ctx.beginPath();
            ctx.arc(dx, dy, d.inside ? 3.8 : 3.0, 0, TAU);
            ctx.fill();
          }

          // Telemetry right panel
          const rx = 1330;
          glyph(ctx, 'MONTE CARLO ESTIMATOR', rx, 205, { size: 22, family: FONT_MONO, color: M.dim });
          glyph(ctx, 'π ≈ 4 × (hits / total)', rx, 275, { size: 36, math: true, color: M.chalk });

          const curEst = count > 0 ? DARTS[count - 1].est : 3.0;
          drawOdometer(ctx, curEst, rx, 405, {
            decimals: 4,
            minDigits: 1,
            carry: true,
            size: 76,
            color: M.gold,
            glow: M.gold,
            glowBlur: 16,
          });

          const hits = count > 0 ? Math.round((curEst * count) / 4) : 0;
          glyph(ctx, `darts: ${count}   ·   inside: ${hits}`, rx, 515, {
            size: 26,
            family: FONT_MONO,
            color: M.dim,
          });

          // Mini convergence sparkline
          const sx = rx - 240;
          const sy = 670;
          const sw = 480;
          const sh = 140;
          drawLine(ctx, sx, sy, sx + sw, sy, { stroke: M.muted, lineWidth: 1.5 });
          // Target π line (range 2.4 .. 3.8)
          const mapY = (v) => sy - clamp((v - 2.4) / 1.4, 0, 1) * sh;
          const piY = mapY(Math.PI);
          ctx.save();
          ctx.setLineDash([6, 6]);
          drawLine(ctx, sx, piY, sx + sw, piY, { stroke: M.gold, lineWidth: 1.5, alpha: 0.7 });
          ctx.restore();
          glyph(ctx, 'π', sx + sw + 20, piY, { size: 22, math: true, color: M.gold });

          if (count > 2) {
            ctx.beginPath();
            for (let i = 1; i < count; i += 2) {
              const px = sx + (i / DARTS.length) * sw;
              const py = mapY(DARTS[i].est);
              if (i === 1) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = M.teal;
            ctx.lineWidth = 2.6;
            ctx.stroke();
          }

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT III: BUFFON'S NEEDLE (parallel planks + falling needles + angle semicircle)
      // -------------------------------------------------------------------
      {
        const sc = S['s04-buffon'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const fx = 210;
          const fy = 180;
          const fw = 920;
          const plankH = 128;

          // 5 horizontal plank seams (4 bands)
          for (let row = 0; row <= 4; row++) {
            const y = fy + row * plankH;
            drawLine(ctx, fx, y, fx + fw, y, { stroke: 'rgba(235,235,235,0.48)', lineWidth: 2.5 });
          }
          drawDimensionBracket(ctx, fx - 38, fy, fx - 38, fy + plankH, 'L', { color: M.dim, fontSize: 22 });

          // Drop needles progressively
          const dropStart = Math.max(4, findWordTime('s04-buffon', 'needle', 0, 10.0) - (sc.start + sc.leadIn));
          const frac = clamp((bodyT - dropStart) / Math.max(8, sc.duration - sc.leadIn - dropStart - 2.5), 0, 1);
          const count = Math.max(1, Math.floor(Math.pow(frac, 1.3) * NEEDLES.length));

          let crossings = 0;
          for (let i = 0; i < count; i++) {
            const nd = NEEDLES[i];
            if (nd.crosses) crossings++;
            const cx = fx + nd.x * fw;
            const cy = fy + nd.y * plankH;
            const half = plankH * 0.5;
            const dx = Math.cos(nd.theta) * half;
            const dy = Math.sin(nd.theta) * half;
            drawLine(ctx, cx - dx, cy - dy, cx + dx, cy + dy, {
              stroke: nd.crosses ? M.gold : 'rgba(107,140,174,0.52)',
              lineWidth: nd.crosses ? 2.8 : 1.8,
              glow: nd.crosses ? M.gold : false,
              glowBlur: 8,
            });
          }

          // Right side: Buffon formula + odometer + hidden rotation semicircle
          const rx = 1475;
          glyph(ctx, "BUFFON'S NEEDLE (1777)", rx, 195, { size: 22, family: FONT_MONO, color: M.dim });
          glyph(ctx, 'P(cross) = 2 / π', rx, 265, { size: 42, math: true, color: M.chalk });

          const curEst = count > 4 ? NEEDLES[count - 1].est : 3.0;
          drawOdometer(ctx, curEst, rx, 375, {
            decimals: 4,
            minDigits: 1,
            carry: true,
            size: 68,
            color: M.gold,
            glow: M.gold,
            glowBlur: 14,
          });
          glyph(ctx, `dropped: ${count}  ·  crosses: ${crossings}`, rx, 455, {
            size: 23,
            family: FONT_MONO,
            color: M.dim,
          });

          // Hidden semicircle showing rotation angle θ ∈ [0, π]
          const scy = 665;
          const sr = 110;
          drawLine(ctx, rx - sr - 20, scy, rx + sr + 20, scy, { stroke: M.muted, lineWidth: 1.5 });
          drawArc(ctx, rx, scy, sr, Math.PI, 0, { stroke: M.teal, lineWidth: 3, glow: M.teal, glowBlur: 10 });
          const sweepA = ((bodyT * 0.9) % Math.PI);
          const ax = rx + Math.cos(Math.PI - sweepA) * sr;
          const ay = scy - Math.sin(sweepA) * sr;
          drawArrow(ctx, rx, scy, ax, ay, { stroke: M.gold, lineWidth: 3 });
          glyph(ctx, 'θ ∈ [0, π] — hidden rotation', rx, scy + 42, { size: 22, family: FONT_MONO, color: M.teal });

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT IV: INFINITE SERIES (Leibniz oscillation + Euler Basel Problem)
      // -------------------------------------------------------------------
      {
        const sc = S['s05-infinite'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const eulerSwitch = findWordTime('s05-infinite', 'euler', 0, 18.5) - (sc.start + sc.leadIn);
          const partAA = 1 - smoothstep(eulerSwitch - 0.5, eulerSwitch + 0.6, bodyT);
          const partBA = smoothstep(eulerSwitch - 0.2, eulerSwitch + 0.8, bodyT);

          // Part A: Leibniz oscillating convergence
          if (partAA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= partAA;
            glyph(ctx, 'π / 4  =  1 − 1/3 + 1/5 − 1/7 + 1/9 − …', 960, 175, {
              size: 46,
              math: true,
              color: M.chalk,
            });

            const gx = 240;
            const gy = 650;
            const gw = 1440;
            const gh = 340;
            const kCount = Math.max(1, Math.min(SERIES.leibniz.length, Math.floor(1 + (bodyT / Math.max(1, eulerSwitch - 1)) * SERIES.leibniz.length)));
            const mapY = (v) => gy - clamp((v - 0.55) / 0.55, 0, 1) * gh;
            const targetY = mapY(Math.PI / 4);

            drawLine(ctx, gx, gy, gx + gw, gy, { stroke: M.muted, lineWidth: 1.5 });
            ctx.save();
            ctx.setLineDash([8, 8]);
            drawLine(ctx, gx, targetY, gx + gw, targetY, { stroke: M.gold, lineWidth: 2, alpha: 0.85 });
            ctx.restore();
            glyph(ctx, 'π / 4 ≈ 0.7854', gx + gw - 120, targetY - 26, { size: 22, family: FONT_MONO, color: M.gold });

            ctx.beginPath();
            for (let i = 0; i < kCount; i++) {
              const px = gx + (i / (SERIES.leibniz.length - 1)) * gw;
              const py = mapY(SERIES.leibniz[i].sum);
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = M.blue;
            ctx.lineWidth = 3.2;
            ctx.stroke();

            for (let i = 0; i < kCount; i++) {
              const px = gx + (i / (SERIES.leibniz.length - 1)) * gw;
              const py = mapY(SERIES.leibniz[i].sum);
              drawCircle(ctx, px, py, i === kCount - 1 ? 7 : 4, {
                fill: i === kCount - 1 ? M.gold : M.chalk,
                stroke: null,
              });
            }

            const curPi = SERIES.leibniz[kCount - 1].piEst;
            glyph(ctx, `4 × S(${kCount}) =`, 780, 745, { size: 32, family: FONT_MONO, color: M.dim });
            drawOdometer(ctx, curPi, 1080, 745, { decimals: 4, minDigits: 1, carry: true, size: 54, color: M.gold });
            ctx.restore();
          }

          // Part B: Euler's Basel Problem ∑ 1/n² = π²/6
          if (partBA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= partBA;
            const localB = Math.max(0, bodyT - eulerSwitch);
            glyph(ctx, 'THE BASEL PROBLEM (EULER, 1734)', 960, 155, {
              size: 22,
              family: FONT_MONO,
              color: M.dim,
            });
            glyph(ctx, '1  +  1/4  +  1/9  +  1/16  +  1/25  +  …  =  π² / 6', 960, 225, {
              size: 46,
              math: true,
              color: M.gold,
              glow: M.gold,
              glowBlur: 14,
            });

            // Visual shrinking square blocks (area = 1/n²)
            const nShow = Math.max(1, Math.min(18, Math.floor(1 + localB * 1.4)));
            let bx = 260;
            const baseY = 585;
            for (let n = 1; n <= nShow; n++) {
              const side = 260 / n;
              ctx.save();
              ctx.fillStyle = n % 2 === 1 ? 'rgba(212,180,106,0.22)' : 'rgba(107,140,174,0.22)';
              ctx.strokeStyle = n % 2 === 1 ? M.gold : M.blue;
              ctx.lineWidth = 2;
              ctx.fillRect(bx, baseY - side, side, side);
              ctx.strokeRect(bx, baseY - side, side, side);
              if (n <= 5) {
                glyph(ctx, `1/${n * n}`, bx + side / 2, baseY + 26, {
                  size: 20,
                  family: FONT_MONO,
                  color: M.dim,
                });
              }
              ctx.restore();
              bx += side + 12;
            }

            const idx = Math.min(SERIES.basel.length - 1, nShow - 1);
            glyph(ctx, '√(6 × ∑ 1/n²) =', 760, 725, { size: 34, math: true, color: M.chalk });
            drawOdometer(ctx, SERIES.basel[idx].piEst, 1110, 725, {
              decimals: 4,
              minDigits: 1,
              carry: true,
              size: 58,
              color: M.gold,
              glow: M.gold,
              glowBlur: 12,
            });
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT V: ROTATION, WAVES & FOURIER EPICYCLES
      // -------------------------------------------------------------------
      {
        const sc = S['s06-rotation'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const fourierT = findWordTime('s06-rotation', 'corners', 0, 24.0) - (sc.start + sc.leadIn);
          const partAA = 1 - smoothstep(fourierT - 0.5, fourierT + 0.6, bodyT);
          const partBA = smoothstep(fourierT - 0.2, fourierT + 0.8, bodyT);

          // Part A: Rotating phasor -> Sine wave + Harmonic spring
          if (partAA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= partAA;
            const ucx = 430;
            const ucy = 395;
            const ur = 155;
            const theta = bodyT * 1.85;

            drawCircle(ctx, ucx, ucy, ur, { stroke: M.chalk, lineWidth: 2.5 });
            drawLine(ctx, ucx - ur - 22, ucy, ucx + ur + 22, ucy, { stroke: M.ghost, lineWidth: 1.5 });
            drawLine(ctx, ucx, ucy - ur - 22, ucx, ucy + ur + 22, { stroke: M.ghost, lineWidth: 1.5 });

            const px = ucx + Math.cos(theta) * ur;
            const py = ucy - Math.sin(theta) * ur;
            drawArrow(ctx, ucx, ucy, px, py, { stroke: M.gold, lineWidth: 3.5 });
            drawCircle(ctx, px, py, 7, { fill: M.gold, stroke: null });

            // Sine wave trace
            const wx0 = 700;
            const ww = 960;
            drawLine(ctx, wx0, ucy, wx0 + ww, ucy, { stroke: M.muted, lineWidth: 1.5 });
            ctx.save();
            ctx.setLineDash([5, 5]);
            drawLine(ctx, px, py, wx0, py, { stroke: M.gold, lineWidth: 1.6, alpha: 0.7 });
            ctx.restore();

            ctx.beginPath();
            for (let i = 0; i <= 240; i++) {
              const u = i / 240;
              const x = wx0 + u * ww;
              const y = ucy - Math.sin(theta - u * 2 * TAU) * ur;
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
            }
            ctx.strokeStyle = M.blue;
            ctx.lineWidth = 3.5;
            ctx.stroke();
            drawCircle(ctx, wx0, py, 6, { fill: M.gold, stroke: null });
            drawDimensionBracket(ctx, wx0, ucy - ur - 36, wx0 + ww * 0.5, ucy - ur - 36, '1 CYCLE = 2π', {
              color: M.gold,
              fontSize: 22,
            });

            // Harmonic spring oscillator below
            const sy = 710;
            const anchorX = 520;
            const restX = 960;
            const massX = restX + Math.cos(theta) * 180;
            ctx.beginPath();
            ctx.moveTo(anchorX, sy);
            const coils = 14;
            for (let c = 1; c < coils; c++) {
              const sx = lerp(anchorX, massX - 28, c / coils);
              const off = (c % 2 === 0 ? -1 : 1) * 18;
              ctx.lineTo(sx, sy + off);
            }
            ctx.lineTo(massX - 28, sy);
            ctx.strokeStyle = M.teal;
            ctx.lineWidth = 2.6;
            ctx.stroke();
            ctx.fillStyle = M.chalk;
            ctx.fillRect(massX - 28, sy - 28, 56, 56);
            glyph(ctx, 'T = 2π √(m / k)', 1420, sy, { size: 36, math: true, color: M.teal });
            ctx.restore();
          }

          // Part B: Fourier Epicycles carving a square wave (odd harmonics 1, 3, 5, 7)
          if (partBA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= partBA;
            const localB = Math.max(0, bodyT - fourierT);
            glyph(ctx, 'FOURIER EPICYCLES  ·  ODD HARMONICS (1, 3, 5, 7)', 960, 155, {
              size: 24,
              family: FONT_MONO,
              color: M.dim,
            });

            const ecx = 500;
            const ecy = 480;
            const baseR = 145;
            const theta = localB * 1.45;
            const nHarmonics = Math.min(4, 1 + Math.floor(localB / 2.2));
            const harmonics = [1, 3, 5, 7];

            let cx = ecx;
            let cy = ecy;
            for (let h = 0; h < nHarmonics; h++) {
              const k = harmonics[h];
              const rad = baseR * (4 / (k * Math.PI));
              drawCircle(ctx, cx, cy, rad, { stroke: 'rgba(235,235,235,0.28)', lineWidth: 2 });
              const nx = cx + Math.cos(k * theta) * rad;
              const ny = cy - Math.sin(k * theta) * rad;
              drawLine(ctx, cx, cy, nx, ny, { stroke: h === 0 ? M.blue : M.gold, lineWidth: 2.5 });
              cx = nx;
              cy = ny;
            }
            drawCircle(ctx, cx, cy, 6, { fill: M.gold, stroke: null });

            // Traced Fourier square wave
            const wx0 = 810;
            const ww = 880;
            ctx.save();
            ctx.setLineDash([5, 5]);
            drawLine(ctx, cx, cy, wx0, cy, { stroke: M.gold, lineWidth: 1.5, alpha: 0.7 });
            ctx.restore();
            drawLine(ctx, wx0, ecy, wx0 + ww, ecy, { stroke: M.ghost, lineWidth: 1.5 });

            ctx.beginPath();
            for (let i = 0; i <= 320; i++) {
              const u = i / 320;
              const ang = theta - u * 2 * TAU;
              let ySum = 0;
              for (let h = 0; h < nHarmonics; h++) {
                const k = harmonics[h];
                ySum += (4 / (k * Math.PI)) * Math.sin(k * ang);
              }
              const px = wx0 + u * ww;
              const py = ecy - ySum * baseR;
              if (i === 0) ctx.moveTo(px, py);
              else ctx.lineTo(px, py);
            }
            ctx.strokeStyle = M.gold;
            ctx.lineWidth = 3.5;
            ctx.stroke();
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // ACT VI: GAUSSIAN BELL CURVE (1D -> 3D DOME) + EULER'S IDENTITY
      // -------------------------------------------------------------------
      {
        const sc = S['s07-gaussian'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const liftT = findWordTime('s07-gaussian', 'lifts', 0, 17.5) - (sc.start + sc.leadIn);
          const eulerT = findWordTime('s07-gaussian', 'euler', 0, 29.0) - (sc.start + sc.leadIn);

          const bell1DA = 1 - smoothstep(liftT - 0.5, liftT + 0.6, bodyT);
          const dome3DA = smoothstep(liftT - 0.3, liftT + 0.8, bodyT) * (1 - smoothstep(eulerT - 0.5, eulerT + 0.6, bodyT));
          const eulerA = smoothstep(eulerT - 0.3, eulerT + 0.8, bodyT);

          // Part A: 1D Gaussian Bell Curve
          if (bell1DA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= bell1DA;
            const bx = 960;
            const by = 640;
            const sx = 240;
            const sy = 340;
            drawLine(ctx, bx - 560, by, bx + 560, by, { stroke: M.muted, lineWidth: 2 });
            ctx.beginPath();
            ctx.moveTo(bx - 560, by);
            for (let i = -140; i <= 140; i++) {
              const x = (i / 140) * 2.4;
              const y = Math.exp(-x * x);
              ctx.lineTo(bx + x * sx, by - y * sy);
            }
            ctx.lineTo(bx + 560, by);
            ctx.closePath();
            ctx.fillStyle = 'rgba(94,168,160,0.16)';
            ctx.fill();

            ctx.beginPath();
            for (let i = -140; i <= 140; i++) {
              const x = (i / 140) * 2.4;
              const y = Math.exp(-x * x);
              if (i === -140) ctx.moveTo(bx + x * sx, by - y * sy);
              else ctx.lineTo(bx + x * sx, by - y * sy);
            }
            ctx.strokeStyle = M.teal;
            ctx.lineWidth = 4;
            ctx.stroke();

            glyph(ctx, '∫ e⁻ˣ² dx  =  √π', 960, 210, {
              size: 58,
              math: true,
              color: M.gold,
              glow: M.gold,
              glowBlur: 14,
            });
            ctx.restore();
          }

          // Part B: 3D Circularly Symmetric Gaussian Dome (project3D)
          if (dome3DA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= dome3DA;
            const yaw = 0.55 + bodyT * 0.35;
            const proj = { cx: 960, cy: 530, scale: 310, fov: 6, pitch: 0.58, yaw };

            // Horizontal circular slices (proving circular symmetry!)
            const rings = [0.22, 0.45, 0.72, 1.0, 1.32, 1.65];
            for (let rIdx = 0; rIdx < rings.length; rIdx++) {
              const r = rings[rIdx];
              const z = Math.exp(-r * r) * 1.45;
              ctx.beginPath();
              for (let s = 0; s <= 48; s++) {
                const a = (s / 48) * TAU;
                const p = project3D([r * Math.cos(a), -z + 0.45, r * Math.sin(a)], proj);
                if (s === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
              }
              ctx.strokeStyle = rIdx === 2 ? M.gold : 'rgba(94,168,160,0.65)';
              ctx.lineWidth = rIdx === 2 ? 3.5 : 2;
              ctx.stroke();
            }
            // Radial meridian curves
            for (let m = 0; m < 12; m++) {
              const a = (m / 12) * TAU;
              ctx.beginPath();
              for (let step = 0; step <= 24; step++) {
                const r = (step / 24) * 1.7;
                const z = Math.exp(-r * r) * 1.45;
                const p = project3D([r * Math.cos(a), -z + 0.45, r * Math.sin(a)], proj);
                if (step === 0) ctx.moveTo(p.x, p.y);
                else ctx.lineTo(p.x, p.y);
              }
              ctx.strokeStyle = 'rgba(235,235,235,0.22)';
              ctx.lineWidth = 1.4;
              ctx.stroke();
            }

            glyph(ctx, '∬ e⁻⁽ˣ²⁺ʸ²⁾ dx dy  =  π', 960, 175, {
              size: 50,
              math: true,
              color: M.gold,
              glow: M.gold,
              glowBlur: 14,
            });
            glyph(ctx, 'EVERY HORIZONTAL SLICE IS A CIRCLE', 960, 775, {
              size: 24,
              family: FONT_MONO,
              color: M.teal,
            });
            ctx.restore();
          }

          // Part C: Euler's Identity e^{iπ} + 1 = 0
          if (eulerA > 0.01) {
            ctx.save();
            ctx.globalAlpha *= eulerA;
            const localE = Math.max(0, bodyT - eulerT);
            const ecx = 640;
            const ecy = 480;
            const er = 210;

            drawLine(ctx, ecx - er - 50, ecy, ecx + er + 50, ecy, { stroke: M.muted, lineWidth: 1.5 });
            drawLine(ctx, ecx, ecy - er - 50, ecx, ecy + er + 50, { stroke: M.muted, lineWidth: 1.5 });
            drawCircle(ctx, ecx, ecy, er, { stroke: 'rgba(235,235,235,0.28)', lineWidth: 2 });

            const rotP = easeInOutCubic((localE - 0.5) / 3.8);
            const ang = rotP * Math.PI;
            drawArc(ctx, ecx, ecy, er, 0, -ang, {
              stroke: M.gold,
              lineWidth: 4.5,
              glow: M.gold,
              glowBlur: 14,
              anticlockwise: true,
            });
            const px = ecx + Math.cos(ang) * er;
            const py = ecy - Math.sin(ang) * er;
            drawArrow(ctx, ecx, ecy, px, py, { stroke: M.white, lineWidth: 3.5 });
            drawCircle(ctx, px, py, 8, { fill: M.gold, stroke: null });

            glyph(ctx, '+1', ecx + er + 32, ecy, { size: 28, family: FONT_MONO, color: M.dim });
            glyph(ctx, 'i', ecx, ecy - er - 30, { size: 28, math: true, color: M.dim });
            glyph(ctx, '−1', ecx - er - 36, ecy, { size: 28, family: FONT_MONO, color: M.gold });

            glyph(ctx, 'eⁱπ + 1 = 0', 1320, 445, {
              size: 86,
              math: true,
              weight: 700,
              color: M.white,
              glow: M.gold,
              glowBlur: 24,
            });
            glyph(ctx, 'EULER’S IDENTITY', 1320, 540, { size: 22, family: FONT_MONO, color: M.gold });
            ctx.restore();
          }

          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // FINALE: GRAND SYNTHESIS CONSTELLATION
      // -------------------------------------------------------------------
      {
        const sc = S['s08-synthesis'];
        const { cardP, cardA, bodyA, bodyT } = actAlpha(sc, t, true);
        if (cardA > 0.005) {
          drawChapterCard(ctx, sc.kicker, sc.title, cardP, { alpha: cardA, watermark: sc.watermark });
        }
        if (bodyA > 0.005) {
          ctx.save();
          ctx.globalAlpha = bodyA;

          const cx = 960;
          const cy = 440;
          const converge = easeInOutCubic((bodyT - 12.0) / 5.0);
          const orbitR = lerp(310, 210, converge);

          drawSpotlight(ctx, cx, cy, 360, 360, M.gold, 0.12);
          drawCircle(ctx, cx, cy, orbitR, { stroke: 'rgba(212,180,106,0.22)', lineWidth: 2 });

          const nodes = [
            { label: 'Polygons', sym: '96-gon', color: M.blue },
            { label: 'Monte Carlo', sym: '4·Nᵢₙ/N', color: M.gold },
            { label: 'Buffon', sym: '2 / π', color: M.teal },
            { label: 'Basel', sym: 'π² / 6', color: M.red },
            { label: 'Fourier', sym: '2π', color: M.blue },
            { label: 'Gaussian', sym: '√π', color: M.teal },
          ];
          for (let i = 0; i < nodes.length; i++) {
            const a = -Math.PI / 2 + (i / nodes.length) * TAU + bodyT * 0.22;
            const nx = cx + Math.cos(a) * orbitR;
            const ny = cy + Math.sin(a) * orbitR;
            const na = smoothstep(i * 0.7, i * 0.7 + 0.8, bodyT);
            if (na <= 0.01) continue;
            ctx.save();
            ctx.globalAlpha *= na;
            drawLine(ctx, cx, cy, nx, ny, { stroke: 'rgba(255,255,255,0.08)', lineWidth: 1.5 });
            drawCircle(ctx, nx, ny, 44, { fill: '#111111', stroke: nodes[i].color, lineWidth: 2.5 });
            glyph(ctx, nodes[i].sym, nx, ny - 4, { size: 20, math: true, color: nodes[i].color });
            glyph(ctx, nodes[i].label, nx, ny + 62, { size: 18, family: FONT_MONO, color: M.dim });
            ctx.restore();
          }

          glyph(ctx, 'π', cx, cy - 10, {
            size: 165,
            math: true,
            weight: 700,
            color: M.white,
            glow: M.gold,
            glowBlur: 32,
          });

          const finalVal = lerp(3.14, 3.14159265, easeOutCubic((bodyT - 15.0) / 6.0));
          drawOdometer(ctx, finalVal, cx, 785, {
            decimals: 8,
            minDigits: 1,
            carry: true,
            size: 46,
            color: M.gold,
            glow: M.gold,
            glowBlur: 12,
            alpha: smoothstep(13.5, 15.5, bodyT),
          });

          ctx.restore();
        }
      }
    },
  });
}

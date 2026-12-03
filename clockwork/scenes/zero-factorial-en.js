/**
 * zero-factorial-en.js — "Why Does 0! = 1?" (Faithful English Recreation)
 *
 * Faithful scene-by-scene recreation of median's "Tại sao 0! = 1?" in English,
 * built on Clockwork + SoundForge v3:
 *  - Pure pitch-black minimalist aesthetic (#000000), crisp vector typography
 *  - Exact 7 chapters synced to word-level Edge-TTS narration (~9m 40s)
 *  - Clean, noise-free audio learned directly from the reference video:
 *    -15.5 LUFS, warm sub-bass AmbientPad v3 at -27 dB below voice,
 *    sparse pure-tonal cues only (zero chalk/paper/rub/click clutter), centered mono.
 */

import { createTimeline } from '../src/Timeline.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { FONT_MATH, FONT_MONO, FONT_SANS, glyph } from '../src/effects/text.js';
import { drawCircle, drawLine } from '../src/mobject/Shapes.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';
import { TIMING, findWordTime } from './zero-factorial-en-timing.js';

export const meta = {
  id: 'zero-factorial-en',
  title: 'Why Does 0! = 1? (Full English Recreation · Clean Median Sound)',
  duration: TIMING.duration,
  fps: 30,
  voiceover: 'assets/vo/zero-factorial-en-vo.wav',
  ambient: {
    key: 'D',
    db: -27,
    seed: 1001,
    melody: true,
    targetLufs: -15.5,
    sfxGain: 0.24,
  },
};

const M = {
  bg: '#000000',
  white: '#f2f2f2',
  bright: '#ffffff',
  dim: '#8c8c8c',
  muted: '#4d4d4d',
  faint: '#262626',
  gold: '#e5c07b',
  red: '#e05555',
  bookRed: '#c4262e',
};

function easeOutCubic(x) {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(x) {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Centered glyph helper (median typography is dead-center by default). */
function ctext(ctx, str, x, y, opts = {}) {
  return glyph(ctx, str, x, y, { align: 'center', ...opts });
}

/** Minimalist median-style chapter card: small uppercase label + crisp white title. */
function drawPartCard(ctx, partLabel, title, t, dur = 2.4) {
  const aIn = smoothstep(0.15, 0.75, t);
  const aOut = 1 - smoothstep(dur - 0.65, dur - 0.08, t);
  const a = aIn * aOut;
  if (a <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= a;
  if (partLabel) {
    ctext(ctx, partLabel, 960, 490, { size: 22, family: FONT_SANS, color: M.dim, letterSpacing: 2 });
  }
  ctext(ctx, title, 960, 545, { size: 46, family: FONT_SANS, color: M.white });
  ctx.restore();
}

/** Draw a clean horizontal shelf bar. */
function drawShelfBar(ctx, cx, y, w, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#5a5a5a';
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, y, w, 12, 4);
  ctx.fill();
  ctx.restore();
}

/** Draw a minimalist vertical book (or horizontal when rotated). */
function drawBook(ctx, cx, bottomY, w, h, label, variant = 'white', alpha = 1, rot = 0) {
  if (alpha <= 0.01) return;
  const styles = {
    white: { fill: '#f0f0f0', band: '#d0d0d0', text: '#111111' },
    light: { fill: '#888888', band: '#6c6c6c', text: '#111111' },
    dark: { fill: '#4f4f4f', band: '#3a3a3a', text: '#e8e8e8' },
    red: { fill: M.bookRed, band: '#961a20', text: '#ffffff' },
  };
  const st = styles[variant] || styles.white;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, bottomY - h / 2);
  if (rot) ctx.rotate(rot);
  ctx.fillStyle = st.fill;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 4);
  ctx.fill();
  // Subtle top/bottom book spine bands
  ctx.fillStyle = st.band;
  ctx.fillRect(-w / 2, -h / 2 + 16, w, 6);
  ctx.fillRect(-w / 2, h / 2 - 22, w, 6);
  // Label
  ctx.fillStyle = st.text;
  ctx.font = `600 ${Math.round(w * 0.42)}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

/** Draw a dashed placeholder slot on a shelf. */
function drawBookSlot(ctx, cx, bottomY, w, h, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, bottomY - h, w, h, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Draw the iconic 3-tier white empty bookshelf from Opening. */
function draw3TierShelf(ctx, cx, cy, w, h, alpha = 1, lineWidth = 10) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = M.white;
  ctx.lineWidth = lineWidth;
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 6);
  ctx.lineTo(cx + w / 2, cy - h / 6);
  ctx.moveTo(cx - w / 2, cy + h / 6);
  ctx.lineTo(cx + w / 2, cy + h / 6);
  ctx.stroke();
  ctx.restore();
}

/** Draw a clean stacked fraction (numerator / bar / denominator). */
function drawFraction(ctx, cx, cy, num, den, opts = {}) {
  const size = opts.size ?? 44;
  const color = opts.color ?? M.white;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `500 ${size}px ${FONT_SANS}`;
  const numW = ctx.measureText(num).width;
  const denW = ctx.measureText(den).width;
  const barW = Math.max(numW, denW) + size * 0.45;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, cx, cy - size * 0.68);
  ctx.fillText(den, cx, cy + size * 0.72);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - barW / 2, cy);
  ctx.lineTo(cx + barW / 2, cy);
  ctx.stroke();
  ctx.restore();
  return barW;
}

/** Draw C_n^k notation cleanly (C with superscript k and subscript n). */
function drawCombSymbol(ctx, cx, cy, n, k, opts = {}) {
  const size = opts.size ?? 54;
  const color = opts.color ?? M.white;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.font = `500 ${size}px ${FONT_SANS}`;
  ctx.fillText('C', cx - size * 0.18, cy);
  ctx.font = `500 ${Math.round(size * 0.56)}px ${FONT_SANS}`;
  ctx.textAlign = 'left';
  ctx.fillText(String(k), cx + size * 0.2, cy - size * 0.34);
  ctx.fillText(String(n), cx + size * 0.2, cy + size * 0.34);
  ctx.restore();
}

/** Draw the pinned small combination formula header at top center. */
function drawPinnedCombHeader(ctx, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  drawCombSymbol(ctx, 845, 118, 'n', 'k', { size: 32, color: M.dim });
  ctext(ctx, '=', 890, 118, { size: 30, color: M.dim });
  drawFraction(ctx, 995, 118, 'n!', 'k!(n − k)!', { size: 26, color: M.dim });
  ctx.restore();
}

/** Draw a circle representing one friend (A..F). */
function drawFriendDot(ctx, cx, cy, r, letter, state = 'normal', alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  if (state === 'dim') {
    ctx.fillStyle = '#404040';
  } else if (state === 'gold') {
    ctx.fillStyle = M.gold;
  } else {
    ctx.fillStyle = M.white;
  }
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  if (letter && state !== 'dim') {
    ctx.fillStyle = '#111111';
    ctx.font = `700 ${Math.round(r * 0.92)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, cx, cy + 1);
  }
  ctx.restore();
}

/** Draw the calm minimalist white stickman standing beside the empty shelf (exact 6s beat in Act 2). */
function drawCalmStickman(ctx, cx, feetY, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = M.white;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Head
  ctx.beginPath();
  ctx.arc(cx, feetY - 215, 22, 0, Math.PI * 2);
  ctx.stroke();
  // Torso
  ctx.beginPath();
  ctx.moveTo(cx, feetY - 193);
  ctx.lineTo(cx, feetY - 95);
  // Arms relaxed
  ctx.moveTo(cx, feetY - 175);
  ctx.lineTo(cx - 42, feetY - 115);
  ctx.moveTo(cx, feetY - 175);
  ctx.lineTo(cx + 42, feetY - 115);
  // Legs
  ctx.moveTo(cx, feetY - 95);
  ctx.lineTo(cx - 28, feetY);
  ctx.moveTo(cx, feetY - 95);
  ctx.lineTo(cx + 28, feetY);
  ctx.stroke();
  ctx.restore();
}

/** Build deterministic crumbled-formula debris particles for the "0! = 0 breaks math" beat. */
function buildDebris(seed = 2026) {
  const rng = mulberry32(seed);
  const tokens = [
    'n!', 'C(n,k)', 'e', 'sin x', 'k!', '(n−1)!', '1/0!', '÷ 0', 'x³/3!', 'P_n',
    'A(n,k)', '0!', '∑', '∏', '∞', 'x⁵/5!', 'n!/(n−k)!', '1/2!', '1/1!', '≠',
    'NaN', 'n', 'k', '!', '=', '×', '÷', '0', '1', 'x',
  ];
  const items = [];
  for (let i = 0; i < 42; i++) {
    items.push({
      txt: tokens[i % tokens.length],
      x0: 260 + rng() * 1400,
      y0: 220 + rng() * 480,
      xEnd: 160 + rng() * 1600,
      yEnd: 995 + rng() * 68,
      rotEnd: (rng() - 0.5) * 3.4,
      delay: rng() * 0.35,
      size: 24 + Math.round(rng() * 14),
    });
  }
  return items;
}

/** Draw the Multiplication Machine from Act 5. */
function drawMultMachine(ctx, cx, cy, displayText, alpha = 1, highlight = false, pulse = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  const w = 360;
  const h = 230;
  // Chassis
  ctx.fillStyle = '#1b1b1b';
  ctx.strokeStyle = '#383838';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, cy - h / 2, w, h, 18);
  ctx.fill();
  ctx.stroke();

  // LCD screen
  const sw = 284;
  const sh = 92;
  ctx.fillStyle = '#070707';
  ctx.strokeStyle = highlight ? M.gold : '#666666';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cx - sw / 2, cy - h / 2 + 30, sw, sh, 8);
  ctx.fill();
  ctx.stroke();

  // Display value
  const sc = 1 + pulse * 0.08;
  ctx.save();
  ctx.translate(cx, cy - h / 2 + 76);
  ctx.scale(sc, sc);
  ctext(ctx, String(displayText), 0, 0, {
    size: 56,
    family: FONT_SANS,
    color: highlight ? M.gold : M.white,
  });
  ctx.restore();

  // Bottom '×' symbol
  ctext(ctx, '×', cx, cy + h / 2 - 44, { size: 42, family: FONT_SANS, color: M.dim });
  ctx.restore();
}

export default function zeroFactorialEn(player, { t0 = 0 } = {}) {
  const S = TIMING.scenes;
  const tl = createTimeline({ t0 });
  const DEBRIS = buildDebris(2026);

  // =========================================================================
  // Clean, Noise-Free SoundForge v3 Audio Design (learned from reference video)
  //  - ZERO chalk-write, erase-rub, paper-slide, tick, or noisy bursts
  //  - ONLY pure, gentle tonal accents at major reveals & chapter transitions
  //  - Centered (pan: 0) matching the reference video's 0.993 stereo correlation
  // =========================================================================
  const addSoftChapterCue = (sc) => {
    sfx(tl, 'swell-emphasis', sc.start + 0.95, { align: 'apex', dur: 1.5, apex: 0.85, volume: 0.24 });
  };

  // Act 0: Opening
  sfx(tl, 'sub-drop', 0.25, { volume: 0.28 });
  sfx(tl, 'chime', findWordTime('s01-opening', 'one', 0, 4.5), { note: 'D4', volume: 0.24 });
  sfx(tl, 'place-soft', findWordTime('s01-opening', 'empty', 0, 22.0), { volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s01-opening', 'only', 0, 35.0), { note: 'D4', volume: 0.26 });

  // Act 1: What Factorial Actually Counts
  const sc2 = S['s02-counting'];
  addSoftChapterCue(sc2);
  sfx(tl, 'chime', findWordTime('s02-counting', 'arrangements', 0, 18.0), { note: 'A4', volume: 0.22 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'first', 0, 28.0), { volume: 0.20 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'second', 0, 32.0), { volume: 0.20 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'final', 0, 36.0), { volume: 0.20 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'six', 0, 41.0), { note: 'D4', volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'twenty', 0, 48.0), { note: 'E4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'hundred', 0, 52.0), { note: 'F#4', volume: 0.22 });

  // Act 2: Empty Shelf
  const sc3 = S['s03-empty-shelf'];
  addSoftChapterCue(sc3);
  sfx(tl, 'sub-drop', findWordTime('s03-empty-shelf', 'impossible', 0, 22.0), { volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s03-empty-shelf', 'done', 0, 46.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'sub-drop', findWordTime('s03-empty-shelf', 'breaks', 0, 68.0), { volume: 0.30 });
  sfx(tl, 'chord-reveal', findWordTime('s03-empty-shelf', 'coherent', 0, 79.0), { note: 'D4', volume: 0.26 });

  // Act 3: Combinations
  const sc4 = S['s04-combinations'];
  addSoftChapterCue(sc4);
  sfx(tl, 'chime', findWordTime('s04-combinations', 'ten', 0, 30.0), { note: 'A4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s04-combinations', 'all', 0, 41.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s04-combinations', 'has', 0, 58.0), { note: 'D4', volume: 0.25 });
  sfx(tl, 'chime', findWordTime('s04-combinations', 'empty', 0, 71.0), { note: 'F#4', volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s04-combinations', 'must', 0, 84.0), { note: 'A4', volume: 0.25 });

  // Act 4: Backward Pattern
  const sc5 = S['s05-backward'];
  addSoftChapterCue(sc5);
  sfx(tl, 'chime', findWordTime('s05-backward', 'divided', 0, 32.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'twenty', 0, 44.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'six', 0, 49.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'two', 1, 54.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'one', 3, 59.0), { volume: 0.18 });
  sfx(tl, 'chord-reveal', findWordTime('s05-backward', 'falls', 0, 72.0), { note: 'D4', volume: 0.26 });
  sfx(tl, 'sub-drop', findWordTime('s05-backward', 'undefined', 0, 85.0), { volume: 0.26 });

  // Act 5: Empty Product & Multiplication Machine
  const sc6 = S['s06-empty-product'];
  addSoftChapterCue(sc6);
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'addition', 0, 21.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'multiplication', 0, 28.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'machine', 0, 52.0), { note: 'E4', volume: 0.22 });
  sfx(tl, 'sub-drop', findWordTime('s06-empty-product', 'vanish', 0, 68.0), { volume: 0.24 });
  sfx(tl, 'chord-reveal', findWordTime('s06-empty-product', 'starting', 0, 74.0), { note: 'D4', volume: 0.26 });

  // Act 6: Convention or Truth
  const sc7 = S['s07-conclusion'];
  addSoftChapterCue(sc7);
  sfx(tl, 'chord-reveal', findWordTime('s07-conclusion', 'inevitable', 0, 21.0), { note: 'D4', volume: 0.26 });
  sfx(tl, 'chime', findWordTime('s07-conclusion', 'nothing', 0, 46.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'chord-reveal', findWordTime('s07-conclusion', 'thank', 0, 63.0), { note: 'D4', volume: 0.26 });

  player.bindTimeline(tl, t0);

  // =========================================================================
  // Pure pitch-black canvas background
  // =========================================================================
  player.add({
    zIndex: 0,
    render(ctx) {
      if (!ctx) return;
      ctx.fillStyle = M.bg;
      ctx.fillRect(0, 0, 1920, 1080);
    },
  });

  // =========================================================================
  // ACT 0: Opening (0:00 .. ~0:40)
  //  0! = 1  ->  0! = ? × ? = 1  ->  Empty 3-tier bookshelf  ->  0! = 1 / NUMBER OF WAYS ≠ 0
  // =========================================================================
  {
    const sc = S['s01-opening'];
    const tMult = findWordTime('s01-opening', 'multiplying', 0, 11.5) - sc.start;
    const tShelf = findWordTime('s01-opening', 'empty', 0, 22.0) - sc.start;
    const tNotZero = findWordTime('s01-opening', 'not', 0, 29.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: 0! = 1 -> 0! = ? × ? = 1
        const aIntro = smoothstep(0.3, 1.1, localT) * (1 - smoothstep(tShelf - 0.8, tShelf - 0.1, localT));
        if (aIntro > 0.01) {
          const expandP = easeInOutCubic((localT - tMult) / 1.0);
          ctx.save();
          ctx.globalAlpha *= aIntro;
          if (expandP < 0.05) {
            ctext(ctx, '0! = 1', 960, 540, { size: 112, family: FONT_SANS, color: M.white });
          } else {
            const sep = lerp(0, 175, expandP);
            ctext(ctx, '0! =', 960 - sep - 95, 540, { size: 100, family: FONT_SANS, color: M.white });
            ctext(ctx, '? × ?', 960, 540, { size: 100, family: FONT_SANS, color: M.white, alpha: expandP });
            ctext(ctx, '= 1', 960 + sep + 75, 540, { size: 100, family: FONT_SANS, color: M.white });
          }
          ctx.restore();
        }

        // Beat B: Empty 3-tier bookshelf
        const aShelf = smoothstep(tShelf - 0.2, tShelf + 0.7, localT);
        if (aShelf > 0.01) {
          const dimShelf = smoothstep(tNotZero - 0.2, tNotZero + 0.7, localT);
          draw3TierShelf(ctx, 960, 495, 420, 560, aShelf * lerp(0.95, 0.22, dimShelf), 12);

          if (dimShelf > 0.01) {
            ctext(ctx, '0! = 1', 960, 520, { size: 108, family: FONT_SANS, color: M.white, alpha: dimShelf });
            ctext(ctx, 'NUMBER OF WAYS ≠ 0', 960, 860, {
              size: 28,
              family: FONT_SANS,
              color: M.dim,
              alpha: dimShelf,
              letterSpacing: 3,
            });
          }
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 1: What Factorial Actually Counts (~0:40 .. 1:54)
  //  n! = 1 × 2 × 3 × ... × n -> "factorials were born to count [arrangements]"
  //  -> Books A, B, C onto 3 slots (3 -> 2 -> 1 -> 1×2×3 = 6) -> 4! = 24, 5! = 120
  //  -> glowing n! -> books A, C, B shuffling
  // =========================================================================
  {
    const sc = S['s02-counting'];
    const tDef = findWordTime('s02-counting', 'product', 0, 8.0) - sc.start;
    const tBorn = findWordTime('s02-counting', 'born', 0, 17.5) - sc.start;
    const tBooks = findWordTime('s02-counting', 'imagine', 0, 22.0) - sc.start;
    const tFirst = findWordTime('s02-counting', 'first', 0, 28.0) - sc.start;
    const tSecond = findWordTime('s02-counting', 'second', 0, 32.0) - sc.start;
    const tFinal = findWordTime('s02-counting', 'final', 0, 36.0) - sc.start;
    const tMult6 = findWordTime('s02-counting', 'altogether', 0, 39.5) - sc.start;
    const tFour = findWordTime('s02-counting', 'four', 0, 47.0) - sc.start;
    const tFive = findWordTime('s02-counting', 'five', 0, 51.5) - sc.start;
    const tRow = findWordTime('s02-counting', 'distinct', 0, 58.0) - sc.start;
    const tEndBooks = findWordTime('s02-counting', 'real', 0, 64.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        drawPartCard(ctx, 'PART 1', 'What factorial actually counts', localT, sc.leadIn);
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: n! = 1 × 2 × 3 × ... × n
        const aDef = smoothstep(sc.leadIn, sc.leadIn + 0.7, localT) * (1 - smoothstep(tBorn - 0.5, tBorn, localT));
        if (aDef > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aDef;
          const pExpand = easeOutCubic((localT - tDef) / 1.2);
          if (pExpand < 0.05) {
            ctext(ctx, 'n!', 960, 540, { size: 92, family: FONT_SANS, color: M.white });
          } else {
            ctext(ctx, 'n! = 1 × 2 × 3 × ··· × n', 960, 540, {
              size: 76,
              family: FONT_SANS,
              color: M.white,
              alpha: clamp(0.4 + pExpand * 0.6, 0, 1),
            });
          }
          ctx.restore();
        }

        // Beat B: "factorials were born to count [arrangements]"
        const aBorn = smoothstep(tBorn - 0.1, tBorn + 0.5, localT) * (1 - smoothstep(tBooks - 0.6, tBooks - 0.05, localT));
        if (aBorn > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBorn;
          const prefix = 'factorials were born to count ';
          const word = 'arrangements';
          ctx.font = `400 48px ${FONT_SANS}`;
          const w1 = ctx.measureText(prefix).width;
          const w2 = ctx.measureText(word).width;
          const totalW = w1 + w2 + 24;
          const sx = 960 - totalW / 2;
          ctx.fillStyle = M.white;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(prefix, sx, 540);
          // White highlight pill behind "arrangements"
          const pillP = easeOutCubic((localT - tBorn - 0.4) / 0.6);
          ctx.fillStyle = M.white;
          ctx.fillRect(sx + w1, 506, (w2 + 20) * pillP, 68);
          ctx.fillStyle = pillP > 0.5 ? '#000000' : M.white;
          ctx.fillText(word, sx + w1 + 10, 540);
          ctx.restore();
        }

        // Beat C: Books A, B, C onto shelf slots
        const aBooks = smoothstep(tBooks - 0.1, tBooks + 0.6, localT) * (1 - smoothstep(tFour - 0.6, tFour - 0.05, localT));
        if (aBooks > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBooks;
          const shelfY = 585;
          const slotX = [820, 960, 1100];
          const bw = 72;
          const bh = 165;
          drawShelfBar(ctx, 960, shelfY, 460, 1);
          for (let i = 0; i < 3; i++) drawBookSlot(ctx, slotX[i], shelfY, bw, bh, 0.75);

          const p1 = easeOutCubic((localT - tFirst) / 0.8);
          const p2 = easeOutCubic((localT - tSecond) / 0.8);
          const p3 = easeOutCubic((localT - tFinal) / 0.8);

          // Book A moves from staging left to slot 0
          const ax = lerp(520, slotX[0], p1);
          const ay = lerp(shelfY - 40, shelfY, p1) - Math.sin(p1 * Math.PI) * 55;
          drawBook(ctx, ax, ay, bw, bh, 'A', 'white', 1);

          // Book B moves to slot 1
          const bx = lerp(615, slotX[1], p2);
          const by = lerp(shelfY - 40, shelfY, p2) - Math.sin(p2 * Math.PI) * 55;
          drawBook(ctx, bx, by, bw, bh, 'B', 'light', 1);

          // Book C moves to slot 2
          const cx = lerp(710, slotX[2], p3);
          const cy = lerp(shelfY - 40, shelfY, p3) - Math.sin(p3 * Math.PI) * 55;
          drawBook(ctx, cx, cy, bw, bh, 'C', 'dark', 1);

          // Choice counters underneath
          if (p1 > 0.1 && localT < tMult6) {
            ctext(ctx, '3', slotX[0], shelfY + 62, { size: 44, family: FONT_SANS, color: M.white, alpha: p1 });
          }
          if (p2 > 0.1 && localT < tMult6) {
            ctext(ctx, '2', slotX[1], shelfY + 62, { size: 44, family: FONT_SANS, color: M.white, alpha: p2 });
          }
          if (p3 > 0.1 && localT < tMult6) {
            ctext(ctx, '1', slotX[2], shelfY + 62, { size: 44, family: FONT_SANS, color: M.white, alpha: p3 });
          }
          const aMult = smoothstep(tMult6 - 0.1, tMult6 + 0.5, localT);
          if (aMult > 0.01) {
            ctext(ctx, '3 × 2 × 1 = 6  =  3!', 960, shelfY + 86, {
              size: 48,
              family: FONT_SANS,
              color: M.white,
              alpha: aMult,
            });
          }
          ctx.restore();
        }

        // Beat D: 4! = 24, 5! = 120 -> glowing n!
        const aGrow = smoothstep(tFour - 0.1, tFour + 0.5, localT) * (1 - smoothstep(tEndBooks - 0.6, tEndBooks - 0.05, localT));
        if (aGrow > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aGrow;
          if (localT < tFive) {
            ctext(ctx, '4! = 1 × 2 × 3 × 4 = 24', 960, 540, { size: 66, family: FONT_SANS, color: M.white });
          } else if (localT < tRow) {
            ctext(ctx, '5! = 1 × 2 × 3 × 4 × 5 = 120', 960, 540, { size: 64, family: FONT_SANS, color: M.white });
          } else {
            // Glowing n! = 1 × 2 × 3 × ... × n
            ctext(ctx, 'n!', 660, 540, {
              size: 74,
              family: FONT_SANS,
              color: M.white,
              glow: M.white,
              glowBlur: 28,
            });
            ctext(ctx, '= 1 × 2 × 3 × ··· × n', 1030, 540, { size: 68, family: FONT_SANS, color: M.dim });
          }
          ctx.restore();
        }

        // Beat E: Books shuffling A, C, B
        const aShuf = smoothstep(tEndBooks - 0.1, tEndBooks + 0.6, localT);
        if (aShuf > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aShuf;
          const shelfY = 585;
          const slots = [820, 960, 1100];
          const dtShuf = Math.max(0, localT - tEndBooks);
          const phase = Math.floor(dtShuf / 2.2) % 3;
          const subP = easeInOutCubic((dtShuf % 2.2) / 0.7);
          const orders = [
            [0, 1, 2],
            [0, 2, 1],
            [2, 0, 1],
          ];
          const cur = orders[phase];
          const nxt = orders[(phase + 1) % 3];
          drawShelfBar(ctx, 960, shelfY, 460, 1);
          const labels = ['A', 'B', 'C'];
          const vars = ['white', 'light', 'dark'];
          for (let i = 0; i < 3; i++) {
            const x = lerp(slots[cur[i]], slots[nxt[i]], subP);
            drawBook(ctx, x, shelfY, 72, 165, labels[i], vars[i], 1);
          }
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 2: How Many Ways to Arrange an Empty Shelf (~1:54 .. 3:24)
  //  Empty shelf -> NUMBER OF WAYS = 0? -> IMPOSSIBLE TASK (red book B on top)
  //  -> Calm stickman beside empty shelf -> dashed box [ 0! = 1 ] -> big ?
  //  -> RED 0! = 0 + crumbled formula heap -> intact 0! = 1 surrounded by 6 formulas
  // =========================================================================
  {
    const sc = S['s03-empty-shelf'];
    const tZeroQ = findWordTime('s03-empty-shelf', 'zero', 0, 14.0) - sc.start;
    const tImposs = findWordTime('s03-empty-shelf', 'impossible', 0, 22.0) - sc.start;
    const tRedBook = findWordTime('s03-empty-shelf', 'red', 0, 28.0) - sc.start;
    const tStand = findWordTime('s03-empty-shelf', 'stand', 0, 42.0) - sc.start;
    const tEmptyPerm = findWordTime('s03-empty-shelf', 'empty', 2, 53.0) - sc.start;
    const tWordplay = findWordTime('s03-empty-shelf', 'wordplay', 0, 61.0) - sc.start;
    const tBreaks = findWordTime('s03-empty-shelf', 'breaks', 0, 68.0) - sc.start;
    const tCoherent = findWordTime('s03-empty-shelf', 'coherent', 0, 79.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        drawPartCard(ctx, 'PART 2', 'How many ways to arrange an empty shelf', localT, sc.leadIn);
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: Empty shelf bar + question -> NUMBER OF WAYS = 0?
        const aShelf = smoothstep(sc.leadIn, sc.leadIn + 0.7, localT) * (1 - smoothstep(tRedBook - 0.5, tRedBook, localT));
        if (aShelf > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aShelf;
          drawShelfBar(ctx, 960, 560, 520, 1);
          if (localT < tZeroQ) {
            ctext(ctx, 'HOW MANY WAYS TO ARRANGE BOOKS ON THE SHELF?', 960, 760, {
              size: 26,
              family: FONT_SANS,
              color: M.white,
              letterSpacing: 2,
            });
          } else if (localT < tImposs) {
            ctext(ctx, 'NUMBER OF WAYS = 0 ?', 960, 760, {
              size: 30,
              family: FONT_SANS,
              color: M.white,
              letterSpacing: 2,
            });
          } else {
            ctext(ctx, 'NUMBER OF WAYS = 0  ⇔  IMPOSSIBLE TASK', 960, 760, {
              size: 28,
              family: FONT_SANS,
              color: M.dim,
              letterSpacing: 2,
            });
          }
          ctx.restore();
        }

        // Beat B: Red book B impossible task (trying to be both first and last!)
        const aRed = smoothstep(tRedBook - 0.1, tRedBook + 0.5, localT) * (1 - smoothstep(tStand - 0.6, tStand - 0.1, localT));
        if (aRed > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aRed;
          const shelfY = 605;
          drawShelfBar(ctx, 960, shelfY, 520, 1);
          drawBook(ctx, 845, shelfY, 76, 175, 'A', 'white', 1);
          drawBook(ctx, 1075, shelfY, 76, 175, 'C', 'dark', 1);
          // Red book B stretched horizontally across top of A & C (exact frame from sheet2!)
          const wobble = Math.sin((localT - tRedBook) * 6) * 0.04;
          drawBook(ctx, 960, shelfY - 175, 72, 210, 'B', 'red', 1, Math.PI / 2 + wobble);
          ctext(ctx, 'NUMBER OF WAYS = 0  ⇔  IMPOSSIBLE TASK', 960, 760, {
            size: 28,
            family: FONT_SANS,
            color: M.dim,
            letterSpacing: 2,
          });
          ctx.restore();
        }

        // Beat C: Calm stickman beside empty shelf -> dashed box [ 0! = 1 ]
        const aStand = smoothstep(tStand - 0.1, tStand + 0.5, localT) * (1 - smoothstep(tEmptyPerm - 0.5, tEmptyPerm, localT));
        if (aStand > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aStand;
          drawShelfBar(ctx, 760, 560, 480, 1);
          drawCalmStickman(ctx, 1310, 675, 1);
          ctx.restore();
        }

        // Beat D: Dashed box around 0! = 1 (the empty permutation)
        const aBox = smoothstep(tEmptyPerm - 0.1, tEmptyPerm + 0.5, localT) * (1 - smoothstep(tWordplay - 0.5, tWordplay, localT));
        if (aBox > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBox;
          const bw = 420;
          const bh = 165;
          ctx.strokeStyle = 'rgba(255,255,255,0.65)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 8]);
          ctx.strokeRect(960 - bw / 2, 540 - bh / 2, bw, bh);
          ctx.setLineDash([]);
          drawShelfBar(ctx, 960, 540 + bh / 2 + 12, bw, 0.9);
          ctext(ctx, '0! = 1', 960, 540, { size: 76, family: FONT_SANS, color: M.white });
          ctext(ctx, 'EMPTY PERMUTATION', 960, 710, { size: 24, family: FONT_SANS, color: M.dim, letterSpacing: 3 });
          ctx.restore();
        }

        // Beat E: Big '?' (wordplay hesitation)
        const aQ = smoothstep(tWordplay - 0.1, tWordplay + 0.4, localT) * (1 - smoothstep(tBreaks - 0.5, tBreaks, localT));
        if (aQ > 0.01) {
          ctext(ctx, '?', 960, 540, { size: 240, family: FONT_SANS, color: M.white, alpha: aQ });
        }

        // Beat F: RED "0! = 0" + falling crumbled formula heap!
        const aBreak = smoothstep(tBreaks - 0.1, tBreaks + 0.4, localT) * (1 - smoothstep(tCoherent - 0.6, tCoherent - 0.1, localT));
        if (aBreak > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBreak;
          ctext(ctx, '0! = 0', 960, 495, { size: 110, family: FONT_SANS, color: M.red, glow: M.red, glowBlur: 18 });
          const fallT = localT - tBreaks;
          for (const d of DEBRIS) {
            const p = easeInOutCubic((fallT - d.delay) / 1.1);
            const x = lerp(d.x0, d.xEnd, p);
            const y = lerp(d.y0, d.yEnd, p * p);
            const rot = d.rotEnd * p;
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(rot);
            ctx.fillStyle = 'rgba(230,230,230,0.68)';
            ctx.font = `400 ${d.size}px ${FONT_SANS}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.txt, 0, 0);
            ctx.restore();
          }
          ctx.restore();
        }

        // Beat G: Intact 0! = 1 surrounded by 6 coherent formulas
        const aCoh = smoothstep(tCoherent - 0.1, tCoherent + 0.7, localT);
        if (aCoh > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aCoh;
          ctext(ctx, '0! = 1', 960, 540, { size: 108, family: FONT_SANS, color: M.white });
          ctext(ctx, 'n! = n × (n − 1)!', 470, 270, { size: 36, family: FONT_SANS, color: M.dim });
          drawCombSymbol(ctx, 1340, 270, 'n', 'k', { size: 36, color: M.dim });
          ctext(ctx, '=', 1390, 270, { size: 34, color: M.dim });
          drawFraction(ctx, 1500, 270, 'n!', 'k!(n − k)!', { size: 28, color: M.dim });
          ctext(ctx, 'Pₙ = n!', 470, 540, { size: 36, family: FONT_SANS, color: M.dim });
          ctext(ctx, 'A(n, k) =', 1350, 540, { size: 34, color: M.dim });
          drawFraction(ctx, 1505, 540, 'n!', '(n − k)!', { size: 28, color: M.dim });
          ctext(ctx, 'e = 1/0! + 1/1! + 1/2! + ···', 510, 810, { size: 34, family: FONT_SANS, color: M.dim });
          ctext(ctx, 'sin x = x − x³/3! + x⁵/5! − ···', 1430, 810, { size: 34, family: FONT_SANS, color: M.dim });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 3: The Combination Formula Demands 0! = 1 (~3:24 .. 5:07)
  //  C_n^k + 6 circles A..F -> formula -> C_5^2 = 10 -> C_5^5 = 5!/(5!×0!) = 1
  //  -> C_5^0 = 5!/(0!×5!) = 1 -> 0! = 1
  // =========================================================================
  {
    const sc = S['s04-combinations'];
    const tForm = findWordTime('s04-combinations', 'divided', 0, 11.5) - sc.start;
    const tEx1 = findWordTime('s04-combinations', 'five', 0, 19.0) - sc.start;
    const tEx1Calc = findWordTime('s04-combinations', 'twenty', 0, 27.0) - sc.start;
    const tEx2 = findWordTime('s04-combinations', 'all', 0, 41.0) - sc.start;
    const tEx2Plug = findWordTime('s04-combinations', 'plug', 0, 51.0) - sc.start;
    const tEx2Brace = findWordTime('s04-combinations', 'has', 0, 58.0) - sc.start;
    const tEx3 = findWordTime('s04-combinations', 'empty', 0, 71.0) - sc.start;
    const tEx3Plug = findWordTime('s04-combinations', 'gives', 0, 80.0) - sc.start;
    const tFinal = findWordTime('s04-combinations', 'decorative', 0, 89.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        drawPartCard(ctx, 'PART 3', 'The combination formula demands 0! = 1', localT, sc.leadIn);
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: C_n^k + 6 dots A..F -> big formula
        const aIntro = smoothstep(sc.leadIn, sc.leadIn + 0.7, localT) * (1 - smoothstep(tEx1 - 0.5, tEx1, localT));
        if (aIntro > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aIntro;
          if (localT < tForm) {
            drawCombSymbol(ctx, 960, 320, 'n', 'k', { size: 96, color: M.white });
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            for (let i = 0; i < 6; i++) {
              drawFriendDot(ctx, 635 + i * 130, 565, 36, letters[i], 'normal', 1);
            }
          } else {
            drawCombSymbol(ctx, 735, 540, 'n', 'k', { size: 84, color: M.white });
            ctext(ctx, '=', 845, 540, { size: 72, color: M.white });
            drawFraction(ctx, 1085, 540, 'n!', 'k!(n − k)!', { size: 64, color: M.white });
          }
          ctx.restore();
        }

        // Pinned small header for all 3 examples
        const aHeader = smoothstep(tEx1 - 0.1, tEx1 + 0.5, localT);
        if (aHeader > 0.01) drawPinnedCombHeader(ctx, aHeader);

        // Beat B: Example 1 — 5 friends, choose 2 -> 10
        const aEx1 = smoothstep(tEx1 - 0.1, tEx1 + 0.5, localT) * (1 - smoothstep(tEx2 - 0.6, tEx2 - 0.05, localT));
        if (aEx1 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx1;
          const letters = ['A', 'B', 'C', 'D', 'E'];
          for (let i = 0; i < 5; i++) {
            const st = i < 2 ? 'gold' : 'normal';
            drawFriendDot(ctx, 700 + i * 130, 355, 36, letters[i], st, 1);
          }
          if (localT < tEx1Calc) {
            drawCombSymbol(ctx, 845, 625, '5', '2', { size: 62, color: M.white });
            ctext(ctx, '=', 925, 625, { size: 54, color: M.white });
            drawFraction(ctx, 1065, 625, '5!', '2! × 3!', { size: 46, color: M.white });
          } else {
            drawCombSymbol(ctx, 565, 625, '5', '2', { size: 56, color: M.white });
            ctext(ctx, '=', 640, 625, { size: 50, color: M.white });
            drawFraction(ctx, 770, 625, '5!', '2! × 3!', { size: 44, color: M.white });
            ctext(ctx, '=', 900, 625, { size: 50, color: M.white });
            drawFraction(ctx, 1025, 625, '120', '2 × 6', { size: 44, color: M.white });
            ctext(ctx, '=  10', 1205, 625, { size: 56, color: M.white });
          }
          ctx.restore();
        }

        // Beat C: Example 2 — Choose ALL 5 -> C_5^5 = 5! / (5! × 0!) = 1 (with gold 1 underbrace!)
        const aEx2 = smoothstep(tEx2 - 0.1, tEx2 + 0.5, localT) * (1 - smoothstep(tEx3 - 0.6, tEx3 - 0.05, localT));
        if (aEx2 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx2;
          const letters = ['A', 'B', 'C', 'D', 'E'];
          for (let i = 0; i < 5; i++) {
            drawFriendDot(ctx, 700 + i * 130, 355, 36, letters[i], 'normal', 1);
          }
          if (localT < tEx2Plug) {
            drawCombSymbol(ctx, 895, 625, '5', '5', { size: 64, color: M.white });
            ctext(ctx, '=  ?', 1015, 625, { size: 60, color: M.white });
          } else {
            drawCombSymbol(ctx, 710, 625, '5', '5', { size: 60, color: M.white });
            ctext(ctx, '=', 795, 625, { size: 54, color: M.white });
            drawFraction(ctx, 945, 625, '5!', '5! × 0!', { size: 48, color: M.white });
            ctext(ctx, '=  1', 1125, 625, { size: 56, color: M.white });

            // Gold underbrace under 0! showing 1
            const bA = smoothstep(tEx2Brace - 0.2, tEx2Brace + 0.5, localT);
            if (bA > 0.01) {
              ctx.save();
              ctx.globalAlpha *= bA;
              ctx.strokeStyle = M.gold;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(975, 695);
              ctx.quadraticCurveTo(998, 714, 1020, 695);
              ctx.stroke();
              ctext(ctx, '1', 998, 745, { size: 42, family: FONT_SANS, color: M.gold });
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // Beat D: Example 3 — Choose 0 (dimmed circles) -> C_5^0 = 5! / (0! × 5!) = 1
        const aEx3 = smoothstep(tEx3 - 0.1, tEx3 + 0.5, localT) * (1 - smoothstep(tFinal - 0.6, tFinal - 0.05, localT));
        if (aEx3 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx3;
          for (let i = 0; i < 5; i++) {
            drawFriendDot(ctx, 700 + i * 130, 355, 36, '', 'dim', 1);
          }
          if (localT < tEx3Plug) {
            drawCombSymbol(ctx, 895, 625, '5', '0', { size: 64, color: M.white });
            ctext(ctx, '=  ?', 1015, 625, { size: 60, color: M.white });
          } else {
            drawCombSymbol(ctx, 710, 625, '5', '0', { size: 60, color: M.white });
            ctext(ctx, '=', 795, 625, { size: 54, color: M.white });
            drawFraction(ctx, 945, 625, '5!', '0! × 5!', { size: 48, color: M.white });
            ctext(ctx, '=  1', 1125, 625, { size: 56, color: M.white });
          }
          ctx.restore();
        }

        // Beat E: Final lock-in 0! = 1
        const aFin = smoothstep(tFinal - 0.1, tFinal + 0.6, localT);
        if (aFin > 0.01) {
          ctext(ctx, '0! = 1', 960, 560, { size: 112, family: FONT_SANS, color: M.white, alpha: aFin });
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 4: The Backward Pattern from n! (~5:07 .. 6:47)
  //  1! 2! 3! 4! 5! -> 5!=5×4!, 4!=4×3! -> n! = n × (n - 1)!
  //  -> header (n - 1)! = n! / n -> step-down ladder 5! .. 0! = 1 -> (-1)! = undefined (red)
  // =========================================================================
  {
    const sc = S['s05-backward'];
    const tConsec = findWordTime('s05-backward', 'five', 0, 14.0) - sc.start;
    const tGeneral = findWordTime('s05-backward', 'general', 0, 22.0) - sc.start;
    const tRewrite = findWordTime('s05-backward', 'rewrite', 0, 32.0) - sc.start;
    const tFour = findWordTime('s05-backward', 'four', 2, 43.0) - sc.start;
    const tThree = findWordTime('s05-backward', 'three', 1, 48.0) - sc.start;
    const tTwo = findWordTime('s05-backward', 'two', 1, 53.0) - sc.start;
    const tOne = findWordTime('s05-backward', 'one', 3, 58.0) - sc.start;
    const tZero = findWordTime('s05-backward', 'zero', 0, 64.0) - sc.start;
    const tNeg = findWordTime('s05-backward', 'negative', 0, 82.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        drawPartCard(ctx, 'PART 4', 'The backward pattern from n!', localT, sc.leadIn);
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: 1!  2!  3!  4!  5! -> 5!=5×4!, 4!=4×3!
        const aSeq = smoothstep(sc.leadIn, sc.leadIn + 0.6, localT) * (1 - smoothstep(tGeneral - 0.5, tGeneral, localT));
        if (aSeq > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aSeq;
          const lift = easeInOutCubic((localT - tConsec) / 0.8);
          const rowY = lerp(540, 220, lift);
          const rowSize = lerp(66, 34, lift);
          const rowColor = lift > 0.5 ? M.dim : M.white;
          for (let k = 1; k <= 5; k++) {
            const ka = smoothstep(sc.leadIn + (k - 1) * 1.1, sc.leadIn + (k - 1) * 1.1 + 0.5, localT);
            ctext(ctx, `${k}!`, 640 + (k - 1) * 160, rowY, {
              size: rowSize,
              family: FONT_SANS,
              color: rowColor,
              alpha: ka,
            });
          }
          if (lift > 0.1) {
            ctext(ctx, '5! = 5 × 4!', 960, 440, { size: 64, family: FONT_SANS, color: M.white, alpha: lift });
            const a4 = smoothstep(tConsec + 3.2, tConsec + 4.0, localT);
            ctext(ctx, '4! = 4 × 3!', 960, 550, { size: 64, family: FONT_SANS, color: M.white, alpha: a4 });
          }
          ctx.restore();
        }

        // Beat B: n! = n × (n - 1)!
        const aGen = smoothstep(tGeneral - 0.1, tGeneral + 0.6, localT) * (1 - smoothstep(tRewrite - 0.5, tRewrite, localT));
        if (aGen > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aGen;
          ctext(ctx, 'n! = n × (n − 1)!', 960, 540, { size: 84, family: FONT_SANS, color: M.white });
          ctext(ctx, 'Pₙ = n!', 960, 820, { size: 30, family: FONT_SANS, color: M.muted });
          ctx.restore();
        }

        // Beat C: Step-down ladder under (n - 1)! = n! / n
        const aLad = smoothstep(tRewrite - 0.1, tRewrite + 0.6, localT);
        if (aLad > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aLad;
          // Header formula
          ctext(ctx, '(n − 1)!  =', 925, 165, { size: 38, family: FONT_SANS, color: M.dim, align: 'right' });
          drawFraction(ctx, 985, 165, 'n!', 'n', { size: 34, color: M.dim });

          const rows = [
            { text: '5! = 120', t: tRewrite + 2.0 },
            { text: '4! = 120 ÷ 5 = 24', t: tFour },
            { text: '3! = 24 ÷ 4 = 6', t: tThree },
            { text: '2! = 6 ÷ 3 = 2', t: tTwo },
            { text: '1! = 2 ÷ 2 = 1', t: tOne },
            { text: '0! = 1 ÷ 1 = 1', t: tZero, gold: true },
            { text: '(−1)! = 1 ÷ 0 = undefined', t: tNeg, red: true },
          ];

          // Determine currently highlighted row
          let activeIdx = -1;
          for (let i = 0; i < rows.length; i++) {
            if (localT >= rows[i].t) activeIdx = i;
          }
          const baseY = 305;
          const stepY = 92;
          for (let i = 0; i < rows.length; i++) {
            const ra = smoothstep(rows[i].t - 0.1, rows[i].t + 0.45, localT);
            if (ra <= 0.01) continue;
            const isActive = i === activeIdx;
            const col = rows[i].red
              ? M.red
              : rows[i].gold && isActive
                ? M.gold
                : isActive
                  ? M.white
                  : M.dim;
            ctext(ctx, rows[i].text, 960, baseY + i * stepY, {
              size: isActive ? 54 : 46,
              family: FONT_SANS,
              color: col,
              alpha: ra,
            });
          }
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 5: The Empty Product & Multiplication Machine (~6:47 .. 8:21)
  //  ∏{} -> ADDITION ∑{} = 0 (IDENTITY VALUE) -> MULTIPLICATION ∏{} = 1 (IDENTITY VALUE)
  //  -> a⁰ = 1 (a ≠ 0) above ∏{} = 1 -> Multiplication Machine (6 -> 0 -> 0! = [1])
  //  -> 0! = 1 above a⁰ = 1
  // =========================================================================
  {
    const sc = S['s06-empty-product'];
    const tAdd = findWordTime('s06-empty-product', 'add', 0, 12.0) - sc.start;
    const tMul = findWordTime('s06-empty-product', 'multiplication', 0, 26.0) - sc.start;
    const tPow = findWordTime('s06-empty-product', 'zero', 4, 39.0) - sc.start;
    const tMach = findWordTime('s06-empty-product', 'machine', 0, 52.0) - sc.start;
    const tMach0 = findWordTime('s06-empty-product', 'vanish', 0, 66.0) - sc.start;
    const tMach1 = findWordTime('s06-empty-product', 'starting', 0, 73.0) - sc.start;
    const tWrap = findWordTime('s06-empty-product', 'seeing', 0, 84.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        drawPartCard(ctx, 'PART 5', 'The empty product and a universal principle', localT, sc.leadIn);
        const fadeOut = 1 - smoothstep(sc.duration - 0.8, sc.duration - 0.1, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: ∏{}
        const aProd0 = smoothstep(sc.leadIn, sc.leadIn + 0.6, localT) * (1 - smoothstep(tAdd - 0.5, tAdd, localT));
        if (aProd0 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aProd0;
          ctext(ctx, '∏{}', 960, 520, { size: 128, family: FONT_MATH, color: M.white });
          ctext(ctx, 'EMPTY PRODUCT', 960, 650, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctx.restore();
        }

        // Beat B: ADDITION ∑{} = 0
        const aAdd = smoothstep(tAdd - 0.1, tAdd + 0.5, localT) * (1 - smoothstep(tMul - 0.5, tMul, localT));
        if (aAdd > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aAdd;
          ctext(ctx, 'ADDITION', 960, 385, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctext(ctx, '∑{} = 0', 960, 520, { size: 120, family: FONT_MATH, color: M.white });
          ctext(ctx, 'IDENTITY VALUE', 960, 645, { size: 26, family: FONT_SANS, color: M.dim, letterSpacing: 3 });
          ctx.restore();
        }

        // Beat C: MULTIPLICATION ∏{} = 1
        const aMul = smoothstep(tMul - 0.1, tMul + 0.5, localT) * (1 - smoothstep(tPow - 0.5, tPow, localT));
        if (aMul > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aMul;
          ctext(ctx, 'MULTIPLICATION', 960, 385, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctext(ctx, '∏{} = 1', 960, 520, { size: 120, family: FONT_MATH, color: M.white });
          ctext(ctx, 'IDENTITY VALUE', 960, 645, { size: 26, family: FONT_SANS, color: M.gold, letterSpacing: 3 });
          ctx.restore();
        }

        // Beat D: a⁰ = 1 (a ≠ 0) above ∏{} = 1
        const aPow = smoothstep(tPow - 0.1, tPow + 0.5, localT) * (1 - smoothstep(tMach - 0.5, tMach, localT));
        if (aPow > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aPow;
          ctext(ctx, 'a⁰ = 1', 935, 415, { size: 86, family: FONT_SANS, color: M.white });
          ctext(ctx, '(a ≠ 0)', 1115, 425, { size: 30, family: FONT_SANS, color: M.dim });
          ctext(ctx, '∏{} = 1', 960, 575, { size: 96, family: FONT_MATH, color: M.white });
          ctx.restore();
        }

        // Beat E: Multiplication Machine (drops 2, 3 -> shows 6; then 0 fails; then starts at 1 -> 0! = [ 1 ])
        const aMach = smoothstep(tMach - 0.1, tMach + 0.6, localT) * (1 - smoothstep(tWrap - 0.6, tWrap - 0.05, localT));
        if (aMach > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aMach;
          if (localT < tMach0 - 2.0) {
            const dropP = clamp((localT - tMach) / 6.0, 0, 1);
            const val = dropP < 0.35 ? '2' : '6';
            drawMultMachine(ctx, 960, 540, val, 1, false, Math.max(0, 1 - Math.abs(dropP - 0.35) * 12));
          } else if (localT < tMach1) {
            drawMultMachine(ctx, 960, 540, '0', 1, false, 0);
            ctext(ctx, 'EVERYTHING MULTIPLIED BY 0 VANISHES', 960, 740, {
              size: 26,
              family: FONT_SANS,
              color: M.red,
              letterSpacing: 2,
            });
          } else {
            ctext(ctx, '0!  =', 680, 540, { size: 78, family: FONT_SANS, color: M.white });
            drawMultMachine(ctx, 1020, 540, '1', 1, true, 0);
          }
          ctx.restore();
        }

        // Beat F: 0! = 1 stacked above a⁰ = 1
        const aWrap = smoothstep(tWrap - 0.1, tWrap + 0.6, localT);
        if (aWrap > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aWrap;
          ctext(ctx, '0! = 1', 960, 465, { size: 92, family: FONT_SANS, color: M.white });
          ctext(ctx, 'a⁰ = 1', 960, 610, { size: 84, family: FONT_SANS, color: M.dim });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 6: Convention or Truth? (~8:21 .. 9:40)
  //  0! = ? -> 0! = 1 / CONVENTION OR TRUTH? -> "ends as an inevitable truth"
  //  -> 0! = 1 above intact formulas -> pointer diagram (doing nothing <- 0! = 1 -> one way)
  //  -> clean closing 0! = 1
  // =========================================================================
  {
    const sc = S['s07-conclusion'];
    const tConvQ = findWordTime('s07-conclusion', 'convention', 0, 8.0) - sc.start;
    const tInev = findWordTime('s07-conclusion', 'inevitable', 0, 20.0) - sc.start;
    const tForm = findWordTime('s07-conclusion', 'combination', 0, 32.0) - sc.start;
    const tNothing = findWordTime('s07-conclusion', 'nothing', 0, 45.0) - sc.start;
    const tClose = findWordTime('s07-conclusion', 'thank', 0, 62.0) - sc.start;

    player.add({
      zIndex: 10,
      render(ctx, t) {
        if (!ctx || t < sc.start || t > sc.end) return;
        const localT = t - sc.start;
        const fadeOut = 1 - smoothstep(sc.duration - 1.6, sc.duration - 0.2, localT);
        ctx.save();
        ctx.globalAlpha *= fadeOut;

        // Beat A: 0! = ? -> 0! = 1 / CONVENTION OR TRUTH?
        const aA = smoothstep(0.3, 1.0, localT) * (1 - smoothstep(tInev - 0.6, tInev - 0.05, localT));
        if (aA > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aA;
          if (localT < tConvQ) {
            ctext(ctx, '0! = ?', 960, 540, { size: 112, family: FONT_SANS, color: M.white });
          } else {
            ctext(ctx, '0! = 1', 960, 505, { size: 112, family: FONT_SANS, color: M.white });
            ctext(ctx, 'CONVENTION OR TRUTH?', 960, 625, {
              size: 30,
              family: FONT_SANS,
              color: M.dim,
              letterSpacing: 3,
            });
          }
          ctx.restore();
        }

        // Beat B: "ends as an inevitable truth"
        const aB = smoothstep(tInev - 0.1, tInev + 0.5, localT) * (1 - smoothstep(tForm - 0.6, tForm - 0.05, localT));
        if (aB > 0.01) {
          ctext(ctx, 'ends as an inevitable truth', 960, 540, {
            size: 62,
            family: FONT_SANS,
            color: M.white,
            alpha: aB,
          });
        }

        // Beat C: 0! = 1 above intact formulas
        const aC = smoothstep(tForm - 0.1, tForm + 0.5, localT) * (1 - smoothstep(tNothing - 0.6, tNothing - 0.05, localT));
        if (aC > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aC;
          ctext(ctx, '0! = 1', 960, 420, { size: 108, family: FONT_SANS, color: M.white });
          drawCombSymbol(ctx, 640, 665, 'n', 'k', { size: 40, color: M.white });
          ctext(ctx, '=', 695, 665, { size: 38, color: M.white });
          drawFraction(ctx, 815, 665, 'n!', 'k!(n − k)!', { size: 32, color: M.white });
          ctext(ctx, 'n! = n × (n − 1)!', 1210, 665, { size: 42, family: FONT_SANS, color: M.white });
          ctx.restore();
        }

        // Beat D: Pointer diagram — "doing nothing" <- 0! = 1 -> "one way"
        const aD = smoothstep(tNothing - 0.1, tNothing + 0.5, localT) * (1 - smoothstep(tClose - 0.6, tClose - 0.05, localT));
        if (aD > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aD;
          ctext(ctx, '0! = 1', 960, 515, { size: 112, family: FONT_SANS, color: M.white });
          drawLine(ctx, 880, 575, 800, 635, { stroke: M.dim, lineWidth: 2 });
          drawLine(ctx, 1040, 575, 1120, 635, { stroke: M.dim, lineWidth: 2 });
          ctext(ctx, 'doing nothing', 770, 668, { size: 30, family: FONT_SANS, color: M.dim });
          ctext(ctx, 'one way', 1145, 668, { size: 30, family: FONT_SANS, color: M.dim });
          ctx.restore();
        }

        // Beat E: Clean closing 0! = 1
        const aE = smoothstep(tClose - 0.1, tClose + 0.6, localT);
        if (aE > 0.01) {
          ctext(ctx, '0! = 1', 960, 540, { size: 116, family: FONT_SANS, color: M.white, alpha: aE });
        }
        ctx.restore();
      },
    });
  }

  return tl;
}

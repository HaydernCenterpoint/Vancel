/**
 * zero-factorial-en.js — "Why Does 0! = 1?" (Full Motion-Design English Recreation)
 *
 * Faithful scene-by-scene recreation of median's "Tại sao 0! = 1?" in English,
 * built on Clockwork + SoundForge v3:
 *  - Pure pitch-black minimalist aesthetic (#000000), crisp vector typography
 *  - Rich motion design across all 7 chapters: spring physics pops/slides,
 *    stroke-drawn shelves & fraction bars, wave-bouncing factorials, parabolic
 *    book arcs with tilt/squash, walking stickman, bouncing gravity formula
 *    shatter, friend-selection arcs, and numbers physically dropping into the
 *    Multiplication Machine.
 *  - Clean, noise-free audio learned directly from the reference video:
 *    -15.5 LUFS, warm sub-bass AmbientPad v3 at -27 dB below voice,
 *    sparse pure-tonal cues only (zero chalk/paper/rub/click clutter), centered mono.
 */

import { createTimeline } from '../src/Timeline.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { FONT_MATH, FONT_SANS, glyph } from '../src/effects/text.js';
import { drawLine } from '../src/mobject/Shapes.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';
import { TIMING, findWordTime } from './zero-factorial-en-timing.js';

export const meta = {
  id: 'zero-factorial-en',
  title: 'Why Does 0! = 1? (Full Animated English Recreation · Clean Median Sound)',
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

/** Tactile damped spring (0 -> ~1.06 -> 1) over duration dur. */
function springPop(dt, dur = 0.65) {
  if (dt <= 0) return 0;
  const u = clamp(dt / dur, 0, 1);
  if (u >= 1) return 1;
  return 1 - Math.exp(-6.5 * u) * Math.cos(10.5 * u);
}

/** Centered glyph helper (median typography is dead-center by default). */
function ctext(ctx, str, x, y, opts = {}) {
  return glyph(ctx, str, x, y, { align: 'center', ...opts });
}

/** Minimalist median-style chapter card with slide-up & expanding accent rule. */
function drawPartCard(ctx, partLabel, title, t, dur = 2.4) {
  const aIn = smoothstep(0.12, 0.72, t);
  const aOut = 1 - smoothstep(dur - 0.65, dur - 0.08, t);
  const a = aIn * aOut;
  if (a <= 0.01) return;
  const dy = lerp(24, 0, easeOutCubic((t - 0.1) / 0.65));
  const ruleP = easeOutCubic((t - 0.25) / 0.65);
  ctx.save();
  ctx.globalAlpha *= a;
  if (partLabel) {
    ctext(ctx, partLabel, 960, 482 + dy * 0.6, { size: 22, family: FONT_SANS, color: M.dim, letterSpacing: 3 });
  }
  ctext(ctx, title, 960, 540 + dy, { size: 46, family: FONT_SANS, color: M.white });
  // Subtle expanding divider line
  const halfW = 90 * ruleP;
  drawLine(ctx, 960 - halfW, 592 + dy, 960 + halfW, 592 + dy, {
    stroke: 'rgba(255,255,255,0.22)',
    lineWidth: 1.5,
  });
  ctx.restore();
}

/** Draw a clean horizontal shelf bar that expands outward from center. */
function drawShelfBar(ctx, cx, y, w, alpha = 1, drawP = 1) {
  const p = clamp(drawP, 0, 1);
  if (alpha <= 0.01 || p <= 0.01) return;
  const curW = w * p;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = '#5a5a5a';
  ctx.beginPath();
  ctx.roundRect(cx - curW / 2, y, curW, 12, 4);
  ctx.fill();
  ctx.restore();
}

/** Draw a minimalist vertical book with optional rotation & squash/stretch scale. */
function drawBook(ctx, cx, bottomY, w, h, label, variant = 'white', alpha = 1, rot = 0, scaleX = 1, scaleY = 1) {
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
  ctx.translate(cx, bottomY);
  ctx.scale(scaleX, scaleY);
  ctx.translate(0, -h / 2);
  if (rot) ctx.rotate(rot);
  ctx.fillStyle = st.fill;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 4);
  ctx.fill();
  ctx.fillStyle = st.band;
  ctx.fillRect(-w / 2, -h / 2 + 16, w, 6);
  ctx.fillRect(-w / 2, h / 2 - 22, w, 6);
  ctx.fillStyle = st.text;
  ctx.font = `600 ${Math.round(w * 0.42)}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 2);
  ctx.restore();
}

/** Draw an animated marching-ants dashed placeholder slot on a shelf. */
function drawBookSlot(ctx, cx, bottomY, w, h, alpha = 1, t = 0) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = 'rgba(255,255,255,0.32)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 6]);
  ctx.lineDashOffset = -t * 18;
  ctx.beginPath();
  ctx.roundRect(cx - w / 2, bottomY - h, w, h, 4);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

/** Draw the 3-tier white empty bookshelf stroke-by-stroke. */
function draw3TierShelf(ctx, cx, cy, w, h, alpha = 1, lineWidth = 10, drawP = 1) {
  const p = clamp(drawP, 0, 1);
  if (alpha <= 0.01 || p <= 0.01) return;
  const x0 = cx - w / 2;
  const y0 = cy - h / 2;
  const x1 = cx + w / 2;
  const y1 = cy + h / 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = M.white;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';
  // 4 outer edges sequentially in p ∈ [0, 0.7]
  const pTop = clamp(p / 0.18, 0, 1);
  const pRight = clamp((p - 0.16) / 0.18, 0, 1);
  const pBot = clamp((p - 0.32) / 0.18, 0, 1);
  const pLeft = clamp((p - 0.48) / 0.18, 0, 1);
  const pBar1 = clamp((p - 0.64) / 0.18, 0, 1);
  const pBar2 = clamp((p - 0.80) / 0.20, 0, 1);

  ctx.beginPath();
  if (pTop > 0) { ctx.moveTo(x0, y0); ctx.lineTo(lerp(x0, x1, pTop), y0); }
  if (pRight > 0) { ctx.moveTo(x1, y0); ctx.lineTo(x1, lerp(y0, y1, pRight)); }
  if (pBot > 0) { ctx.moveTo(x1, y1); ctx.lineTo(lerp(x1, x0, pBot), y1); }
  if (pLeft > 0) { ctx.moveTo(x0, y1); ctx.lineTo(x0, lerp(y1, y0, pLeft)); }
  if (pBar1 > 0) { ctx.moveTo(x0, cy - h / 6); ctx.lineTo(lerp(x0, x1, pBar1), cy - h / 6); }
  if (pBar2 > 0) { ctx.moveTo(x0, cy + h / 6); ctx.lineTo(lerp(x0, x1, pBar2), cy + h / 6); }
  ctx.stroke();
  ctx.restore();
}

/** Draw a clean stacked fraction with animated vinculum bar. */
function drawFraction(ctx, cx, cy, num, den, opts = {}) {
  const size = opts.size ?? 44;
  const color = opts.color ?? M.white;
  const alpha = opts.alpha ?? 1;
  const barP = clamp(opts.barP ?? 1, 0, 1);
  const numOff = opts.numOff ?? 0;
  const denOff = opts.denOff ?? 0;
  if (alpha <= 0.01) return 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.font = `500 ${size}px ${FONT_SANS}`;
  const numW = ctx.measureText(num).width;
  const denW = ctx.measureText(den).width;
  const barW = Math.max(numW, denW) + size * 0.45;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(num, cx, cy - size * 0.68 + numOff);
  ctx.fillText(den, cx, cy + size * 0.72 + denOff);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(2, size * 0.06);
  ctx.beginPath();
  ctx.moveTo(cx - (barW * barP) / 2, cy);
  ctx.lineTo(cx + (barW * barP) / 2, cy);
  ctx.stroke();
  ctx.restore();
  return barW;
}

/** Draw C_n^k notation cleanly. */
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

function drawPinnedCombHeader(ctx, alpha = 1) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  drawCombSymbol(ctx, 845, 118, 'n', 'k', { size: 32, color: M.dim });
  ctext(ctx, '=', 890, 118, { size: 30, color: M.dim });
  drawFraction(ctx, 995, 118, 'n!', 'k!(n − k)!', { size: 26, color: M.dim });
  ctx.restore();
}

function drawFriendDot(ctx, cx, cy, r, letter, state = 'normal', alpha = 1, scale = 1) {
  if (alpha <= 0.01 || scale <= 0.01) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  if (state === 'gold') {
    ctx.shadowColor = M.gold;
    ctx.shadowBlur = 18;
    ctx.fillStyle = M.gold;
  } else if (state === 'dim') {
    ctx.fillStyle = '#3c3c3c';
  } else {
    ctx.fillStyle = M.white;
  }
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  if (letter && state !== 'dim') {
    ctx.fillStyle = '#111111';
    ctx.font = `700 ${Math.round(r * 0.92)}px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(letter, 0, 1);
  }
  ctx.restore();
}

/** Animated calm minimalist stickman: walks in, then stands peacefully breathing. */
function drawAnimatedStickman(ctx, cx, feetY, alpha = 1, walkPhase = 0, isWalking = false, breatheT = 0) {
  if (alpha <= 0.01) return;
  const bob = isWalking ? Math.abs(Math.sin(walkPhase)) * 7 : Math.sin(breatheT * 2.1) * 2;
  const legSwing = isWalking ? Math.sin(walkPhase) * 32 : 26;
  const armSwing = isWalking ? Math.sin(walkPhase) * 26 : 0;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = M.white;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Head
  ctx.beginPath();
  ctx.arc(cx, feetY - 215 - bob, 22, 0, Math.PI * 2);
  ctx.stroke();
  // Torso
  ctx.beginPath();
  ctx.moveTo(cx, feetY - 193 - bob);
  ctx.lineTo(cx, feetY - 95 - bob);
  // Arms
  ctx.moveTo(cx, feetY - 175 - bob);
  ctx.lineTo(cx - 38 + armSwing, feetY - 115 - bob);
  ctx.moveTo(cx, feetY - 175 - bob);
  ctx.lineTo(cx + 38 - armSwing, feetY - 115 - bob);
  // Legs
  ctx.moveTo(cx, feetY - 95 - bob);
  ctx.lineTo(cx - legSwing, feetY);
  ctx.moveTo(cx, feetY - 95 - bob);
  ctx.lineTo(cx + legSwing, feetY);
  ctx.stroke();
  ctx.restore();
}

/** Build deterministic gravity+bounce debris particles for the "0! = 0 breaks math" beat. */
function buildDebris(seed = 2026) {
  const rng = mulberry32(seed);
  const tokens = [
    'n!', 'C(n,k)', 'e', 'sin x', 'k!', '(n−1)!', '1/0!', '÷ 0', 'x³/3!', 'Pₙ',
    'A(n,k)', '0!', '∑', '∏', '∞', 'x⁵/5!', 'n!/(n−k)!', '1/2!', '1/1!', '≠',
    'NaN', 'n', 'k', '!', '=', '×', '÷', '0', '1', 'x',
  ];
  const items = [];
  for (let i = 0; i < 42; i++) {
    items.push({
      txt: tokens[i % tokens.length],
      x0: 260 + rng() * 1400,
      y0: 210 + rng() * 440,
      vx: (rng() - 0.5) * 160,
      vy0: -120 - rng() * 160,
      yFloor: 995 + rng() * 62,
      rotSpeed: (rng() - 0.5) * 5.2,
      delay: rng() * 0.28,
      size: 24 + Math.round(rng() * 14),
    });
  }
  return items;
}

/** Draw the Multiplication Machine with spring impact squish & glowing LCD. */
function drawMultMachine(ctx, cx, cy, displayText, alpha = 1, opts = {}) {
  if (alpha <= 0.01) return;
  const highlight = opts.highlight ?? false;
  const errorFlash = opts.errorFlash ?? 0;
  const squish = opts.squish ?? 0; // 0..1 impact impulse
  const sx = 1 + squish * 0.07;
  const sy = 1 - squish * 0.06;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);

  const w = 360;
  const h = 230;
  // Top input funnel slot
  ctx.fillStyle = '#2a2a2a';
  ctx.beginPath();
  ctx.roundRect(-54, -h / 2 - 14, 108, 18, 6);
  ctx.fill();

  // Chassis
  ctx.fillStyle = '#1b1b1b';
  ctx.strokeStyle = errorFlash > 0.1 ? M.red : highlight ? M.gold : '#3a3a3a';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 18);
  ctx.fill();
  ctx.stroke();

  // LCD screen
  const sw = 284;
  const sh = 92;
  ctx.fillStyle = '#070707';
  ctx.strokeStyle = errorFlash > 0.1 ? M.red : highlight ? M.gold : '#666666';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(-sw / 2, -h / 2 + 30, sw, sh, 8);
  ctx.fill();
  ctx.stroke();

  const valScale = 1 + squish * 0.16;
  ctx.save();
  ctx.translate(0, -h / 2 + 76);
  ctx.scale(valScale, valScale);
  ctext(ctx, String(displayText), 0, 0, {
    size: 56,
    family: FONT_SANS,
    color: errorFlash > 0.1 ? M.red : highlight ? M.gold : M.white,
    glow: highlight ? M.gold : errorFlash > 0.1 ? M.red : false,
    glowBlur: 16,
  });
  ctx.restore();

  ctext(ctx, '×', 0, h / 2 - 44, { size: 42, family: FONT_SANS, color: M.dim });
  ctx.restore();
}

export default function zeroFactorialEn(player, { t0 = 0 } = {}) {
  const S = TIMING.scenes;
  const tl = createTimeline({ t0 });
  const DEBRIS = buildDebris(2026);

  // =========================================================================
  // Clean, Noise-Free SoundForge v3 Audio Design (learned from reference video)
  // =========================================================================
  const addSoftChapterCue = (sc) => {
    sfx(tl, 'swell-emphasis', sc.start + 0.95, { align: 'apex', dur: 1.5, apex: 0.85, volume: 0.24 });
  };

  sfx(tl, 'sub-drop', 0.25, { volume: 0.28 });
  sfx(tl, 'chime', findWordTime('s01-opening', 'one', 0, 4.5), { note: 'D4', volume: 0.24 });
  sfx(tl, 'place-soft', findWordTime('s01-opening', 'empty', 0, 22.0), { volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s01-opening', 'only', 0, 35.0), { note: 'D4', volume: 0.26 });

  const sc2 = S['s02-counting'];
  addSoftChapterCue(sc2);
  sfx(tl, 'chime', findWordTime('s02-counting', 'arrangements', 0, 18.0), { note: 'A4', volume: 0.22 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'first', 0, 28.0), { volume: 0.20 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'second', 0, 32.0), { volume: 0.20 });
  sfx(tl, 'place-soft', findWordTime('s02-counting', 'final', 0, 36.0), { volume: 0.20 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'six', 0, 41.0), { note: 'D4', volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'twenty', 0, 48.0), { note: 'E4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s02-counting', 'hundred', 0, 52.0), { note: 'F#4', volume: 0.22 });

  const sc3 = S['s03-empty-shelf'];
  addSoftChapterCue(sc3);
  sfx(tl, 'sub-drop', findWordTime('s03-empty-shelf', 'impossible', 0, 22.0), { volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s03-empty-shelf', 'done', 0, 46.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'sub-drop', findWordTime('s03-empty-shelf', 'breaks', 0, 68.0), { volume: 0.30 });
  sfx(tl, 'chord-reveal', findWordTime('s03-empty-shelf', 'coherent', 0, 79.0), { note: 'D4', volume: 0.26 });

  const sc4 = S['s04-combinations'];
  addSoftChapterCue(sc4);
  sfx(tl, 'chime', findWordTime('s04-combinations', 'ten', 0, 30.0), { note: 'A4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s04-combinations', 'all', 0, 41.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s04-combinations', 'has', 0, 58.0), { note: 'D4', volume: 0.25 });
  sfx(tl, 'chime', findWordTime('s04-combinations', 'empty', 0, 71.0), { note: 'F#4', volume: 0.22 });
  sfx(tl, 'chord-reveal', findWordTime('s04-combinations', 'must', 0, 84.0), { note: 'A4', volume: 0.25 });

  const sc5 = S['s05-backward'];
  addSoftChapterCue(sc5);
  sfx(tl, 'chime', findWordTime('s05-backward', 'divided', 0, 32.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'twenty', 0, 44.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'six', 0, 49.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'two', 1, 54.0), { volume: 0.18 });
  sfx(tl, 'place-soft', findWordTime('s05-backward', 'one', 3, 59.0), { volume: 0.18 });
  sfx(tl, 'chord-reveal', findWordTime('s05-backward', 'falls', 0, 72.0), { note: 'D4', volume: 0.26 });
  sfx(tl, 'sub-drop', findWordTime('s05-backward', 'undefined', 0, 85.0), { volume: 0.26 });

  const sc6 = S['s06-empty-product'];
  addSoftChapterCue(sc6);
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'addition', 0, 21.0), { note: 'D4', volume: 0.22 });
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'multiplication', 0, 28.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'chime', findWordTime('s06-empty-product', 'machine', 0, 52.0), { note: 'E4', volume: 0.22 });
  sfx(tl, 'sub-drop', findWordTime('s06-empty-product', 'vanish', 0, 68.0), { volume: 0.24 });
  sfx(tl, 'chord-reveal', findWordTime('s06-empty-product', 'starting', 1, 74.0), { note: 'D4', volume: 0.26 });

  const sc7 = S['s07-conclusion'];
  addSoftChapterCue(sc7);
  sfx(tl, 'chord-reveal', findWordTime('s07-conclusion', 'inevitable', 0, 21.0), { note: 'D4', volume: 0.26 });
  sfx(tl, 'chime', findWordTime('s07-conclusion', 'nothing', 0, 46.0), { note: 'A4', volume: 0.24 });
  sfx(tl, 'chord-reveal', findWordTime('s07-conclusion', 'thank', 0, 63.0), { note: 'D4', volume: 0.26 });

  player.bindTimeline(tl, t0);

  // Pure pitch-black background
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
  // =========================================================================
  {
    const sc = S['s01-opening'];
    const tOne = findWordTime('s01-opening', 'one', 0, 4.2) - sc.start;
    const tThree = findWordTime('s01-opening', 'three', 0, 7.5) - sc.start;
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

        // Beat A: 0! pops in -> = 1 slides out -> 3! = 3×2×1 cascades below -> 0! = ? × ? = 1 expands
        const aIntro = smoothstep(0.2, 0.7, localT) * (1 - smoothstep(tShelf - 0.7, tShelf - 0.1, localT));
        if (aIntro > 0.01) {
          const pop0 = springPop(localT - 0.25, 0.7);
          const eqP = easeOutCubic((localT - tOne + 0.3) / 0.6);
          const expandP = easeInOutCubic((localT - tMult) / 0.9);
          const liftMain = easeInOutCubic((localT - tThree) / 0.7) * (1 - expandP);
          const mainY = lerp(540, 460, liftMain);

          ctx.save();
          ctx.globalAlpha *= aIntro;
          if (expandP < 0.02) {
            const shiftL = lerp(0, -68, eqP);
            ctx.save();
            ctx.translate(960 + shiftL, mainY);
            ctx.scale(pop0, pop0);
            ctext(ctx, '0!', 0, 0, { size: 112, family: FONT_SANS, color: M.white });
            ctx.restore();
            if (eqP > 0.01) {
              ctext(ctx, '= 1', 960 + lerp(115, 76, eqP), mainY, {
                size: 112,
                family: FONT_SANS,
                color: M.white,
                alpha: eqP,
              });
            }
            // Sub-equation 3! = 3 × 2 × 1 cascading token-by-token
            const a3 = smoothstep(tThree - 0.1, tThree + 0.4, localT) * (1 - smoothstep(tMult - 0.4, tMult, localT));
            if (a3 > 0.01) {
              const toks = ['3!', '=', '3', '×', '2', '×', '1'];
              const xs = [735, 810, 885, 955, 1025, 1095, 1165];
              for (let i = 0; i < toks.length; i++) {
                const sp = springPop(localT - (tThree + i * 0.14), 0.5);
                if (sp <= 0.01) continue;
                ctx.save();
                ctx.translate(xs[i], 615 + (1 - sp) * 24);
                ctx.scale(sp, sp);
                ctext(ctx, toks[i], 0, 0, { size: 64, family: FONT_SANS, color: M.dim, alpha: a3 });
                ctx.restore();
              }
            }
          } else {
            const sep = lerp(0, 185, expandP);
            const bobQ = Math.sin((localT - tMult) * 3.2) * 5 * expandP;
            ctext(ctx, '0! =', 960 - sep - 95, 540, { size: 100, family: FONT_SANS, color: M.white });
            ctx.save();
            ctx.translate(960, 540 + bobQ);
            const qScale = springPop(localT - tMult - 0.15, 0.7);
            ctx.scale(qScale, qScale);
            ctext(ctx, '? × ?', 0, 0, { size: 100, family: FONT_SANS, color: M.gold, alpha: expandP });
            ctx.restore();
            ctext(ctx, '= 1', 960 + sep + 75, 540, { size: 100, family: FONT_SANS, color: M.white });
          }
          ctx.restore();
        }

        // Beat B: Stroke-drawn 3-tier empty bookshelf -> 0! = 1 springs in
        const aShelf = smoothstep(tShelf - 0.2, tShelf + 0.4, localT);
        if (aShelf > 0.01) {
          const drawP = easeInOutCubic((localT - (tShelf - 0.1)) / 1.8);
          const dimShelf = smoothstep(tNotZero - 0.2, tNotZero + 0.7, localT);
          draw3TierShelf(ctx, 960, 495, 420, 560, aShelf * lerp(0.95, 0.24, dimShelf), 12, drawP);

          if (dimShelf > 0.01) {
            const sp = springPop(localT - (tNotZero - 0.1), 0.7);
            ctx.save();
            ctx.translate(960, 515);
            ctx.scale(sp, sp);
            ctext(ctx, '0! = 1', 0, 0, { size: 108, family: FONT_SANS, color: M.white, alpha: dimShelf });
            ctx.restore();
            const dy = lerp(26, 0, easeOutCubic((localT - tNotZero) / 0.7));
            ctext(ctx, 'NUMBER OF WAYS ≠ 0', 960, 860 + dy, {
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

        // Beat A: n! slides left, then "= 1 × 2 × 3 × ... × n" cascades with wave bounce
        const aDef = smoothstep(sc.leadIn, sc.leadIn + 0.6, localT) * (1 - smoothstep(tBorn - 0.5, tBorn, localT));
        if (aDef > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aDef;
          const slideP = easeInOutCubic((localT - tDef + 0.4) / 0.8);
          const nX = lerp(960, 560, slideP);
          const nPop = springPop(localT - sc.leadIn, 0.65);
          ctx.save();
          ctx.translate(nX, 540);
          ctx.scale(nPop, nPop);
          ctext(ctx, 'n!', 0, 0, { size: 84, family: FONT_SANS, color: M.white });
          ctx.restore();

          if (slideP > 0.05) {
            const toks = ['=', '1', '×', '2', '×', '3', '×', '···', '×', 'n'];
            const xs = [648, 728, 804, 880, 956, 1032, 1108, 1196, 1284, 1356];
            for (let i = 0; i < toks.length; i++) {
              const dt = localT - (tDef + i * 0.13);
              const sp = springPop(dt, 0.55);
              if (sp <= 0.01) continue;
              // Gentle continuous wave ripple across numbers
              const wave = Math.sin(localT * 2.6 - i * 0.55) * (i % 2 === 1 ? 8 : 0);
              ctx.save();
              ctx.translate(xs[i], 540 + (1 - sp) * 26 + wave);
              ctx.scale(sp, sp);
              ctext(ctx, toks[i], 0, 0, { size: 74, family: FONT_SANS, color: M.white });
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // Beat B: "factorials were born to count [arrangements]" with sweeping white highlight pill
        const aBorn = smoothstep(tBorn - 0.1, tBorn + 0.4, localT) * (1 - smoothstep(tBooks - 0.6, tBooks - 0.05, localT));
        if (aBorn > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBorn;
          const dy = lerp(22, 0, easeOutCubic((localT - tBorn) / 0.55));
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
          ctx.fillText(prefix, sx, 540 + dy);
          const pillP = easeOutCubic((localT - tBorn - 0.45) / 0.55);
          ctx.fillStyle = M.white;
          ctx.beginPath();
          ctx.roundRect(sx + w1, 506 + dy, (w2 + 20) * pillP, 68, 6);
          ctx.fill();
          ctx.fillStyle = pillP > 0.45 ? '#000000' : M.white;
          ctx.fillText(word, sx + w1 + 10, 540 + dy);
          ctx.restore();
        }

        // Beat C: Books A, B, C arcing onto shelf slots with tilt + landing squash
        const aBooks = smoothstep(tBooks - 0.1, tBooks + 0.5, localT) * (1 - smoothstep(tFour - 0.6, tFour - 0.05, localT));
        if (aBooks > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBooks;
          const shelfY = 585;
          const slotX = [820, 960, 1100];
          const bw = 72;
          const bh = 165;
          const shelfP = easeOutCubic((localT - tBooks) / 0.65);
          drawShelfBar(ctx, 960, shelfY, 460, 1, shelfP);
          for (let i = 0; i < 3; i++) {
            const sa = smoothstep(tBooks + 0.25 + i * 0.12, tBooks + 0.55 + i * 0.12, localT);
            drawBookSlot(ctx, slotX[i], shelfY, bw, bh, sa * 0.85, localT);
          }

          const flyBook = (tStart, x0, x1, label, variant) => {
            const p = easeInOutCubic((localT - tStart) / 0.85);
            const x = lerp(x0, x1, p);
            const arc = Math.sin(p * Math.PI) * 85;
            const y = lerp(shelfY - 30, shelfY, p) - arc;
            const tilt = Math.sin(p * Math.PI) * 0.16;
            // Landing squash right after p reaches 1
            const landDt = localT - (tStart + 0.82);
            const squash = landDt > 0 && landDt < 0.35 ? Math.sin((landDt / 0.35) * Math.PI) * 0.08 : 0;
            drawBook(ctx, x, y, bw, bh, label, variant, 1, tilt, 1 + squash, 1 - squash);
            return p;
          };

          const p1 = flyBook(tFirst, 490, slotX[0], 'A', 'white');
          const p2 = flyBook(tSecond, 585, slotX[1], 'B', 'light');
          const p3 = flyBook(tFinal, 680, slotX[2], 'C', 'dark');

          if (localT < tMult6) {
            const nums = [
              { v: '3', t: tFirst + 0.2, x: slotX[0] },
              { v: '2', t: tSecond + 0.2, x: slotX[1] },
              { v: '1', t: tFinal + 0.2, x: slotX[2] },
            ];
            for (const n of nums) {
              const sp = springPop(localT - n.t, 0.55);
              if (sp <= 0.01) continue;
              ctx.save();
              ctx.translate(n.x, shelfY + 62);
              ctx.scale(sp, sp);
              ctext(ctx, n.v, 0, 0, { size: 46, family: FONT_SANS, color: M.white });
              ctx.restore();
            }
          } else {
            const sp = springPop(localT - tMult6, 0.65);
            ctx.save();
            ctx.translate(960, shelfY + 86);
            ctx.scale(sp, sp);
            ctext(ctx, '3 × 2 × 1 = 6  =  3!', 0, 0, { size: 50, family: FONT_SANS, color: M.white });
            ctx.restore();
          }
          void (p1 + p2 + p3);
          ctx.restore();
        }

        // Beat D: 4! = 24, 5! = 120 with smooth slide-in -> glowing breathing n!
        const aGrow = smoothstep(tFour - 0.1, tFour + 0.45, localT) * (1 - smoothstep(tEndBooks - 0.6, tEndBooks - 0.05, localT));
        if (aGrow > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aGrow;
          if (localT < tFive) {
            const sp = springPop(localT - tFour, 0.65);
            const cnt = Math.round(lerp(6, 24, easeOutCubic((localT - tFour) / 0.8)));
            ctx.save();
            ctx.translate(960, 540 + (1 - sp) * 28);
            ctx.scale(sp, sp);
            ctext(ctx, `4! = 1 × 2 × 3 × 4 = ${cnt}`, 0, 0, { size: 66, family: FONT_SANS, color: M.white });
            ctx.restore();
          } else if (localT < tRow) {
            const sp = springPop(localT - tFive, 0.65);
            const cnt = Math.round(lerp(24, 120, easeOutCubic((localT - tFive) / 0.9)));
            ctx.save();
            ctx.translate(960, 540 + (1 - sp) * 28);
            ctx.scale(sp, sp);
            ctext(ctx, `5! = 1 × 2 × 3 × 4 × 5 = ${cnt}`, 0, 0, { size: 64, family: FONT_SANS, color: M.white });
            ctx.restore();
          } else {
            const pulse = 20 + Math.sin((localT - tRow) * 3.5) * 14;
            const sp = springPop(localT - tRow, 0.7);
            ctx.save();
            ctx.translate(650, 540);
            ctx.scale(sp, sp);
            ctext(ctx, 'n!', 0, 0, {
              size: 76,
              family: FONT_SANS,
              color: M.white,
              glow: M.white,
              glowBlur: pulse,
            });
            ctx.restore();
            ctext(ctx, '= 1 × 2 × 3 × ··· × n', 1030, 540, { size: 68, family: FONT_SANS, color: M.dim });
          }
          ctx.restore();
        }

        // Beat E: Books smoothly parabolic-swapping through all 6 permutations!
        const aShuf = smoothstep(tEndBooks - 0.1, tEndBooks + 0.55, localT);
        if (aShuf > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aShuf;
          const shelfY = 585;
          const slots = [820, 960, 1100];
          const dtShuf = Math.max(0, localT - tEndBooks);
          const stepDur = 1.6;
          const phase = Math.floor(dtShuf / stepDur) % 6;
          const subP = easeInOutCubic((dtShuf % stepDur) / 0.65);
          const orders = [
            [0, 1, 2],
            [0, 2, 1],
            [2, 0, 1],
            [2, 1, 0],
            [1, 2, 0],
            [1, 0, 2],
          ];
          const cur = orders[phase];
          const nxt = orders[(phase + 1) % 6];
          drawShelfBar(ctx, 960, shelfY, 460, 1, 1);
          const labels = ['A', 'B', 'C'];
          const vars = ['white', 'light', 'dark'];
          for (let i = 0; i < 3; i++) {
            const x0 = slots[cur[i]];
            const x1 = slots[nxt[i]];
            const moving = x0 !== x1;
            const x = lerp(x0, x1, subP);
            const lift = moving ? Math.sin(subP * Math.PI) * (i === 1 ? 65 : 38) : 0;
            const tilt = moving ? Math.sin(subP * Math.PI) * (x1 > x0 ? 0.12 : -0.12) : 0;
            drawBook(ctx, x, shelfY - lift, 72, 165, labels[i], vars[i], 1, tilt);
          }
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 2: How Many Ways to Arrange an Empty Shelf (~1:54 .. 3:24)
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

        // Beat A: Shelf bar draws outward from center + sliding questions
        const aShelf = smoothstep(sc.leadIn, sc.leadIn + 0.6, localT) * (1 - smoothstep(tRedBook - 0.5, tRedBook, localT));
        if (aShelf > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aShelf;
          const shelfP = easeOutCubic((localT - sc.leadIn) / 0.8);
          drawShelfBar(ctx, 960, 560, 520, 1, shelfP);
          if (localT < tZeroQ) {
            const dy = lerp(20, 0, easeOutCubic((localT - sc.leadIn - 0.3) / 0.6));
            ctext(ctx, 'HOW MANY WAYS TO ARRANGE BOOKS ON THE SHELF?', 960, 760 + dy, {
              size: 26,
              family: FONT_SANS,
              color: M.white,
              letterSpacing: 2,
            });
          } else if (localT < tImposs) {
            const sp = springPop(localT - tZeroQ, 0.55);
            ctx.save();
            ctx.translate(960, 760);
            ctx.scale(sp, sp);
            ctext(ctx, 'NUMBER OF WAYS = 0 ?', 0, 0, {
              size: 30,
              family: FONT_SANS,
              color: M.white,
              letterSpacing: 2,
            });
            ctx.restore();
          } else {
            const dy = lerp(18, 0, easeOutCubic((localT - tImposs) / 0.5));
            ctext(ctx, 'NUMBER OF WAYS = 0  ⇔  IMPOSSIBLE TASK', 960, 760 + dy, {
              size: 28,
              family: FONT_SANS,
              color: M.dim,
              letterSpacing: 2,
            });
          }
          ctx.restore();
        }

        // Beat B: Red book B tries left, leaps right, then stretches & shakes impossibly on top!
        const aRed = smoothstep(tRedBook - 0.1, tRedBook + 0.45, localT) * (1 - smoothstep(tStand - 0.6, tStand - 0.1, localT));
        if (aRed > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aRed;
          const shelfY = 605;
          const dt = Math.max(0, localT - tRedBook);
          drawShelfBar(ctx, 960, shelfY, 520, 1, 1);
          drawBook(ctx, 845, shelfY, 76, 175, 'A', 'white', 1);
          drawBook(ctx, 1075, shelfY, 76, 175, 'C', 'dark', 1);

          if (dt < 2.2) {
            // Try left slot -> leap to right slot
            const hop = easeInOutCubic((dt - 0.8) / 0.9);
            const bx = lerp(745, 1175, hop);
            const by = shelfY - Math.sin(hop * Math.PI) * 140;
            drawBook(ctx, bx, by, 76, 175, 'B', 'red', 1, Math.sin(hop * Math.PI) * 0.25);
          } else {
            // Stretch horizontally across top of A & C and shake!
            const pTop = easeOutCubic((dt - 2.2) / 0.7);
            const shake = Math.sin(dt * 18) * 6 * clamp((dt - 2.9) / 0.4, 0, 1);
            const bx = lerp(1175, 960, pTop) + shake;
            const by = lerp(shelfY, shelfY - 175, pTop);
            const rot = lerp(0, Math.PI / 2, pTop) + Math.sin(dt * 12) * 0.05;
            drawBook(ctx, bx, by, 72, 215, 'B', 'red', 1, rot);
          }
          ctext(ctx, 'NUMBER OF WAYS = 0  ⇔  IMPOSSIBLE TASK', 960, 760, {
            size: 28,
            family: FONT_SANS,
            color: M.dim,
            letterSpacing: 2,
          });
          ctx.restore();
        }

        // Beat C: Stickman walks in smoothly from right, stops beside empty shelf, breathes calmly
        const aStand = smoothstep(tStand - 0.1, tStand + 0.45, localT) * (1 - smoothstep(tEmptyPerm - 0.5, tEmptyPerm, localT));
        if (aStand > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aStand;
          const dt = Math.max(0, localT - tStand);
          const walkP = easeOutCubic(dt / 2.2);
          const sx = lerp(1640, 1300, walkP);
          const walking = walkP < 0.97;
          drawShelfBar(ctx, 760, 560, 480, 1, 1);
          drawAnimatedStickman(ctx, sx, 675, 1, dt * 8.5, walking, dt);
          ctx.restore();
        }

        // Beat D: Dashed box traces its perimeter around spring-popping 0! = 1
        const aBox = smoothstep(tEmptyPerm - 0.1, tEmptyPerm + 0.45, localT) * (1 - smoothstep(tWordplay - 0.5, tWordplay, localT));
        if (aBox > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBox;
          const dt = Math.max(0, localT - tEmptyPerm);
          const bw = 420;
          const bh = 165;
          const boxP = easeOutCubic(dt / 1.0);
          ctx.strokeStyle = 'rgba(255,255,255,0.72)';
          ctx.lineWidth = 2.5;
          ctx.setLineDash([10, 8]);
          ctx.lineDashOffset = -dt * 24;
          ctx.strokeRect(960 - (bw * boxP) / 2, 540 - (bh * boxP) / 2, bw * boxP, bh * boxP);
          ctx.setLineDash([]);
          drawShelfBar(ctx, 960, 540 + bh / 2 + 12, bw, 0.9, boxP);

          const sp = springPop(dt - 0.25, 0.65);
          ctx.save();
          ctx.translate(960, 540);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 1', 0, 0, { size: 76, family: FONT_SANS, color: M.white });
          ctx.restore();
          ctext(ctx, 'EMPTY PERMUTATION', 960, 710, {
            size: 24,
            family: FONT_SANS,
            color: M.dim,
            letterSpacing: 3,
            alpha: smoothstep(0.5, 1.1, dt),
          });
          ctx.restore();
        }

        // Beat E: Big '?' springs in and tilts gently
        const aQ = smoothstep(tWordplay - 0.1, tWordplay + 0.35, localT) * (1 - smoothstep(tBreaks - 0.5, tBreaks, localT));
        if (aQ > 0.01) {
          const dt = Math.max(0, localT - tWordplay);
          const sp = springPop(dt, 0.65);
          ctx.save();
          ctx.translate(960, 540);
          ctx.rotate(Math.sin(dt * 2.2) * 0.07);
          ctx.scale(sp, sp);
          ctext(ctx, '?', 0, 0, { size: 240, family: FONT_SANS, color: M.white, alpha: aQ });
          ctx.restore();
        }

        // Beat F: RED "0! = 0" shakes + 42 formula tokens shatter with real gravity & floor bounce!
        const aBreak = smoothstep(tBreaks - 0.1, tBreaks + 0.35, localT) * (1 - smoothstep(tCoherent - 0.6, tCoherent - 0.1, localT));
        if (aBreak > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aBreak;
          const fallT = Math.max(0, localT - tBreaks);
          const shakeX = fallT < 0.7 ? Math.sin(fallT * 45) * 10 * (1 - fallT / 0.7) : 0;
          const sp = springPop(fallT, 0.5);
          ctx.save();
          ctx.translate(960 + shakeX, 495);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 0', 0, 0, { size: 110, family: FONT_SANS, color: M.red, glow: M.red, glowBlur: 22 });
          ctx.restore();

          // Real gravity + floor bounce physics!
          const g = 1850;
          for (const d of DEBRIS) {
            const ft = Math.max(0, fallT - d.delay);
            let y = d.y0 + d.vy0 * ft + 0.5 * g * ft * ft;
            let rot = d.rotSpeed * ft;
            let x = d.x0 + d.vx * Math.min(ft, 1.3);
            if (y > d.yFloor) {
              // Compute impact time and damped bounce
              const over = y - d.yFloor;
              const bounce = Math.abs(Math.sin(over * 0.018)) * Math.exp(-over * 0.006) * 42;
              y = d.yFloor - bounce;
              rot = d.rotSpeed * 0.85;
            }
            ctx.save();
            ctx.translate(clamp(x, 80, 1840), y);
            ctx.rotate(rot);
            ctx.fillStyle = 'rgba(230,230,230,0.72)';
            ctx.font = `400 ${d.size}px ${FONT_SANS}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(d.txt, 0, 0);
            ctx.restore();
          }
          ctx.restore();
        }

        // Beat G: Intact 0! = 1 springs in while 6 formulas glide smoothly into floating orbit!
        const aCoh = smoothstep(tCoherent - 0.1, tCoherent + 0.6, localT);
        if (aCoh > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aCoh;
          const dt = Math.max(0, localT - tCoherent);
          const sp = springPop(dt, 0.7);
          ctx.save();
          ctx.translate(960, 540);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 1', 0, 0, { size: 108, family: FONT_SANS, color: M.white, glow: M.white, glowBlur: 12 });
          ctx.restore();

          const fly = (delay) => easeOutCubic((dt - delay) / 0.85);
          const drift = (i) => Math.sin(dt * 1.6 + i * 1.1) * 7;

          const p0 = fly(0.10);
          ctext(ctx, 'n! = n × (n − 1)!', lerp(300, 470, p0), 270 + drift(0), { size: 36, family: FONT_SANS, color: M.dim, alpha: p0 });

          const p1 = fly(0.22);
          ctx.save();
          ctx.globalAlpha *= p1;
          drawCombSymbol(ctx, lerp(1520, 1340, p1), 270 + drift(1), 'n', 'k', { size: 36, color: M.dim });
          ctext(ctx, '=', lerp(1570, 1390, p1), 270 + drift(1), { size: 34, color: M.dim });
          drawFraction(ctx, lerp(1680, 1500, p1), 270 + drift(1), 'n!', 'k!(n − k)!', { size: 28, color: M.dim });
          ctx.restore();

          const p2 = fly(0.34);
          ctext(ctx, 'Pₙ = n!', lerp(300, 470, p2), 540 + drift(2), { size: 36, family: FONT_SANS, color: M.dim, alpha: p2 });

          const p3 = fly(0.46);
          ctx.save();
          ctx.globalAlpha *= p3;
          ctext(ctx, 'A(n, k) =', lerp(1520, 1350, p3), 540 + drift(3), { size: 34, color: M.dim });
          drawFraction(ctx, lerp(1675, 1505, p3), 540 + drift(3), 'n!', '(n − k)!', { size: 28, color: M.dim });
          ctx.restore();

          const p4 = fly(0.58);
          ctext(ctx, 'e = 1/0! + 1/1! + 1/2! + ···', lerp(340, 510, p4), 810 + drift(4), { size: 34, family: FONT_SANS, color: M.dim, alpha: p4 });

          const p5 = fly(0.70);
          ctext(ctx, 'sin x = x − x³/3! + x⁵/5! − ···', lerp(1600, 1430, p5), 810 + drift(5), { size: 34, family: FONT_SANS, color: M.dim, alpha: p5 });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 3: The Combination Formula Demands 0! = 1 (~3:24 .. 5:07)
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

        // Beat A: C_n^k pops + 6 dots stagger-pop -> formula bar draws left-to-right
        const aIntro = smoothstep(sc.leadIn, sc.leadIn + 0.6, localT) * (1 - smoothstep(tEx1 - 0.5, tEx1, localT));
        if (aIntro > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aIntro;
          if (localT < tForm) {
            const sp = springPop(localT - sc.leadIn, 0.65);
            ctx.save();
            ctx.translate(960, 320);
            ctx.scale(sp, sp);
            drawCombSymbol(ctx, 0, 0, 'n', 'k', { size: 96, color: M.white });
            ctx.restore();
            const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
            for (let i = 0; i < 6; i++) {
              const ds = springPop(localT - (sc.leadIn + 0.5 + i * 0.12), 0.55);
              drawFriendDot(ctx, 635 + i * 130, 565, 36, letters[i], 'normal', 1, ds);
            }
          } else {
            const fp = easeOutCubic((localT - tForm) / 0.9);
            drawCombSymbol(ctx, lerp(780, 735, fp), 540, 'n', 'k', { size: 84, color: M.white });
            ctext(ctx, '=', 845, 540, { size: 72, color: M.white, alpha: fp });
            drawFraction(ctx, 1085, 540, 'n!', 'k!(n − k)!', {
              size: 64,
              color: M.white,
              barP: fp,
              numOff: lerp(-24, 0, fp),
              denOff: lerp(24, 0, fp),
            });
          }
          ctx.restore();
        }

        const aHeader = smoothstep(tEx1 - 0.1, tEx1 + 0.5, localT);
        if (aHeader > 0.01) drawPinnedCombHeader(ctx, aHeader);

        // Beat B: Example 1 — 5 friends, A & B lift up + gold arc connects them!
        const aEx1 = smoothstep(tEx1 - 0.1, tEx1 + 0.45, localT) * (1 - smoothstep(tEx2 - 0.6, tEx2 - 0.05, localT));
        if (aEx1 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx1;
          const dt = Math.max(0, localT - tEx1);
          const pickP = easeOutCubic((dt - 1.2) / 0.7);
          const letters = ['A', 'B', 'C', 'D', 'E'];
          for (let i = 0; i < 5; i++) {
            const ds = springPop(dt - i * 0.08, 0.5);
            const lift = i < 2 ? -22 * pickP : 0;
            const st = i < 2 && pickP > 0.2 ? 'gold' : 'normal';
            drawFriendDot(ctx, 700 + i * 130, 355 + lift, 36, letters[i], st, 1, ds);
          }
          // Curved selection arc between A and B
          if (pickP > 0.1) {
            ctx.save();
            ctx.strokeStyle = M.gold;
            ctx.lineWidth = 3;
            ctx.globalAlpha *= pickP;
            ctx.beginPath();
            ctx.moveTo(700, 290);
            ctx.quadraticCurveTo(765, 250, 830, 290);
            ctx.stroke();
            ctx.restore();
          }

          if (localT < tEx1Calc) {
            const fp = easeOutCubic((dt - 2.2) / 0.7);
            drawCombSymbol(ctx, 845, 625, '5', '2', { size: 62, color: M.white, alpha: fp });
            ctext(ctx, '=', 925, 625, { size: 54, color: M.white, alpha: fp });
            drawFraction(ctx, 1065, 625, '5!', '2! × 3!', { size: 46, color: M.white, alpha: fp, barP: fp });
          } else {
            const cp = easeOutCubic((localT - tEx1Calc) / 0.8);
            const resSp = springPop(localT - (tEx1Calc + 0.5), 0.6);
            drawCombSymbol(ctx, 565, 625, '5', '2', { size: 56, color: M.white });
            ctext(ctx, '=', 640, 625, { size: 50, color: M.white });
            drawFraction(ctx, 770, 625, '5!', '2! × 3!', { size: 44, color: M.white });
            ctext(ctx, '=', 900, 625, { size: 50, color: M.white, alpha: cp });
            drawFraction(ctx, 1025, 625, '120', '2 × 6', { size: 44, color: M.white, alpha: cp, barP: cp });
            ctx.save();
            ctx.translate(1205, 625);
            ctx.scale(resSp, resSp);
            ctext(ctx, '=  10', 0, 0, { size: 56, color: M.gold, glow: M.gold, glowBlur: 10 });
            ctx.restore();
          }
          ctx.restore();
        }

        // Beat C: Example 2 — ALL 5 friends lift together -> gold underbrace draws under 0!
        const aEx2 = smoothstep(tEx2 - 0.1, tEx2 + 0.45, localT) * (1 - smoothstep(tEx3 - 0.6, tEx3 - 0.05, localT));
        if (aEx2 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx2;
          const dt = Math.max(0, localT - tEx2);
          const letters = ['A', 'B', 'C', 'D', 'E'];
          for (let i = 0; i < 5; i++) {
            const lift = -18 * easeOutCubic((dt - 0.3 - i * 0.07) / 0.5);
            drawFriendDot(ctx, 700 + i * 130, 355 + lift, 36, letters[i], 'gold', 1, 1);
          }
          if (localT < tEx2Plug) {
            const sp = springPop(dt - 0.4, 0.6);
            ctx.save();
            ctx.translate(960, 625);
            ctx.scale(sp, sp);
            drawCombSymbol(ctx, -65, 0, '5', '5', { size: 64, color: M.white });
            ctext(ctx, '=  ?', 55, 0, { size: 60, color: M.white });
            ctx.restore();
          } else {
            const pp = easeOutCubic((localT - tEx2Plug) / 0.7);
            drawCombSymbol(ctx, 710, 625, '5', '5', { size: 60, color: M.white });
            ctext(ctx, '=', 795, 625, { size: 54, color: M.white });
            drawFraction(ctx, 945, 625, '5!', '5! × 0!', { size: 48, color: M.white, barP: pp });
            ctext(ctx, '=  1', 1125, 625, { size: 56, color: M.white });

            const bP = easeOutCubic((localT - tEx2Brace) / 0.55);
            if (bP > 0.01) {
              ctx.save();
              ctx.strokeStyle = M.gold;
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(975, 695);
              ctx.quadraticCurveTo(998, 714, lerp(975, 1020, bP), 695);
              ctx.stroke();
              const sp1 = springPop(localT - (tEx2Brace + 0.25), 0.6);
              ctx.translate(998, 745);
              ctx.scale(sp1, sp1);
              ctext(ctx, '1', 0, 0, { size: 44, family: FONT_SANS, color: M.gold, glow: M.gold, glowBlur: 12 });
              ctx.restore();
            }
          }
          ctx.restore();
        }

        // Beat D: Example 3 — Choose 0 (circles gently sink & dim)
        const aEx3 = smoothstep(tEx3 - 0.1, tEx3 + 0.45, localT) * (1 - smoothstep(tFinal - 0.6, tFinal - 0.05, localT));
        if (aEx3 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aEx3;
          const dt = Math.max(0, localT - tEx3);
          const sink = easeOutCubic(dt / 0.7) * 14;
          for (let i = 0; i < 5; i++) {
            drawFriendDot(ctx, 700 + i * 130, 355 + sink, 36, '', 'dim', 1, 1);
          }
          if (localT < tEx3Plug) {
            const sp = springPop(dt - 0.3, 0.6);
            ctx.save();
            ctx.translate(960, 625);
            ctx.scale(sp, sp);
            drawCombSymbol(ctx, -65, 0, '5', '0', { size: 64, color: M.white });
            ctext(ctx, '=  ?', 55, 0, { size: 60, color: M.white });
            ctx.restore();
          } else {
            const pp = easeOutCubic((localT - tEx3Plug) / 0.7);
            drawCombSymbol(ctx, 710, 625, '5', '0', { size: 60, color: M.white });
            ctext(ctx, '=', 795, 625, { size: 54, color: M.white });
            drawFraction(ctx, 945, 625, '5!', '0! × 5!', { size: 48, color: M.white, barP: pp });
            ctext(ctx, '=  1', 1125, 625, { size: 56, color: M.white });
          }
          ctx.restore();
        }

        // Beat E: Final lock-in 0! = 1 springs cleanly
        const aFin = smoothstep(tFinal - 0.1, tFinal + 0.5, localT);
        if (aFin > 0.01) {
          const sp = springPop(localT - tFinal, 0.7);
          ctx.save();
          ctx.translate(960, 560);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 1', 0, 0, { size: 112, family: FONT_SANS, color: M.white, alpha: aFin });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 4: The Backward Pattern from n! (~5:07 .. 6:47)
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

        // Beat A: 1! .. 5! stagger-pop -> glide upward -> 5!=5×4!, 4!=4×3! slide in
        const aSeq = smoothstep(sc.leadIn, sc.leadIn + 0.5, localT) * (1 - smoothstep(tGeneral - 0.5, tGeneral, localT));
        if (aSeq > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aSeq;
          const lift = easeInOutCubic((localT - tConsec) / 0.8);
          const rowY = lerp(540, 220, lift);
          const rowSize = lerp(66, 34, lift);
          const rowColor = lift > 0.5 ? M.dim : M.white;
          for (let k = 1; k <= 5; k++) {
            const sp = springPop(localT - (sc.leadIn + (k - 1) * 0.9), 0.55);
            if (sp <= 0.01) continue;
            ctx.save();
            ctx.translate(640 + (k - 1) * 160, rowY);
            ctx.scale(sp, sp);
            ctext(ctx, `${k}!`, 0, 0, { size: rowSize, family: FONT_SANS, color: rowColor });
            ctx.restore();
          }
          if (lift > 0.1) {
            const dy5 = lerp(28, 0, easeOutCubic((localT - tConsec) / 0.6));
            ctext(ctx, '5! = 5 × 4!', 960, 440 + dy5, { size: 64, family: FONT_SANS, color: M.white, alpha: lift });
            const p4 = easeOutCubic((localT - (tConsec + 3.2)) / 0.6);
            ctext(ctx, '4! = 4 × 3!', 960, 550 + lerp(28, 0, p4), { size: 64, family: FONT_SANS, color: M.white, alpha: p4 });
          }
          ctx.restore();
        }

        // Beat B: n! = n × (n − 1)! springs in
        const aGen = smoothstep(tGeneral - 0.1, tGeneral + 0.5, localT) * (1 - smoothstep(tRewrite - 0.5, tRewrite, localT));
        if (aGen > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aGen;
          const sp = springPop(localT - tGeneral, 0.7);
          ctx.save();
          ctx.translate(960, 540);
          ctx.scale(sp, sp);
          ctext(ctx, 'n! = n × (n − 1)!', 0, 0, { size: 84, family: FONT_SANS, color: M.white });
          ctx.restore();
          ctext(ctx, 'Pₙ = n!', 960, 820, { size: 30, family: FONT_SANS, color: M.muted });
          ctx.restore();
        }

        // Beat C: Step-down ladder — each row slides up with spring ease, active row glows, (-1)! shakes in red!
        const aLad = smoothstep(tRewrite - 0.1, tRewrite + 0.5, localT);
        if (aLad > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aLad;
          const hp = easeOutCubic((localT - tRewrite) / 0.7);
          ctext(ctx, '(n − 1)!  =', 925, 165, { size: 38, family: FONT_SANS, color: M.dim, align: 'right' });
          drawFraction(ctx, 985, 165, 'n!', 'n', { size: 34, color: M.dim, barP: hp });

          const rows = [
            { text: '5! = 120', t: tRewrite + 2.0 },
            { text: '4! = 120 ÷ 5 = 24', t: tFour },
            { text: '3! = 24 ÷ 4 = 6', t: tThree },
            { text: '2! = 6 ÷ 3 = 2', t: tTwo },
            { text: '1! = 2 ÷ 2 = 1', t: tOne },
            { text: '0! = 1 ÷ 1 = 1', t: tZero, gold: true },
            { text: '(−1)! = 1 ÷ 0 = undefined', t: tNeg, red: true },
          ];

          let activeIdx = -1;
          for (let i = 0; i < rows.length; i++) {
            if (localT >= rows[i].t) activeIdx = i;
          }
          const baseY = 305;
          const stepY = 92;
          for (let i = 0; i < rows.length; i++) {
            const dtR = localT - rows[i].t;
            if (dtR < -0.05) continue;
            const ra = smoothstep(-0.05, 0.35, dtR);
            const dy = lerp(26, 0, easeOutCubic(dtR / 0.5));
            const shake = rows[i].red && dtR > 0 && dtR < 0.7 ? Math.sin(dtR * 42) * 8 * (1 - dtR / 0.7) : 0;
            const isActive = i === activeIdx;
            const col = rows[i].red
              ? M.red
              : rows[i].gold && isActive
                ? M.gold
                : isActive
                  ? M.white
                  : M.dim;
            ctext(ctx, rows[i].text, 960 + shake, baseY + i * stepY + dy, {
              size: isActive ? 54 : 46,
              family: FONT_SANS,
              color: col,
              glow: rows[i].gold && isActive ? M.gold : rows[i].red ? M.red : false,
              glowBlur: 12,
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
  // ACT 5: Empty Product & Animated Multiplication Machine (~6:47 .. 8:21)
  // =========================================================================
  {
    const sc = S['s06-empty-product'];
    const tAdd = findWordTime('s06-empty-product', 'add', 0, 12.0) - sc.start;
    const tMul = findWordTime('s06-empty-product', 'multiplication', 0, 26.0) - sc.start;
    const tPow = findWordTime('s06-empty-product', 'wondered', 0, 38.3) - sc.start;
    const tMach = findWordTime('s06-empty-product', 'machine', 0, 52.0) - sc.start;
    const tMach0 = findWordTime('s06-empty-product', 'vanish', 0, 66.0) - sc.start;
    const tMach1 = findWordTime('s06-empty-product', 'starting', 1, 71.7) - sc.start;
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

        // Beat A: ∏{} springs in
        const aProd0 = smoothstep(sc.leadIn, sc.leadIn + 0.5, localT) * (1 - smoothstep(tAdd - 0.5, tAdd, localT));
        if (aProd0 > 0.01) {
          const sp = springPop(localT - sc.leadIn, 0.7);
          ctx.save();
          ctx.globalAlpha *= aProd0;
          ctx.save();
          ctx.translate(960, 520);
          ctx.scale(sp, sp);
          ctext(ctx, '∏{}', 0, 0, { size: 128, family: FONT_MATH, color: M.white });
          ctx.restore();
          ctext(ctx, 'EMPTY PRODUCT', 960, 650, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctx.restore();
        }

        // Beat B: ADDITION ∑{} = 0
        const aAdd = smoothstep(tAdd - 0.1, tAdd + 0.45, localT) * (1 - smoothstep(tMul - 0.5, tMul, localT));
        if (aAdd > 0.01) {
          const sp = springPop(localT - tAdd, 0.65);
          ctx.save();
          ctx.globalAlpha *= aAdd;
          ctext(ctx, 'ADDITION', 960, 385, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctx.save();
          ctx.translate(960, 520);
          ctx.scale(sp, sp);
          ctext(ctx, '∑{} = 0', 0, 0, { size: 120, family: FONT_MATH, color: M.white });
          ctx.restore();
          ctext(ctx, 'IDENTITY VALUE', 960, 645, { size: 26, family: FONT_SANS, color: M.dim, letterSpacing: 3 });
          ctx.restore();
        }

        // Beat C: MULTIPLICATION ∏{} = 1 with gold sweep underline
        const aMul = smoothstep(tMul - 0.1, tMul + 0.45, localT) * (1 - smoothstep(tPow - 0.5, tPow, localT));
        if (aMul > 0.01) {
          const dt = Math.max(0, localT - tMul);
          const sp = springPop(dt, 0.65);
          const ulP = easeOutCubic((dt - 0.4) / 0.7);
          ctx.save();
          ctx.globalAlpha *= aMul;
          ctext(ctx, 'MULTIPLICATION', 960, 385, { size: 28, family: FONT_SANS, color: M.dim, letterSpacing: 4 });
          ctx.save();
          ctx.translate(960, 520);
          ctx.scale(sp, sp);
          ctext(ctx, '∏{} = 1', 0, 0, { size: 120, family: FONT_MATH, color: M.white });
          ctx.restore();
          ctext(ctx, 'IDENTITY VALUE', 960, 645, { size: 26, family: FONT_SANS, color: M.gold, letterSpacing: 3 });
          drawLine(ctx, 960 - 115 * ulP, 672, 960 + 115 * ulP, 672, { stroke: M.gold, lineWidth: 2 });
          ctx.restore();
        }

        // Beat D: a⁰ = 1 (a ≠ 0) above ∏{} = 1
        const aPow = smoothstep(tPow - 0.1, tPow + 0.45, localT) * (1 - smoothstep(tMach - 0.5, tMach, localT));
        if (aPow > 0.01) {
          const dt = Math.max(0, localT - tPow);
          const sp = springPop(dt, 0.65);
          ctx.save();
          ctx.globalAlpha *= aPow;
          ctx.save();
          ctx.translate(935, 415);
          ctx.scale(sp, sp);
          ctext(ctx, 'a⁰ = 1', 0, 0, { size: 86, family: FONT_SANS, color: M.white });
          ctx.restore();
          ctext(ctx, '(a ≠ 0)', 1115, 425, { size: 30, family: FONT_SANS, color: M.dim });
          ctext(ctx, '∏{} = 1', 960, 575 + lerp(22, 0, easeOutCubic((dt - 0.3) / 0.6)), {
            size: 96,
            family: FONT_MATH,
            color: M.white,
          });
          ctx.restore();
        }

        // Beat E: Multiplication Machine — NUMBERS PHYSICALLY DROP IN FROM ABOVE!
        const aMach = smoothstep(tMach - 0.1, tMach + 0.5, localT) * (1 - smoothstep(tWrap - 0.6, tWrap - 0.05, localT));
        if (aMach > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aMach;
          const dt = Math.max(0, localT - tMach);

          if (localT < tMach0 - 2.0) {
            // Drop '2' at dt=1.2..2.2 -> hits machine at 2.2 -> display 1 -> 2
            // Drop '3' at dt=3.5..4.5 -> hits machine at 4.5 -> display 2 -> 6
            let disp = '1';
            let squish = 0;
            const drops = [
              { val: '2', t0: 1.2, tHit: 2.2, after: '2' },
              { val: '3', t0: 3.5, tHit: 4.5, after: '6' },
            ];
            for (const dr of drops) {
              if (dt >= dr.tHit) disp = dr.after;
              if (dt >= dr.t0 && dt < dr.tHit) {
                const u = (dt - dr.t0) / (dr.tHit - dr.t0);
                const y = lerp(190, 420, u * u);
                const fade = 1 - smoothstep(0.85, 1.0, u);
                ctext(ctx, dr.val, 960, y, { size: 58, family: FONT_SANS, color: M.gold, alpha: fade });
              }
              const hitDt = dt - dr.tHit;
              if (hitDt >= 0 && hitDt < 0.35) {
                squish = Math.max(squish, Math.sin((hitDt / 0.35) * Math.PI));
              }
            }
            drawMultMachine(ctx, 960, 540, disp, 1, { squish });
          } else if (localT < tMach1) {
            // Starting at 0: numbers drop in and vanish into 0!
            const zdt = Math.max(0, localT - (tMach0 - 2.0));
            const cycle = zdt % 1.8;
            let squish = 0;
            let errFlash = 0;
            const dropVal = ['2', '5', '7'][Math.floor(zdt / 1.8) % 3];
            if (cycle < 0.85) {
              const u = cycle / 0.85;
              ctext(ctx, dropVal, 960, lerp(200, 420, u * u), {
                size: 54,
                family: FONT_SANS,
                color: M.white,
                alpha: 1 - smoothstep(0.85, 1, u),
              });
            } else if (cycle < 1.25) {
              const u = (cycle - 0.85) / 0.4;
              squish = Math.sin(u * Math.PI);
              errFlash = 1 - u;
            }
            drawMultMachine(ctx, 960, 540, '0', 1, { squish, errorFlash: errFlash });
            ctext(ctx, 'EVERYTHING MULTIPLIED BY 0 VANISHES', 960, 745, {
              size: 26,
              family: FONT_SANS,
              color: M.red,
              letterSpacing: 2,
            });
          } else {
            // Machine slides right, 0! = slides in left, LCD glows gold '1'!
            const sp = easeOutCubic((localT - tMach1) / 0.8);
            const mx = lerp(960, 1045, sp);
            ctext(ctx, '0!  =', lerp(620, 700, sp), 540, { size: 78, family: FONT_SANS, color: M.white, alpha: sp });
            drawMultMachine(ctx, mx, 540, '1', 1, { highlight: true });
          }
          ctx.restore();
        }

        // Beat F: 0! = 1 stacked cleanly above a⁰ = 1
        const aWrap = smoothstep(tWrap - 0.1, tWrap + 0.5, localT);
        if (aWrap > 0.01) {
          const dt = Math.max(0, localT - tWrap);
          const sp = springPop(dt, 0.65);
          ctx.save();
          ctx.globalAlpha *= aWrap;
          ctx.save();
          ctx.translate(960, 465);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 1', 0, 0, { size: 92, family: FONT_SANS, color: M.white });
          ctx.restore();
          ctext(ctx, 'a⁰ = 1', 960, 610 + lerp(24, 0, easeOutCubic((dt - 0.25) / 0.6)), {
            size: 84,
            family: FONT_SANS,
            color: M.dim,
          });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  // =========================================================================
  // ACT 6: Convention or Truth? (~8:21 .. 9:40)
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
        const aA = smoothstep(0.25, 0.9, localT) * (1 - smoothstep(tInev - 0.6, tInev - 0.05, localT));
        if (aA > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aA;
          if (localT < tConvQ) {
            const sp = springPop(localT - 0.25, 0.65);
            ctx.save();
            ctx.translate(960, 540);
            ctx.scale(sp, sp);
            ctext(ctx, '0! = ?', 0, 0, { size: 112, family: FONT_SANS, color: M.white });
            ctx.restore();
          } else {
            const sp = springPop(localT - tConvQ, 0.6);
            ctx.save();
            ctx.translate(960, 505);
            ctx.scale(sp, sp);
            ctext(ctx, '0! = 1', 0, 0, { size: 112, family: FONT_SANS, color: M.white });
            ctx.restore();
            const dy = lerp(22, 0, easeOutCubic((localT - tConvQ) / 0.6));
            ctext(ctx, 'CONVENTION OR TRUTH?', 960, 625 + dy, {
              size: 30,
              family: FONT_SANS,
              color: M.dim,
              letterSpacing: 3,
            });
          }
          ctx.restore();
        }

        // Beat B: "ends as an inevitable truth" slides up cleanly
        const aB = smoothstep(tInev - 0.1, tInev + 0.45, localT) * (1 - smoothstep(tForm - 0.6, tForm - 0.05, localT));
        if (aB > 0.01) {
          const dy = lerp(28, 0, easeOutCubic((localT - tInev) / 0.7));
          ctext(ctx, 'ends as an inevitable truth', 960, 540 + dy, {
            size: 62,
            family: FONT_SANS,
            color: M.white,
            alpha: aB,
          });
        }

        // Beat C: 0! = 1 rises above intact formulas sliding in
        const aC = smoothstep(tForm - 0.1, tForm + 0.45, localT) * (1 - smoothstep(tNothing - 0.6, tNothing - 0.05, localT));
        if (aC > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aC;
          const dt = Math.max(0, localT - tForm);
          const sp = springPop(dt, 0.65);
          ctx.save();
          ctx.translate(960, 420);
          ctx.scale(sp, sp);
          ctext(ctx, '0! = 1', 0, 0, { size: 108, family: FONT_SANS, color: M.white });
          ctx.restore();
          const pL = easeOutCubic((dt - 0.25) / 0.65);
          const pR = easeOutCubic((dt - 0.65) / 0.65);
          ctx.save();
          ctx.globalAlpha *= pL;
          drawCombSymbol(ctx, 640, 665 + lerp(24, 0, pL), 'n', 'k', { size: 40, color: M.white });
          ctext(ctx, '=', 695, 665 + lerp(24, 0, pL), { size: 38, color: M.white });
          drawFraction(ctx, 815, 665 + lerp(24, 0, pL), 'n!', 'k!(n − k)!', { size: 32, color: M.white, barP: pL });
          ctx.restore();
          ctext(ctx, 'n! = n × (n − 1)!', 1210, 665 + lerp(24, 0, pR), {
            size: 42,
            family: FONT_SANS,
            color: M.white,
            alpha: pR,
          });
          ctx.restore();
        }

        // Beat D: Pointer lines draw outward from 0! = 1 -> "doing nothing" & "one way"
        const aD = smoothstep(tNothing - 0.1, tNothing + 0.45, localT) * (1 - smoothstep(tClose - 0.6, tClose - 0.05, localT));
        if (aD > 0.01) {
          ctx.save();
          ctx.globalAlpha *= aD;
          const dt = Math.max(0, localT - tNothing);
          const lp = easeOutCubic((dt - 0.2) / 0.7);
          ctext(ctx, '0! = 1', 960, 515, { size: 112, family: FONT_SANS, color: M.white });
          drawLine(ctx, 880, 575, 800, 635, { stroke: M.dim, lineWidth: 2, progress: lp });
          drawLine(ctx, 1040, 575, 1120, 635, { stroke: M.dim, lineWidth: 2, progress: lp });
          ctext(ctx, 'doing nothing', 770, 668 + lerp(16, 0, lp), { size: 30, family: FONT_SANS, color: M.dim, alpha: lp });
          ctext(ctx, 'one way', 1145, 668 + lerp(16, 0, lp), { size: 30, family: FONT_SANS, color: M.dim, alpha: lp });
          ctx.restore();
        }

        // Beat E: Clean closing 0! = 1 breathing gently
        const aE = smoothstep(tClose - 0.1, tClose + 0.6, localT);
        if (aE > 0.01) {
          const breathe = 1 + Math.sin((localT - tClose) * 1.4) * 0.015;
          ctx.save();
          ctx.translate(960, 540);
          ctx.scale(breathe, breathe);
          ctext(ctx, '0! = 1', 0, 0, { size: 116, family: FONT_SANS, color: M.white, alpha: aE });
          ctx.restore();
        }
        ctx.restore();
      },
    });
  }

  return tl;
}

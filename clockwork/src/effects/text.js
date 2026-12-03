/**
 * Clockwork Kinetic Text & Math Typography Primitives (Pure Canvas 2D)
 */

import { mulberry32, parseEase } from '../utils/math.js';

export const FONT_SANS = '"Google Sans Display", "Inter", "Segoe UI", system-ui, sans-serif';
export const FONT_MATH = '"STIX Two Math", "Cambria Math", "Google Sans Display", "Inter", serif';
export const FONT_MONO = '"JetBrains Mono", "Consolas", monospace';

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function buildFont(opts = {}) {
  if (opts.font) return opts.font;
  const style = opts.italic ? 'italic ' : '';
  const weight = opts.weight ?? 600;
  const size = opts.size ?? 64;
  const family = opts.family ?? (opts.math ? FONT_MATH : FONT_SANS);
  return `${style}${weight} ${size}px ${family}`;
}

function getMetrics(ctx, ch, size = 64) {
  const m = ctx.measureText(ch);
  const ascent = m.actualBoundingBoxAscent ?? size * 0.72;
  const descent = m.actualBoundingBoxDescent ?? size * 0.16;
  return {
    width: m.width,
    ascent,
    descent,
    height: ascent + descent,
  };
}

/**
 * Measure a string and return total box metrics plus per-glyph x offsets.
 */
export function measureGlyphs(ctx, str, opts = {}) {
  const text = String(str ?? '');
  const size = opts.size ?? 64;
  const tracking = opts.tracking ?? 0;
  ctx.save();
  ctx.font = buildFont(opts);
  const glyphs = [];
  let cursorX = 0;
  let maxAscent = 0;
  let maxDescent = 0;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const m = getMetrics(ctx, ch, size);
    glyphs.push({ ch, x: cursorX, width: m.width, ascent: m.ascent, descent: m.descent });
    cursorX += m.width + (i < text.length - 1 ? tracking : 0);
    if (m.ascent > maxAscent) maxAscent = m.ascent;
    if (m.descent > maxDescent) maxDescent = m.descent;
  }

  if (text.length === 0) {
    const m = getMetrics(ctx, 'M', size);
    maxAscent = m.ascent;
    maxDescent = m.descent;
  }
  ctx.restore();

  return {
    text,
    width: cursorX,
    ascent: maxAscent,
    descent: maxDescent,
    height: maxAscent + maxDescent,
    glyphs,
  };
}

/**
 * Draw a single glyph or short string with optional transform, pill, and glow.
 */
export function glyph(ctx, ch, x, y, opts = {}) {
  const text = String(ch ?? '');
  const size = opts.size ?? 64;
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0) return { width: 0, ascent: 0, descent: 0, height: 0 };

  ctx.save();
  ctx.font = buildFont(opts);
  ctx.textAlign = opts.align ?? 'left';
  ctx.textBaseline = opts.baseline ?? 'alphabetic';
  ctx.globalAlpha *= clamp(alpha, 0, 1);

  const m = getMetrics(ctx, text || ' ', size);
  const sx = opts.scaleX ?? opts.scale ?? 1;
  const sy = opts.scaleY ?? opts.scale ?? 1;
  const rot = opts.rotation ?? 0;

  ctx.translate(x + (opts.offsetX ?? 0), y + (opts.offsetY ?? 0));
  if (rot) ctx.rotate(rot);
  if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

  if (opts.pill) {
    const padX = opts.pillPadX ?? 12;
    const padY = opts.pillPadY ?? 6;
    const ox = ctx.textAlign === 'center' ? -m.width / 2 : ctx.textAlign === 'right' ? -m.width : 0;
    const oy = ctx.textBaseline === 'middle' ? -m.height / 2 : -m.ascent;
    ctx.fillStyle = typeof opts.pill === 'string' ? opts.pill : 'rgba(122, 162, 247, 0.14)';
    drawRoundedPill(ctx, ox - padX, oy - padY, m.width + padX * 2, m.height + padY * 2, opts.pillRadius ?? 10);
    ctx.fill();
    if (opts.pillBorder) {
      ctx.strokeStyle = opts.pillBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : (opts.color ?? '#7aa2f7');
    ctx.shadowBlur = opts.glowBlur ?? 18;
  } else if (opts.shadowColor) {
    ctx.shadowColor = opts.shadowColor;
    ctx.shadowBlur = opts.shadowBlur ?? 8;
  }

  if (opts.stroke && (opts.lineWidth ?? 0) > 0) {
    ctx.strokeStyle = opts.stroke;
    ctx.lineWidth = opts.lineWidth;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
  }

  ctx.fillStyle = opts.color ?? '#f2f2f2';
  ctx.fillText(text, 0, 0);
  ctx.restore();
  return m;
}

function drawRoundedPill(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/**
 * Character-by-character typing with blinking cursor (e.g. "0! =_").
 */
export function drawTyped(ctx, text, x, y, opts = {}) {
  const str = String(text ?? '');
  const progress = clamp(opts.progress ?? 1, 0, 1);
  const count = opts.chars !== undefined
    ? clamp(Math.floor(opts.chars), 0, str.length)
    : clamp(Math.floor(progress * str.length + 1e-6), 0, str.length);

  const visibleText = str.slice(0, count);
  const showCursor = opts.showCursor ?? true;
  const cursor = opts.cursor ?? '_';
  const blinkHz = opts.cursorBlinkHz ?? 2.0;
  const time = opts.time ?? 0;
  const cursorOn = showCursor && (blinkHz <= 0 || Math.floor(time * blinkHz * 2) % 2 === 0);

  const size = opts.size ?? 64;
  const align = opts.align ?? 'left';
  const color = opts.color ?? '#f2f2f2';

  ctx.save();
  ctx.font = buildFont(opts);
  const fullMetrics = getMetrics(ctx, str || ' ', size);
  const visMetrics = getMetrics(ctx, visibleText, size);
  const drawX = align === 'center'
    ? x - (opts.centerFull ? fullMetrics.width : visMetrics.width) / 2
    : align === 'right'
      ? x - visMetrics.width
      : x;

  ctx.textAlign = 'left';
  ctx.textBaseline = opts.baseline ?? 'alphabetic';
  ctx.globalAlpha *= clamp(opts.alpha ?? 1, 0, 1);

  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : color;
    ctx.shadowBlur = opts.glowBlur ?? 16;
  }

  ctx.fillStyle = color;
  ctx.fillText(visibleText, drawX, y);

  const cursorX = drawX + visMetrics.width + (opts.cursorGap ?? 2);
  if (cursorOn) {
    ctx.fillStyle = opts.cursorColor ?? '#7aa2f7';
    ctx.fillText(cursor, cursorX, y);
  }
  ctx.restore();

  return {
    visibleText,
    count,
    width: visMetrics.width,
    cursorX,
  };
}

/**
 * Vertical slot/reel spin with clip mask and motion fade (e.g. "3!" -> "0!", "3" -> "?").
 */
export function drawReelSlot(ctx, fromChar, toChar, progress, x, y, dir = 1, opts = {}) {
  const p = clamp(progress, 0, 1);
  const size = opts.size ?? 72;
  const align = opts.align ?? 'left';
  const baseline = opts.baseline ?? 'alphabetic';
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0) return;

  ctx.save();
  ctx.font = buildFont(opts);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.globalAlpha *= clamp(alpha, 0, 1);

  const mFrom = getMetrics(ctx, String(fromChar), size);
  const mTo = getMetrics(ctx, String(toChar), size);
  const maxW = Math.max(mFrom.width, mTo.width, size * 0.55);
  const boxH = opts.clipHeight ?? size * 1.32;
  const boxW = opts.clipWidth ?? maxW + size * 0.35;
  const travel = opts.travel ?? boxH * 0.92;

  const cx = align === 'center' ? x : align === 'right' ? x - maxW / 2 : x + maxW / 2;
  const cy = baseline === 'middle'
    ? y
    : baseline === 'top'
      ? y + size * 0.5
      : y - Math.max(mFrom.ascent, mTo.ascent) * 0.45;

  ctx.beginPath();
  ctx.rect(cx - boxW / 2, cy - boxH / 2, boxW, boxH);
  ctx.clip();

  const d = dir >= 0 ? 1 : -1;
  const yFrom = cy - d * p * travel;
  const yTo = cy + d * (1 - p) * travel;
  const aFrom = Math.pow(1 - p, 1.5);
  const aTo = smoothstep(0.05, 0.85, p);
  const blurGhost = (opts.ghost ?? true) ? Math.sin(Math.PI * p) : 0;

  if (aFrom > 0.01) {
    ctx.save();
    ctx.globalAlpha *= aFrom;
    ctx.fillStyle = opts.fromColor ?? opts.color ?? '#f2f2f2';
    if (blurGhost > 0.05) {
      ctx.save();
      ctx.globalAlpha *= 0.25 * blurGhost;
      ctx.fillText(String(fromChar), cx, yFrom + d * 8 * blurGhost);
      ctx.restore();
    }
    ctx.fillText(String(fromChar), cx, yFrom);
    ctx.restore();
  }

  if (aTo > 0.01) {
    ctx.save();
    ctx.globalAlpha *= aTo;
    ctx.fillStyle = opts.toColor ?? opts.color ?? '#f2f2f2';
    if (blurGhost > 0.05) {
      ctx.save();
      ctx.globalAlpha *= 0.25 * blurGhost;
      ctx.fillText(String(toChar), cx, yTo - d * 8 * blurGhost);
      ctx.restore();
    }
    ctx.fillText(String(toChar), cx, yTo);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draw a crisp math fraction centered at (x, y) (vertical middle of bar).
 */
export function drawFraction(ctx, num, den, x, y, opts = {}) {
  const size = opts.size ?? 56;
  const numSize = opts.numSize ?? Math.round(size * 0.78);
  const denSize = opts.denSize ?? Math.round(size * 0.78);
  const gap = opts.gap ?? Math.max(6, size * 0.14);
  const padX = opts.paddingX ?? Math.max(8, size * 0.18);
  const progress = clamp(opts.progress ?? 1, 0, 1);
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0 || progress <= 0) return { width: 0, height: 0 };

  const numStr = String(num);
  const denStr = String(den);

  const numOpts = { ...opts, size: numSize, math: opts.math ?? true };
  const denOpts = { ...opts, size: denSize, math: opts.math ?? true };
  const mNum = measureGlyphs(ctx, numStr, numOpts);
  const mDen = measureGlyphs(ctx, denStr, denOpts);

  const barW = opts.barWidth ?? (Math.max(mNum.width, mDen.width) + padX * 2);
  const cx = opts.align === 'left' ? x + barW / 2 : opts.align === 'right' ? x - barW / 2 : x;

  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);

  // Vinculum bar
  const barProgress = clamp(progress * 1.4, 0, 1);
  ctx.strokeStyle = opts.barColor ?? opts.color ?? '#f2f2f2';
  ctx.lineWidth = opts.barThickness ?? Math.max(2, size * 0.045);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - barW / 2, y);
  ctx.lineTo(cx - barW / 2 + barW * barProgress, y);
  ctx.stroke();

  const textAlpha = smoothstep(0.15, 0.85, progress);
  if (textAlpha > 0) {
    glyph(ctx, numStr, cx, y - gap - mNum.descent, {
      ...numOpts,
      color: opts.numColor ?? opts.color ?? '#f2f2f2',
      align: 'center',
      baseline: 'alphabetic',
      alpha: textAlpha,
    });
    glyph(ctx, denStr, cx, y + gap + mDen.ascent, {
      ...denOpts,
      color: opts.denColor ?? opts.color ?? '#f2f2f2',
      align: 'center',
      baseline: 'alphabetic',
      alpha: textAlpha,
    });
  }

  ctx.restore();
  return {
    width: barW,
    height: mNum.height + mDen.height + gap * 2,
    barY: y,
  };
}

/**
 * Lay out and draw a crisp equation from string or structured tokens.
 * Token formats:
 *   - string: "0! = 1" or individual token "×"
 *   - { text, color, size, alpha, scale, sup, sub, pill, glow, strike, strikeProgress }
 *   - { type: 'frac', num, den, ... }
 *   - { type: 'sup', base, sup, ... }
 *   - { type: 'sub', base, sub, ... }
 *   - { type: 'sqrt', expr, ... }
 *   - { type: 'space', width }
 */
export function drawEquation(ctx, tokens, x, y, opts = {}) {
  const list = Array.isArray(tokens) ? tokens : [tokens];
  const baseSize = opts.size ?? 64;
  const gap = opts.gap ?? Math.round(baseSize * 0.16);
  const align = opts.align ?? 'center';
  const alpha = opts.alpha ?? 1;
  if (alpha <= 0) return { width: 0, height: 0, tokenBounds: [] };

  // Measure pass
  const items = list.map((raw) => {
    const tok = typeof raw === 'string' ? { text: raw } : { ...raw };
    const tSize = tok.size ?? baseSize;
    const tOpts = { ...opts, ...tok, size: tSize, math: tok.math ?? opts.math ?? true };

    if (tok.type === 'space') {
      return { tok, tOpts, width: tok.width ?? tSize * 0.4, height: tSize };
    }
    if (tok.type === 'frac') {
      const nM = measureGlyphs(ctx, String(tok.num), { ...tOpts, size: Math.round(tSize * 0.75) });
      const dM = measureGlyphs(ctx, String(tok.den), { ...tOpts, size: Math.round(tSize * 0.75) });
      const pad = Math.max(8, tSize * 0.18);
      const w = Math.max(nM.width, dM.width) + pad * 2;
      return { tok, tOpts, width: w, height: nM.height + dM.height + 16 };
    }
    if (tok.type === 'sup' || tok.type === 'sub' || tok.sup !== undefined || tok.sub !== undefined) {
      const baseText = String(tok.base ?? tok.text ?? '');
      const bM = measureGlyphs(ctx, baseText, tOpts);
      const sSize = Math.round(tSize * 0.56);
      const sText = String(tok.sup ?? tok.sub ?? '');
      const sM = measureGlyphs(ctx, sText, { ...tOpts, size: sSize });
      return {
        tok,
        tOpts,
        baseText,
        sText,
        bM,
        sM,
        sSize,
        isSub: tok.type === 'sub' || tok.sub !== undefined,
        width: bM.width + sM.width + 2,
        height: Math.max(bM.height, tSize * 1.15),
      };
    }
    if (tok.type === 'sqrt') {
      const eM = measureGlyphs(ctx, String(tok.expr ?? ''), tOpts);
      const radW = tSize * 0.52;
      return { tok, tOpts, eM, radW, width: radW + eM.width + 8, height: eM.height + 10 };
    }
    const m = measureGlyphs(ctx, String(tok.text ?? ''), tOpts);
    return { tok, tOpts, m, width: m.width, height: m.height };
  });

  const totalW = items.reduce((acc, it, idx) => acc + it.width + (idx < items.length - 1 ? gap : 0), 0);
  const maxH = items.reduce((acc, it) => Math.max(acc, it.height), baseSize);
  let cursorX = align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x;

  ctx.save();
  ctx.globalAlpha *= clamp(alpha, 0, 1);

  if (opts.pill) {
    const padX = opts.pillPadX ?? 20;
    const padY = opts.pillPadY ?? 12;
    ctx.fillStyle = typeof opts.pill === 'string' ? opts.pill : 'rgba(122, 162, 247, 0.12)';
    drawRoundedPill(ctx, cursorX - padX, y - maxH / 2 - padY, totalW + padX * 2, maxH + padY * 2, opts.pillRadius ?? 14);
    ctx.fill();
    if (opts.pillBorder) {
      ctx.strokeStyle = opts.pillBorder;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  const tokenBounds = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    const { tok, tOpts } = it;
    const tAlpha = tok.alpha ?? 1;
    const tColor = tok.color ?? opts.color ?? '#f2f2f2';
    const bx = cursorX;

    if (tok.type === 'frac') {
      drawFraction(ctx, tok.num, tok.den, bx + it.width / 2, y, {
        ...tOpts,
        color: tColor,
        alpha: tAlpha,
        align: 'center',
      });
    } else if (it.sText !== undefined) {
      glyph(ctx, it.baseText, bx, y, {
        ...tOpts,
        color: tColor,
        alpha: tAlpha,
        align: 'left',
        baseline: 'middle',
      });
      const sy = it.isSub ? y + (tOpts.size ?? baseSize) * 0.24 : y - (tOpts.size ?? baseSize) * 0.30;
      glyph(ctx, it.sText, bx + it.bM.width + 2, sy, {
        ...tOpts,
        size: it.sSize,
        color: tok.supColor ?? tok.subColor ?? tColor,
        alpha: tAlpha,
        align: 'left',
        baseline: 'middle',
      });
    } else if (tok.type === 'sqrt') {
      const topY = y - it.eM.height * 0.56;
      const botY = y + it.eM.height * 0.42;
      const sx = bx;
      ctx.save();
      ctx.globalAlpha *= clamp(tAlpha, 0, 1);
      ctx.strokeStyle = tColor;
      ctx.lineWidth = Math.max(2, (tOpts.size ?? baseSize) * 0.045);
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx + 2, y + it.eM.height * 0.05);
      ctx.lineTo(sx + it.radW * 0.36, botY);
      ctx.lineTo(sx + it.radW * 0.78, topY);
      ctx.lineTo(sx + it.width, topY);
      ctx.stroke();
      ctx.restore();
      glyph(ctx, String(tok.expr ?? ''), bx + it.radW + 2, y, {
        ...tOpts,
        color: tColor,
        alpha: tAlpha,
        align: 'left',
        baseline: 'middle',
      });
    } else if (tok.type !== 'space') {
      glyph(ctx, tok.text ?? '', bx, y, {
        ...tOpts,
        color: tColor,
        alpha: tAlpha,
        align: 'left',
        baseline: 'middle',
      });
    }

    if (tok.strike) {
      strikeThrough(ctx, bx - 4, y, it.width + 8, tok.strikeProgress ?? 1, {
        color: tok.strikeColor ?? '#e06c75',
        lineWidth: tok.strikeWidth ?? 3.5,
      });
    }

    tokenBounds.push({ x: bx, y: y - it.height / 2, width: it.width, height: it.height });
    cursorX += it.width + (i < items.length - 1 ? gap : 0);
  }

  ctx.restore();
  return {
    width: totalW,
    height: maxH,
    bounds: {
      x: align === 'center' ? x - totalW / 2 : align === 'right' ? x - totalW : x,
      y: y - maxH / 2,
      width: totalW,
      height: maxH,
    },
    tokenBounds,
  };
}

/**
 * Progressive epistemic strike-through line.
 */
export function strikeThrough(ctx, x, y, w, progress = 1, opts = {}) {
  const p = clamp(progress, 0, 1);
  if (p <= 0) return;
  const tilt = opts.tilt ?? 0;
  const x2 = x + w * p;
  const y2 = y + tilt * p;

  ctx.save();
  ctx.globalAlpha *= clamp(opts.alpha ?? 1, 0, 1);
  ctx.strokeStyle = opts.color ?? '#e06c75';
  ctx.lineWidth = opts.lineWidth ?? 3.5;
  ctx.lineCap = opts.cap ?? 'round';
  if (opts.glow) {
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = opts.glowBlur ?? 12;
  }
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Deterministic damped shake wrapper around a draw callback fn(ctx).
 * `dt` is elapsed seconds since shake start.
 */
export function shake(ctx, dt, fn, opts = {}) {
  const dur = opts.dur ?? opts.duration ?? 0.25;
  const amp = opts.amp ?? opts.intensity ?? 10;
  const freq = opts.freq ?? 44;
  const rotAmp = opts.rot ?? 0;

  if (dt < 0 || dt >= dur || dur <= 0) {
    return fn(ctx);
  }

  const u = clamp(dt / dur, 0, 1);
  const decay = (1 - u) * (1 - u);
  const phase = dt * freq * Math.PI * 2;
  const ox = (Math.sin(phase * 1.0) * 0.65 + Math.cos(phase * 1.73 + 1.1) * 0.35) * amp * decay;
  const oy = (Math.cos(phase * 1.31 + 0.7) * 0.65 + Math.sin(phase * 2.11 + 2.3) * 0.35) * amp * decay;
  const rot = rotAmp ? Math.sin(phase * 1.17) * rotAmp * decay : 0;

  ctx.save();
  ctx.translate(ox, oy);
  if (rot) ctx.rotate(rot);
  const res = fn(ctx);
  ctx.restore();
  return res;
}

/**
 * Screen or radial impact flash overlay for 0 <= dt <= dur.
 */
export function flash(ctx, dt, dur = 0.18, opts = {}) {
  if (dt < 0 || dt >= dur || dur <= 0) return;
  const u = clamp(dt / dur, 0, 1);
  const attack = u < 0.08 ? u / 0.08 : 1;
  const decay = Math.pow(1 - u, 2.2);
  const alpha = (opts.maxAlpha ?? 0.24) * attack * decay;
  if (alpha <= 0.002) return;

  const w = opts.width ?? ctx.canvas?.width ?? 1920;
  const h = opts.height ?? ctx.canvas?.height ?? 1080;

  ctx.save();
  ctx.globalAlpha *= alpha;
  if (opts.composite) ctx.globalCompositeOperation = opts.composite;

  if (opts.radial || opts.radius) {
    const cx = opts.x ?? w / 2;
    const cy = opts.y ?? h / 2;
    const r = opts.radius ?? Math.max(w, h) * 0.55;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, opts.color ?? '#ffffff');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = opts.color ?? '#ffffff';
  }
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

const SCRAMBLE_SETS = {
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  numbers: '0123456789',
  symbols: '!%#_|*+=',
  braille: '⠀⠁⠂⠃⠄⠅⠆⠇⠈⠉⠊⠋⠌⠍⠎⠏⠐⠑⠒⠓⠔⠕⠖⠗⠘⠙⠚⠛⠜⠝⠞⠟',
  blocks: '▀▁▂▃▄▅▆▇█▉▊▋▌▍▎▏▐░▒▓',
  shades: '░▒▓',
};

function resolveScrambleChars(chars) {
  if (!chars) return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!%#_';
  if (SCRAMBLE_SETS[chars]) return SCRAMBLE_SETS[chars];
  let out = '';
  for (let i = 0; i < chars.length; i++) {
    if (i + 2 < chars.length && chars[i + 1] === '-' && chars.charCodeAt(i) < chars.charCodeAt(i + 2)) {
      for (let c = chars.charCodeAt(i); c <= chars.charCodeAt(i + 2); c++) out += String.fromCharCode(c);
      i += 2;
    } else {
      out += chars[i];
    }
  }
  return out || '0123456789';
}

/**
 * Deterministically compute a scrambled string at normalized `progress` in `[0, 1]`.
 * Ported from Anime.js v5 `text/scramble.js` for stateless Canvas / Node rendering.
 */
export function scrambleTextAt(targetText, progress = 1, opts = {}) {
  const str = String(targetText ?? '');
  const len = str.length;
  if (len === 0) return '';

  const easeFn = parseEase(opts.ease ?? 'linear');
  const p = clamp(easeFn(clamp(progress, 0, 1)), 0, 1);
  if (p >= 1) return str;

  const chars = resolveScrambleChars(opts.chars);
  const seed = opts.seed ?? 314159;
  const from = opts.from ?? 'left';
  const settleRate = Math.max(1, opts.settleRate ?? 24);
  const stepBucket = Math.floor(p * settleRate);

  const order = Array.from({ length: len }, (_, i) => i);
  if (from === 'random') {
    const oRng = mulberry32(seed + 101);
    for (let i = len - 1; i > 0; i--) {
      const j = Math.floor(oRng() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } else {
    const ref = from === 'right' ? len - 1 : from === 'center' ? (len - 1) / 2 : typeof from === 'number' ? from : 0;
    order.sort((a, b) => Math.abs(a - ref) - Math.abs(b - ref));
  }

  const settleThresh = new Float32Array(len);
  const pRng = mulberry32(seed + 307);
  const pert = opts.perturbation ?? 0.08;
  for (let rank = 0; rank < len; rank++) {
    const idx = order[rank];
    const base = (rank + 1) / (len + 0.5);
    settleThresh[idx] = clamp(base + (pRng() - 0.5) * pert, 0.02, 0.99);
  }

  let out = '';
  for (let i = 0; i < len; i++) {
    const ch = str[i];
    if (ch === ' ' && opts.preserveSpaces !== false) {
      out += ' ';
      continue;
    }
    if (p >= settleThresh[i]) {
      out += ch;
    } else if (p <= 0.001 && opts.revealFromBlank) {
      out += '';
    } else {
      const cRng = mulberry32(seed + i * 7919 + stepBucket * 104729);
      out += chars[Math.floor(cRng() * chars.length)];
    }
  }
  if (opts.cursor && p > 0 && p < 0.98) {
    out += typeof opts.cursor === 'string' ? opts.cursor : '_';
  }
  return out;
}

/**
 * Draw scrambled text deterministically onto Canvas 2D at normalized `progress`.
 */
export function drawScramble(ctx, text, x, y, opts = {}) {
  const scrambled = scrambleTextAt(text, opts.progress ?? 1, opts);
  return glyph(ctx, scrambled, x, y, opts);
}

/**
 * Mechanical-odometer rolling number counter (median-style counting/probability
 * scenes). Each digit wheel rotates continuously: wheel `i` (units = 0) turns at
 * `value / 10^i`, so higher wheels roll slowly and lower wheels spin fast, exactly
 * like a physical counter. Fully deterministic given `value`.
 *
 * Options: `decimals`, `minDigits`, `prefix`, `suffix`, `comma` grouping, `size`,
 * `weight`, `family` (mono by default), `color`, `align`, `baseline`, `alpha`,
 * plus all `glyph()` styling extras. Returns total rendered width.
 */
export function drawOdometer(ctx, value, x, y, opts = {}) {
  if (!ctx) return 0;
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0) return 0;
  const v = Number.isFinite(Number(value)) ? Number(value) : 0;
  const decimals = Math.max(0, Math.floor(opts.decimals ?? 0));
  const minDigits = Math.max(1, Math.floor(opts.minDigits ?? 1));
  const size = opts.size ?? 64;

  const scale = Math.pow(10, decimals);
  const scaled = Math.abs(v) * scale;
  const intPart = Math.floor(scaled / scale);
  const intDigits = Math.max(minDigits, intPart === 0 ? 1 : Math.floor(Math.log10(intPart)) + 1);
  const wheels = intDigits + decimals;

  ctx.save();
  ctx.font = buildFont({ ...opts, family: opts.family ?? FONT_MONO });
  ctx.textAlign = 'left';
  ctx.textBaseline = opts.baseline ?? 'middle';
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = opts.color ?? '#f2f2f2';
  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : opts.color ?? '#7aa2f7';
    ctx.shadowBlur = opts.glowBlur ?? 18;
  }

  const digitW = getMetrics(ctx, '0', size).width * 1.06;
  const dotW = getMetrics(ctx, '.', size).width;
  const commaW = getMetrics(ctx, ',', size).width;
  const cellH = size * 1.02;

  const prefix = opts.prefix ?? '';
  const suffix = opts.suffix ?? '';
  const sign = v < 0 ? '-' : '';
  const prefixW = measureGlyphs(ctx, sign + prefix, opts).width;
  const commaCount = opts.comma ? Math.floor((intDigits - 1) / 3) : 0;
  const totalW =
    prefixW +
    wheels * digitW +
    commaCount * commaW +
    (decimals > 0 ? dotW : 0) +
    measureGlyphs(ctx, suffix, opts).width;

  let cursor = x;
  if ((opts.align ?? 'center') === 'center') cursor -= totalW / 2;
  else if (opts.align === 'right') cursor -= totalW;

  if (sign + prefix) {
    ctx.fillText(sign + prefix, cursor, y);
    cursor += prefixW;
  }

  const wheelDigits = decimals + intDigits;
  for (let pos = wheelDigits - 1; pos >= 0; pos--) {
    const power = pos - decimals; // 0 = units wheel
    const r = (Math.abs(v) / Math.pow(10, power)) % 10;
    const digit = Math.floor(r) % 10;
    let frac = r - Math.floor(r);
    // Optional Geneva-drive carry mode: keep higher wheels cleanly centered at rest
    // and only roll them during the final 1-tick rollover of the least-significant wheel
    // (when every lower wheel sits at 9).
    if (opts.carry && pos > 0) {
      const carryWindow = Math.pow(10, -pos);
      const start = 1 - carryWindow;
      frac = frac > start ? (frac - start) / carryWindow : 0;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(cursor, y - cellH / 2, digitW, cellH);
    ctx.clip();
    // Increasing value scrolls wheels upward: current digit exits top, next enters bottom.
    ctx.fillText(String(digit), cursor + digitW / 2 - getMetrics(ctx, String(digit), size).width / 2, y - frac * cellH);
    ctx.fillText(
      String((digit + 1) % 10),
      cursor + digitW / 2 - getMetrics(ctx, String((digit + 1) % 10), size).width / 2,
      y + (1 - frac) * cellH
    );
    ctx.restore();
    cursor += digitW;

    if (opts.comma && power > 0 && power % 3 === 0) {
      ctx.fillText(',', cursor, y);
      cursor += commaW;
    }
    if (power === 0 && decimals > 0) {
      ctx.fillText('.', cursor, y);
      cursor += dotW;
    }
  }

  if (suffix) ctx.fillText(suffix, cursor, y);
  ctx.restore();
  return totalW;
}

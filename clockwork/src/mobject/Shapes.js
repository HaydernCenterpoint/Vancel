/**
 * Progressive stroke-drawn 2D primitives & Median signature math constructs.
 */

import { FONT_SANS, glyph } from '../effects/text.js';

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

function applyStrokeStyle(ctx, opts = {}) {
  ctx.strokeStyle = opts.stroke ?? opts.color ?? '#f2f2f2';
  ctx.lineWidth = opts.lineWidth ?? 2.5;
  ctx.lineCap = opts.lineCap ?? 'round';
  ctx.lineJoin = opts.lineJoin ?? 'round';
  if (opts.dash) ctx.setLineDash(opts.dash);
  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : ctx.strokeStyle;
    ctx.shadowBlur = opts.glowBlur ?? 14;
  }
}

function strokePolylinePartial(ctx, pts, totalLen, progress) {
  if (pts.length < 2 || progress <= 0) return;
  const targetLen = totalLen * clamp(progress, 0, 1);
  let acc = 0;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const segLen = Math.hypot(b.x - a.x, b.y - a.y);
    if (acc + segLen <= targetLen) {
      ctx.lineTo(b.x, b.y);
      acc += segLen;
    } else {
      const u = segLen > 1e-6 ? (targetLen - acc) / segLen : 0;
      ctx.lineTo(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u);
      break;
    }
  }
  ctx.stroke();
}

export function drawLine(ctx, x1, y1, x2, y2, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha *= alpha;
  applyStrokeStyle(ctx, opts);
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 + (x2 - x1) * p, y1 + (y2 - y1) * p);
  ctx.stroke();
  ctx.restore();
}

export function drawArrow(ctx, x1, y1, x2, y2, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return;

  const headLen = Math.min(opts.headSize ?? 14, len * 0.45);
  const headAngle = opts.headAngle ?? 0.44;
  const ang = Math.atan2(dy, dx);

  const shaftP = clamp(p / 0.85, 0, 1);
  const tipX = x1 + dx * shaftP;
  const tipY = y1 + dy * shaftP;

  ctx.save();
  ctx.globalAlpha *= alpha;
  applyStrokeStyle(ctx, opts);

  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(tipX, tipY);
  ctx.stroke();

  const headP = smoothstep(0.65, 1.0, p);
  if (headP > 0) {
    const wing = headLen * headP;
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(tipX - Math.cos(ang - headAngle) * wing, tipY - Math.sin(ang - headAngle) * wing);
    ctx.lineTo(tipX, tipY);
    ctx.lineTo(tipX - Math.cos(ang + headAngle) * wing, tipY - Math.sin(ang + headAngle) * wing);
    if (opts.filledHead) {
      ctx.closePath();
      ctx.fillStyle = opts.stroke ?? opts.color ?? '#f2f2f2';
      ctx.fill();
    } else {
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawRect(ctx, x, y, w, h, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  const r = clamp(opts.radius ?? 0, 0, Math.min(Math.abs(w), Math.abs(h)) / 2);
  ctx.save();
  ctx.globalAlpha *= alpha;

  const traceRect = () => {
    ctx.beginPath();
    if (r <= 0.5) {
      ctx.rect(x, y, w, h);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }
  };

  if (opts.fill) {
    const fillAlpha = opts.fillProgress !== undefined ? opts.fillProgress : smoothstep(0.25, 1.0, p);
    if (fillAlpha > 0) {
      ctx.save();
      ctx.globalAlpha *= fillAlpha;
      traceRect();
      ctx.fillStyle = opts.fill;
      ctx.fill();
      ctx.restore();
    }
  }

  if (opts.stroke !== null && opts.stroke !== false) {
    applyStrokeStyle(ctx, opts);
    if (p >= 0.999 || r > 0.5) {
      traceRect();
      if (p < 0.999) {
        const perim = 2 * (Math.abs(w) + Math.abs(h));
        ctx.setLineDash([perim * p, perim]);
      }
      ctx.stroke();
    } else {
      const pts = [
        { x, y },
        { x: x + w, y },
        { x: x + w, y: y + h },
        { x, y: y + h },
        { x, y },
      ];
      strokePolylinePartial(ctx, pts, 2 * (Math.abs(w) + Math.abs(h)), p);
    }
  }

  ctx.restore();
}

export function drawCircle(ctx, cx, cy, r, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0 || r <= 0) return;

  const start = opts.startAngle ?? -Math.PI / 2;
  const sweep = (opts.anticlockwise ? -1 : 1) * TAU * p;

  ctx.save();
  ctx.globalAlpha *= alpha;
  if (opts.fill) {
    ctx.save();
    ctx.globalAlpha *= smoothstep(0.2, 1.0, p);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.fillStyle = opts.fill;
    ctx.fill();
    ctx.restore();
  }
  if (opts.stroke !== null && opts.stroke !== false) {
    applyStrokeStyle(ctx, opts);
    ctx.beginPath();
    ctx.arc(cx, cy, r, start, start + sweep, Boolean(opts.anticlockwise));
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArc(ctx, cx, cy, r, startAngle, endAngle, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0 || r <= 0) return;

  const curEnd = startAngle + (endAngle - startAngle) * p;
  ctx.save();
  ctx.globalAlpha *= alpha;
  applyStrokeStyle(ctx, opts);
  ctx.beginPath();
  ctx.arc(cx, cy, r, startAngle, curEnd, Boolean(opts.anticlockwise));
  ctx.stroke();
  ctx.restore();
}

export function drawPolygon(ctx, points, opts = {}) {
  if (!points || points.length < 2) return;
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  const closed = opts.closed ?? true;
  const pts = closed ? [...points, points[0]] : points;
  let totalLen = 0;
  for (let i = 1; i < pts.length; i++) {
    totalLen += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
  }

  ctx.save();
  ctx.globalAlpha *= alpha;
  if (opts.fill && closed) {
    ctx.save();
    ctx.globalAlpha *= smoothstep(0.25, 1.0, p);
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
    ctx.closePath();
    ctx.fillStyle = opts.fill;
    ctx.fill();
    ctx.restore();
  }
  if (opts.stroke !== null && opts.stroke !== false) {
    applyStrokeStyle(ctx, opts);
    strokePolylinePartial(ctx, pts, totalLen, p);
  }
  ctx.restore();
}

/**
 * Median dimension bracket / architectural span callout with centered label.
 */
export function drawDimensionBracket(ctx, x1, y1, x2, y2, label, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-4) return;

  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const offset = opts.offset ?? 22;
  const tick = opts.tickSize ?? 7;
  const ax = x1 + nx * offset;
  const ay = y1 + ny * offset;
  const bx = x2 + nx * offset;
  const by = y2 + ny * offset;

  const midX = (ax + bx) / 2;
  const midY = (ay + by) / 2;
  const color = opts.color ?? opts.stroke ?? '#949494';

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = opts.lineWidth ?? 1.8;
  ctx.lineCap = 'round';

  const gapHalf = label ? (opts.labelGap ?? 22) : 0;
  const halfLen = Math.max(0, len / 2 - gapHalf);
  const armP = clamp(p * 1.25, 0, 1);

  if (halfLen > 2) {
    ctx.beginPath();
    ctx.moveTo(midX - ux * gapHalf, midY - uy * gapHalf);
    ctx.lineTo(midX - ux * (gapHalf + halfLen * armP), midY - uy * (gapHalf + halfLen * armP));
    ctx.moveTo(midX + ux * gapHalf, midY + uy * gapHalf);
    ctx.lineTo(midX + ux * (gapHalf + halfLen * armP), midY + uy * (gapHalf + halfLen * armP));
    ctx.stroke();
  }

  const capP = smoothstep(0.45, 1.0, p);
  if (capP > 0) {
    const t = tick * capP;
    ctx.beginPath();
    ctx.moveTo(ax - nx * t, ay - ny * t);
    ctx.lineTo(ax + nx * t, ay + ny * t);
    ctx.moveTo(bx - nx * t, by - ny * t);
    ctx.lineTo(bx + nx * t, by + ny * t);
    ctx.stroke();
  }

  if (label) {
    const lAlpha = smoothstep(0.2, 0.85, p);
    glyph(ctx, String(label), midX + nx * (opts.labelOffset ?? 0), midY + ny * (opts.labelOffset ?? 0), {
      size: opts.labelSize ?? 22,
      weight: opts.labelWeight ?? 600,
      color: opts.labelColor ?? '#ebebeb',
      align: 'center',
      baseline: 'middle',
      alpha: lAlpha,
      math: true,
    });
  }
  ctx.restore();
}

/**
 * Median differential strip (e.g. x * dx or dx^2) with translucent fill, crisp border, and optional label.
 */
export function drawStrip(ctx, x, y, w, h, opts = {}) {
  const p = clamp(opts.progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (p <= 0 || alpha <= 0) return;

  const growAxis = opts.growAxis ?? 'both';
  const curW = growAxis === 'x' ? w * p : w;
  const curH = growAxis === 'y' ? h * p : h;

  ctx.save();
  ctx.globalAlpha *= alpha;
  drawRect(ctx, x, y, curW, curH, {
    fill: opts.fill ?? 'rgba(122, 162, 247, 0.16)',
    stroke: opts.stroke ?? '#7aa2f7',
    lineWidth: opts.lineWidth ?? 2,
    radius: opts.radius ?? 2,
    progress: growAxis === 'both' ? p : 1,
    fillProgress: smoothstep(0.1, 0.9, p),
  });

  if (opts.hatch && curW > 8 && curH > 8) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, curW, curH);
    ctx.clip();
    ctx.strokeStyle = opts.hatchColor ?? 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    const step = opts.hatchStep ?? 12;
    ctx.beginPath();
    for (let d = -curH; d < curW + curH; d += step) {
      ctx.moveTo(x + d, y);
      ctx.lineTo(x + d - curH, y + curH);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (opts.label) {
    glyph(ctx, String(opts.label), x + curW / 2, y + curH / 2, {
      size: opts.labelSize ?? 22,
      weight: 600,
      color: opts.labelColor ?? '#f2f2f2',
      align: 'center',
      baseline: 'middle',
      alpha: smoothstep(0.35, 0.95, p),
      math: true,
    });
  }
  ctx.restore();
}

/**
 * Soft elliptical spotlight radial glow.
 */
export function drawSpotlight(ctx, x, y, rx, ry = rx, color = '#ffffff', alpha = 0.08) {
  if (rx <= 0 || ry <= 0 || alpha <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.globalAlpha *= clamp(alpha, 0, 1);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/**
 * Median Chapter Card: tracked uppercase kicker + sentence-case title + optional faint watermark.
 */
export function drawChapterCard(ctx, kicker, title, progress = 1, opts = {}) {
  const p = clamp(progress, 0, 1);
  const alpha = clamp(opts.alpha ?? smoothstep(0, 0.35, p), 0, 1);
  if (alpha <= 0.005) return;

  const cx = opts.x ?? 960;
  const cy = opts.y ?? 540;
  const rise = (1 - smoothstep(0, 0.6, p)) * (opts.rise ?? 14);

  ctx.save();
  ctx.globalAlpha *= alpha;

  if (opts.watermark) {
    glyph(ctx, String(opts.watermark), cx, cy, {
      size: opts.watermarkSize ?? 190,
      weight: 700,
      color: 'rgba(235, 235, 235, 0.045)',
      align: 'center',
      baseline: 'middle',
    });
  }

  if (kicker) {
    const kickerText = String(kicker).toUpperCase().split('').join('\u200A');
    glyph(ctx, kickerText, cx, cy - 36 + rise * 0.7, {
      size: opts.kickerSize ?? 16,
      weight: 600,
      family: FONT_SANS,
      color: opts.kickerColor ?? '#787878',
      align: 'center',
      baseline: 'middle',
    });
  }

  if (title) {
    glyph(ctx, String(title), cx, cy + 12 + rise, {
      size: opts.titleSize ?? 48,
      weight: 700,
      family: FONT_SANS,
      color: opts.titleColor ?? '#ebebeb',
      align: 'center',
      baseline: 'middle',
    });
  }

  if (opts.divider ?? true) {
    const ruleW = (opts.dividerWidth ?? 96) * smoothstep(0.15, 0.85, p);
    drawLine(ctx, cx - ruleW / 2, cy + 56 + rise, cx + ruleW / 2, cy + 56 + rise, {
      stroke: opts.dividerColor ?? '#525252',
      lineWidth: 1.5,
    });
  }

  ctx.restore();
}

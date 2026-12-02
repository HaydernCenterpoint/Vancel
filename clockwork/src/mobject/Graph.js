/**
 * Clockwork 2D Math Graphing Primitives: Axes2D, UnitCircleTrig, BarCompare
 */

import { FONT_SANS, FONT_MONO, glyph } from '../effects/text.js';
import { drawLine, drawArrow, drawCircle, drawArc, drawRect } from './Shapes.js';

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-6, b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

export class Axes2D {
  constructor(opts = {}) {
    this.x = opts.x ?? 960;
    this.y = opts.y ?? 540;
    this.width = opts.width ?? 820;
    this.height = opts.height ?? 500;
    this.xRange = opts.xRange ?? [-4, 4];
    this.yRange = opts.yRange ?? [-1, 6];
    this.xStep = opts.xStep ?? 1;
    this.yStep = opts.yStep ?? 1;
    this.showGrid = opts.showGrid ?? false;
    this.showTicks = opts.showTicks ?? true;
    this.showLabels = opts.showLabels ?? true;
    this.axisColor = opts.axisColor ?? '#949494';
    this.gridColor = opts.gridColor ?? '#1c1c1c';
    this.labelColor = opts.labelColor ?? '#787878';
    this.tickSize = opts.tickSize ?? 6;
    this.labelSize = opts.labelSize ?? 15;
    this.xLabel = opts.xLabel ?? 'x';
    this.yLabel = opts.yLabel ?? 'y';
  }

  get left() { return this.x - this.width / 2; }
  get right() { return this.x + this.width / 2; }
  get top() { return this.y - this.height / 2; }
  get bottom() { return this.y + this.height / 2; }

  xToScreen(mx) {
    const [x0, x1] = this.xRange;
    return this.left + ((mx - x0) / Math.max(1e-6, x1 - x0)) * this.width;
  }

  yToScreen(my) {
    const [y0, y1] = this.yRange;
    return this.bottom - ((my - y0) / Math.max(1e-6, y1 - y0)) * this.height;
  }

  toScreen(mx, my) {
    return { x: this.xToScreen(mx), y: this.yToScreen(my) };
  }

  toMath(sx, sy) {
    const [x0, x1] = this.xRange;
    const [y0, y1] = this.yRange;
    return {
      x: x0 + ((sx - this.left) / this.width) * (x1 - x0),
      y: y0 + ((this.bottom - sy) / this.height) * (y1 - y0),
    };
  }

  draw(ctx, progress = 1, opts = {}) {
    const p = clamp(progress, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0) return;

    const [x0, x1] = this.xRange;
    const [y0, y1] = this.yRange;
    const ox = this.xToScreen(clamp(0, x0, x1));
    const oy = this.yToScreen(clamp(0, y0, y1));

    ctx.save();
    ctx.globalAlpha *= alpha;

    if (this.showGrid) {
      const gridAlpha = smoothstep(0, 0.5, p);
      ctx.save();
      ctx.globalAlpha *= gridAlpha;
      ctx.strokeStyle = this.gridColor;
      ctx.lineWidth = 1;
      for (let gx = Math.ceil(x0 / this.xStep) * this.xStep; gx <= x1 + 1e-6; gx += this.xStep) {
        const sx = this.xToScreen(gx);
        ctx.beginPath();
        ctx.moveTo(sx, this.top);
        ctx.lineTo(sx, this.bottom);
        ctx.stroke();
      }
      for (let gy = Math.ceil(y0 / this.yStep) * this.yStep; gy <= y1 + 1e-6; gy += this.yStep) {
        const sy = this.yToScreen(gy);
        ctx.beginPath();
        ctx.moveTo(this.left, sy);
        ctx.lineTo(this.right, sy);
        ctx.stroke();
      }
      ctx.restore();
    }

    const axisP = clamp(p * 1.25, 0, 1);
    drawArrow(ctx, this.left, oy, this.right, oy, {
      stroke: this.axisColor,
      lineWidth: 2,
      headSize: 10,
      progress: axisP,
    });
    drawArrow(ctx, ox, this.bottom, ox, this.top, {
      stroke: this.axisColor,
      lineWidth: 2,
      headSize: 10,
      progress: axisP,
    });

    const tickAlpha = smoothstep(0.35, 0.9, p);
    if (this.showTicks && tickAlpha > 0) {
      ctx.save();
      ctx.globalAlpha *= tickAlpha;
      ctx.strokeStyle = this.axisColor;
      ctx.lineWidth = 1.4;

      for (let tx = Math.ceil(x0 / this.xStep) * this.xStep; tx <= x1 + 1e-6; tx += this.xStep) {
        if (Math.abs(tx) < 1e-6) continue;
        const sx = this.xToScreen(tx);
        ctx.beginPath();
        ctx.moveTo(sx, oy - this.tickSize / 2);
        ctx.lineTo(sx, oy + this.tickSize / 2);
        ctx.stroke();
        if (this.showLabels) {
          glyph(ctx, formatTick(tx), sx, oy + 16, {
            size: this.labelSize,
            family: FONT_MONO,
            color: this.labelColor,
            align: 'center',
            baseline: 'top',
          });
        }
      }

      for (let ty = Math.ceil(y0 / this.yStep) * this.yStep; ty <= y1 + 1e-6; ty += this.yStep) {
        if (Math.abs(ty) < 1e-6) continue;
        const sy = this.yToScreen(ty);
        ctx.beginPath();
        ctx.moveTo(ox - this.tickSize / 2, sy);
        ctx.lineTo(ox + this.tickSize / 2, sy);
        ctx.stroke();
        if (this.showLabels) {
          glyph(ctx, formatTick(ty), ox - 12, sy, {
            size: this.labelSize,
            family: FONT_MONO,
            color: this.labelColor,
            align: 'right',
            baseline: 'middle',
          });
        }
      }

      if (this.xLabel) {
        glyph(ctx, this.xLabel, this.right + 12, oy, {
          size: 20,
          italic: true,
          color: '#ebebeb',
          align: 'left',
          baseline: 'middle',
          math: true,
        });
      }
      if (this.yLabel) {
        glyph(ctx, this.yLabel, ox, this.top - 16, {
          size: 20,
          italic: true,
          color: '#ebebeb',
          align: 'center',
          baseline: 'bottom',
          math: true,
        });
      }
      ctx.restore();
    }

    ctx.restore();
  }

  drawFunction(ctx, fn, xMin = this.xRange[0], xMax = this.xRange[1], progress = 1, opts = {}) {
    const p = clamp(progress, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0) return;

    const samples = opts.samples ?? 160;
    const endX = xMin + (xMax - xMin) * p;
    const steps = Math.max(2, Math.round(samples * p));

    ctx.save();
    ctx.globalAlpha *= alpha;
    if (opts.clip !== false) {
      ctx.beginPath();
      ctx.rect(this.left - 4, this.top - 4, this.width + 8, this.height + 8);
      ctx.clip();
    }

    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const mx = xMin + ((endX - xMin) * i) / steps;
      const my = fn(mx);
      if (Number.isFinite(my)) {
        pts.push(this.toScreen(mx, my));
      } else {
        pts.push(null);
      }
    }

    if (opts.fillUnder) {
      const baseY = this.yToScreen(clamp(0, this.yRange[0], this.yRange[1]));
      const valid = pts.filter(Boolean);
      if (valid.length >= 2) {
        ctx.save();
        ctx.fillStyle = opts.fillUnder;
        ctx.beginPath();
        ctx.moveTo(valid[0].x, baseY);
        for (const pt of valid) ctx.lineTo(pt.x, pt.y);
        ctx.lineTo(valid[valid.length - 1].x, baseY);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    ctx.strokeStyle = opts.color ?? opts.stroke ?? '#ebebeb';
    ctx.lineWidth = opts.lineWidth ?? 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (opts.glow) {
      ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : ctx.strokeStyle;
      ctx.shadowBlur = opts.glowBlur ?? 14;
    }

    ctx.beginPath();
    let penDown = false;
    for (const pt of pts) {
      if (!pt) { penDown = false; continue; }
      if (!penDown) { ctx.moveTo(pt.x, pt.y); penDown = true; }
      else ctx.lineTo(pt.x, pt.y);
    }
    ctx.stroke();
    ctx.restore();
  }

  drawDropLine(ctx, mx, my, opts = {}) {
    const p = clamp(opts.progress ?? 1, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0) return;

    const pt = this.toScreen(mx, my);
    const axisX = this.xToScreen(clamp(0, this.xRange[0], this.xRange[1]));
    const axisY = this.yToScreen(clamp(0, this.yRange[0], this.yRange[1]));
    const color = opts.color ?? '#949494';

    ctx.save();
    ctx.globalAlpha *= alpha;
    if (opts.vertical ?? true) {
      drawLine(ctx, pt.x, pt.y, pt.x, axisY, {
        stroke: color,
        lineWidth: 1.5,
        dash: [6, 6],
        progress: p,
      });
    }
    if (opts.horizontal ?? true) {
      drawLine(ctx, pt.x, pt.y, axisX, pt.y, {
        stroke: color,
        lineWidth: 1.5,
        dash: [6, 6],
        progress: p,
      });
    }
    if (opts.dot ?? true) {
      ctx.fillStyle = opts.dotColor ?? '#f2f2f2';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, opts.dotRadius ?? 5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawTangent(ctx, fn, x0, opts = {}) {
    const p = clamp(opts.progress ?? 1, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0) return;

    const h = 1e-4;
    const y0 = fn(x0);
    const slope = opts.slope ?? (fn(x0 + h) - fn(x0 - h)) / (2 * h);
    const span = opts.span ?? 1.4;
    const a = this.toScreen(x0 - span, y0 - slope * span);
    const b = this.toScreen(x0 + span, y0 + slope * span);

    ctx.save();
    ctx.globalAlpha *= alpha;
    drawLine(ctx, a.x, a.y, b.x, b.y, {
      stroke: opts.color ?? '#e5c07b',
      lineWidth: opts.lineWidth ?? 2.6,
      progress: p,
      glow: opts.glow,
    });
    if (opts.dot ?? true) {
      const c = this.toScreen(x0, y0);
      ctx.fillStyle = opts.dotColor ?? opts.color ?? '#e5c07b';
      ctx.beginPath();
      ctx.arc(c.x, c.y, 5.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawSecantTriangle(ctx, fn, x0, dx, opts = {}) {
    const p = clamp(opts.progress ?? 1, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0 || Math.abs(dx) < 1e-6) return;

    const y0 = fn(x0);
    const y1 = fn(x0 + dx);
    const pA = this.toScreen(x0, y0);
    const pB = this.toScreen(x0 + dx, y0);
    const pC = this.toScreen(x0 + dx, y1);

    ctx.save();
    ctx.globalAlpha *= alpha;

    ctx.save();
    ctx.globalAlpha *= smoothstep(0.2, 0.9, p);
    ctx.fillStyle = opts.fill ?? 'rgba(122, 162, 247, 0.14)';
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.lineTo(pC.x, pC.y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    drawLine(ctx, pA.x, pA.y, pB.x, pB.y, {
      stroke: opts.dxColor ?? '#7aa2f7',
      lineWidth: 2.2,
      progress: clamp(p * 1.6, 0, 1),
    });
    drawLine(ctx, pB.x, pB.y, pC.x, pC.y, {
      stroke: opts.dyColor ?? '#52b788',
      lineWidth: 2.2,
      progress: clamp((p - 0.2) * 1.6, 0, 1),
    });
    drawLine(ctx, pA.x, pA.y, pC.x, pC.y, {
      stroke: opts.secantColor ?? '#e5c07b',
      lineWidth: 2.4,
      progress: clamp((p - 0.35) * 1.6, 0, 1),
    });

    if (opts.labels ?? true) {
      const lAlpha = smoothstep(0.45, 1.0, p);
      glyph(ctx, opts.dxLabel ?? 'Δx', (pA.x + pB.x) / 2, pA.y + 18, {
        size: 18,
        color: opts.dxColor ?? '#7aa2f7',
        align: 'center',
        baseline: 'top',
        alpha: lAlpha,
        math: true,
      });
      glyph(ctx, opts.dyLabel ?? 'Δy', pB.x + 12, (pB.y + pC.y) / 2, {
        size: 18,
        color: opts.dyColor ?? '#52b788',
        align: 'left',
        baseline: 'middle',
        alpha: lAlpha,
        math: true,
      });
    }
    ctx.restore();
  }
}

function formatTick(v) {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

export class UnitCircleTrig {
  constructor(opts = {}) {
    this.cx = opts.cx ?? 640;
    this.cy = opts.cy ?? 540;
    this.radius = opts.radius ?? 220;
    this.angle = opts.angle ?? Math.PI / 5;
    this.dAngle = opts.dAngle ?? 0.28;
    this.showAxes = opts.showAxes ?? true;
    this.showProjections = opts.showProjections ?? true;
    this.showDeltaTriangle = opts.showDeltaTriangle ?? true;
  }

  draw(ctx, opts = {}) {
    const p = clamp(opts.progress ?? 1, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    if (p <= 0 || alpha <= 0) return;

    const cx = opts.cx ?? this.cx;
    const cy = opts.cy ?? this.cy;
    const r = opts.radius ?? this.radius;
    const angle = opts.angle ?? this.angle;
    const dAngle = opts.dAngle ?? this.dAngle;

    const x1 = cx + Math.cos(angle) * r;
    const y1 = cy - Math.sin(angle) * r;
    const x2 = cx + Math.cos(angle + dAngle) * r;
    const y2 = cy - Math.sin(angle + dAngle) * r;

    ctx.save();
    ctx.globalAlpha *= alpha;

    if (this.showAxes) {
      const ext = r * 1.24;
      drawLine(ctx, cx - ext, cy, cx + ext, cy, { stroke: '#525252', lineWidth: 1.5, progress: p });
      drawLine(ctx, cx, cy + ext, cx, cy - ext, { stroke: '#525252', lineWidth: 1.5, progress: p });
    }

    drawCircle(ctx, cx, cy, r, { stroke: '#ebebeb', lineWidth: 2.4, progress: p });

    if (this.showProjections) {
      drawLine(ctx, cx, cy, x1, y1, { stroke: '#ebebeb', lineWidth: 2.2, progress: p });
      drawArc(ctx, cx, cy, r * 0.22, -angle, 0, { stroke: '#949494', lineWidth: 1.8, progress: p });
      drawLine(ctx, cx, cy, x1, cy, { stroke: '#e5c07b', lineWidth: 2.4, progress: p });
      drawLine(ctx, x1, cy, x1, y1, { stroke: '#7aa2f7', lineWidth: 2.4, progress: p });

      glyph(ctx, 'cos x', (cx + x1) / 2, cy + 20, {
        size: 18, color: '#e5c07b', align: 'center', baseline: 'top', math: true, alpha: p,
      });
      glyph(ctx, 'sin x', x1 + 12, (cy + y1) / 2, {
        size: 18, color: '#7aa2f7', align: 'left', baseline: 'middle', math: true, alpha: p,
      });
    }

    if (this.showDeltaTriangle && Math.abs(dAngle) > 1e-4) {
      drawLine(ctx, cx, cy, x2, y2, { stroke: '#787878', lineWidth: 1.5, dash: [5, 5], progress: p });
      drawArc(ctx, cx, cy, r, -(angle + dAngle), -angle, { stroke: '#bb9af7', lineWidth: 3.2, progress: p });

      // Right triangle at the rim: horizontal Δcos (x2..x1 at y2), vertical Δsin (y1..y2 at x1)
      drawLine(ctx, x1, y1, x1, y2, { stroke: '#52b788', lineWidth: 2.4, progress: p });
      drawLine(ctx, x1, y2, x2, y2, { stroke: '#e06c75', lineWidth: 2.4, progress: p });

      if (opts.inset) {
        const ix = opts.inset.x ?? cx + r * 1.45;
        const iy = opts.inset.y ?? cy - r * 0.35;
        const scale = opts.inset.scale ?? 2.8;
        const vx = (x2 - x1) * scale;
        const vy = (y2 - y1) * scale;
        drawRect(ctx, ix - 90, iy - 90, 180, 180, {
          fill: 'rgba(22, 22, 22, 0.9)',
          stroke: '#333333',
          lineWidth: 1.5,
          radius: 10,
          progress: p,
        });
        const ax = ix - vx * 0.45;
        const ay = iy - vy * 0.45;
        drawLine(ctx, ax, ay, ax, ay + vy, { stroke: '#52b788', lineWidth: 2.5, progress: p });
        drawLine(ctx, ax, ay + vy, ax + vx, ay + vy, { stroke: '#e06c75', lineWidth: 2.5, progress: p });
        drawLine(ctx, ax, ay, ax + vx, ay + vy, { stroke: '#bb9af7', lineWidth: 2.8, progress: p });
        glyph(ctx, 'Δx', ax + vx * 0.5 - 14, ay + vy * 0.5 - 12, {
          size: 16, color: '#bb9af7', align: 'center', math: true, alpha: p,
        });
      }
    }

    ctx.restore();
  }
}

export class BarCompare {
  constructor(opts = {}) {
    this.x = opts.x ?? 960;
    this.y = opts.y ?? 540;
    this.width = opts.width ?? 640;
    this.height = opts.height ?? 340;
    this.orientation = opts.orientation ?? 'vertical';
    this.items = opts.items ?? [];
    this.maxValue = opts.maxValue ?? null;
    this.barGap = opts.barGap ?? 26;
    this.radius = opts.radius ?? 6;
    this.showValues = opts.showValues ?? true;
  }

  draw(ctx, progress = 1, opts = {}) {
    const p = clamp(progress, 0, 1);
    const alpha = clamp(opts.alpha ?? 1, 0, 1);
    const items = opts.items ?? this.items;
    if (p <= 0 || alpha <= 0 || items.length === 0) return;

    const maxVal = this.maxValue ?? Math.max(1e-6, ...items.map((it) => Math.abs(it.value ?? 0)));
    const left = this.x - this.width / 2;
    const top = this.y - this.height / 2;
    const bottom = this.y + this.height / 2;

    ctx.save();
    ctx.globalAlpha *= alpha;

    if (this.orientation === 'horizontal') {
      const rowH = (this.height - this.barGap * (items.length - 1)) / items.length;
      drawLine(ctx, left, top - 8, left, bottom + 8, { stroke: '#525252', lineWidth: 1.5, progress: p });
      items.forEach((it, idx) => {
        const y = top + idx * (rowH + this.barGap);
        const ratio = clamp((it.value ?? 0) / maxVal, 0, 1);
        const bw = this.width * ratio * p;
        const col = it.color ?? '#7aa2f7';
        drawRect(ctx, left, y, Math.max(2, bw), rowH, {
          fill: col,
          stroke: null,
          radius: this.radius,
          progress: 1,
        });
        if (it.label) {
          glyph(ctx, it.label, left - 14, y + rowH / 2, {
            size: 18, color: '#949494', align: 'right', baseline: 'middle',
          });
        }
        if (this.showValues) {
          glyph(ctx, String(it.valueText ?? it.value), left + bw + 12, y + rowH / 2, {
            size: 17, family: FONT_MONO, color: '#ebebeb', align: 'left', baseline: 'middle',
            alpha: smoothstep(0.25, 0.9, p),
          });
        }
      });
    } else {
      const colW = (this.width - this.barGap * (items.length - 1)) / items.length;
      drawLine(ctx, left - 8, bottom, left + this.width + 8, bottom, { stroke: '#525252', lineWidth: 1.5, progress: p });
      items.forEach((it, idx) => {
        const bx = left + idx * (colW + this.barGap);
        const ratio = clamp((it.value ?? 0) / maxVal, 0, 1);
        const bh = this.height * ratio * p;
        const col = it.color ?? '#7aa2f7';
        drawRect(ctx, bx, bottom - bh, colW, Math.max(2, bh), {
          fill: col,
          stroke: null,
          radius: this.radius,
          progress: 1,
        });
        if (it.label) {
          glyph(ctx, it.label, bx + colW / 2, bottom + 16, {
            size: 18, color: '#949494', align: 'center', baseline: 'top',
          });
        }
        if (this.showValues) {
          glyph(ctx, String(it.valueText ?? it.value), bx + colW / 2, bottom - bh - 12, {
            size: 17, family: FONT_MONO, color: '#ebebeb', align: 'center', baseline: 'bottom',
            alpha: smoothstep(0.25, 0.9, p),
          });
        }
      });
    }

    ctx.restore();
  }
}

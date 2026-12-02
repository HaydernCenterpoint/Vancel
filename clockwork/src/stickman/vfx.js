/**
 * Clockwork Stickman Action VFX: Smear Arcs, Impact Starbursts, Dust Puffs, Speed Lines & Hit-Stop.
 */

import { clamp } from '../utils/math.js';

const TAU = Math.PI * 2;

/**
 * Draw a tapered translucent smear arc ribbon through sequential tip positions `(oldest -> newest)`.
 */
export function drawSmearArc(ctx, points = [], opts = {}) {
  if (!points || points.length < 2) return;
  let totalDist = 0;
  for (let i = 1; i < points.length; i++) {
    totalDist += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
  }
  if (totalDist < (opts.minSpeedPx ?? 14)) return;

  const color = opts.color ?? '#f8fafc';
  const maxWidth = opts.width ?? 14;
  const maxAlpha = opts.alpha ?? 0.46;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : color;
    ctx.shadowBlur = opts.glowBlur ?? 12;
  }

  const segs = points.length - 1;
  for (let i = 0; i < segs; i++) {
    const u = (i + 1) / segs;
    ctx.globalAlpha = maxAlpha * u * u;
    ctx.lineWidth = Math.max(1.5, maxWidth * u);
    ctx.beginPath();
    ctx.moveTo(points[i].x, points[i].y);
    ctx.lineTo(points[i + 1].x, points[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draw an Alan-Becker-style radial starburst + shockwave ring over `progress` in `[0, 1]`.
 */
export function drawImpactBurst(ctx, x, y, progress = 0, opts = {}) {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return;

  const color = opts.color ?? '#fbbf24';
  const radius = opts.radius ?? 92;
  const spikes = opts.spikes ?? 10;
  const fade = 1 - p;

  ctx.save();
  ctx.translate(x, y);

  // Expanding shockwave ring
  ctx.globalAlpha = fade * 0.85;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, (1 - p) * 5.5);
  ctx.beginPath();
  ctx.arc(0, 0, 14 + radius * p, 0, TAU);
  ctx.stroke();

  // Sharp starburst spikes
  ctx.globalAlpha = fade * 0.95;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * TAU + (i % 2 === 0 ? 0.12 : -0.08);
    const lenFactor = i % 2 === 0 ? 1.0 : 0.62;
    const r0 = 8 + radius * p * 0.42;
    const r1 = 16 + radius * p * lenFactor * 1.15;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // Central white-hot impact diamond flash early in hit
  if (p < 0.35) {
    const fAlpha = (1 - p / 0.35) * 0.9;
    ctx.globalAlpha = fAlpha;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 18 * (1 - p), 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draw deterministic comic dust puffs drifting opposite `dir` (`-1` left, `+1` right).
 */
export function drawDustPuff(ctx, x, y, progress = 0, dir = -1, opts = {}) {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return;

  const color = opts.color ?? 'rgba(226, 232, 240, 0.42)';
  const scale = opts.scale ?? 1;
  const d = dir >= 0 ? 1 : -1;
  const alpha = (1 - p) * (1 - p) * 0.72;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;

  const puffs = [
    { ox: d * 12, oy: -4, r: 9 },
    { ox: d * 26, oy: -12, r: 12 },
    { ox: d * 40, oy: -8, r: 8 },
    { ox: d * 18, oy: -20, r: 7 },
  ];

  for (let i = 0; i < puffs.length; i++) {
    const pf = puffs[i];
    const px = x + pf.ox * (0.4 + p * 0.9) * scale;
    const py = y + pf.oy * (0.3 + p * 1.1) * scale;
    const r = pf.r * (0.55 + p * 0.85) * scale;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Draw dynamic speed rush lines angled opposite movement.
 */
export function drawSpeedLines(ctx, x, y, angle = 0, progress = 0.5, opts = {}) {
  const p = clamp(progress, 0, 1);
  if (p <= 0 || p >= 1) return;
  const count = opts.count ?? 5;
  const color = opts.color ?? 'rgba(248, 250, 252, 0.35)';
  const spread = opts.spread ?? 70;
  const len = opts.length ?? 95;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= Math.sin(p * Math.PI) * 0.8;
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.lineCap = 'round';

  for (let i = 0; i < count; i++) {
    const frac = i / Math.max(1, count - 1) - 0.5;
    const oy = frac * spread;
    const ox = -24 - Math.abs(frac) * 28 - p * 40;
    const l = len * (0.6 + (1 - Math.abs(frac)) * 0.5);
    ctx.beginPath();
    ctx.moveTo(ox, oy);
    ctx.lineTo(ox - l, oy);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Deterministic hit-stop time warp: freezes character pose time during `{ at, dur }` spikes
 * while letting external VFX particles keep expanding cleanly.
 */
export function applyHitStop(t, hitStops = []) {
  if (!Array.isArray(hitStops) || hitStops.length === 0) {
    return { time: t, frozen: false, activeImpact: null };
  }
  let offset = 0;
  let frozen = false;
  let activeImpact = null;
  const sorted = [...hitStops].sort((a, b) => a.at - b.at);

  for (const hs of sorted) {
    const at = hs.at ?? 0;
    const dur = Math.max(0.01, hs.dur ?? 0.05);
    const local = t - offset;
    if (local >= at && local < at + dur) {
      frozen = true;
      activeImpact = hs;
      return { time: at, frozen, activeImpact };
    }
    if (local >= at + dur) {
      offset += dur;
    }
  }
  return { time: Math.max(0, t - offset), frozen, activeImpact };
}

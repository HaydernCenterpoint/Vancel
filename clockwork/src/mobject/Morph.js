/**
 * Shape Morphing (3Blue1Brown-style Transform) for Clockwork.
 *
 * Arc-length uniform resampling + minimal-displacement ring alignment let any
 * polyline/polygon melt into any other: circles into polygons, letters into
 * formulas, graphs into shapes. Precompute once with `createMorph`, then evaluate
 * per frame with `.at(t)` (pure, deterministic) or render directly with
 * `drawMorph`.
 */

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

function ptsLength(pts, closed) {
  let total = 0;
  const segs = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}

/**
 * Normalize point input: accepts `[x, y]` arrays or `{ x, y }` objects.
 */
export function normalizePoints(pts) {
  if (!Array.isArray(pts)) return [];
  return pts.map((p) => (Array.isArray(p) ? { x: p[0], y: p[1] } : { x: p.x, y: p.y }));
}

/**
 * Resample a polyline/polygon into `count` points uniformly spaced by arc length.
 */
export function resamplePolyline(inputPts, count, { closed = false } = {}) {
  const pts = normalizePoints(inputPts);
  if (pts.length === 0) return [];
  if (pts.length === 1) return Array.from({ length: count }, () => ({ x: pts[0].x, y: pts[0].y }));
  const n = Math.max(2, Math.floor(count));
  const total = ptsLength(pts, closed);
  if (total < 1e-9) return Array.from({ length: n }, () => ({ x: pts[0].x, y: pts[0].y }));

  const segs = closed ? pts.length : pts.length - 1;
  const cum = [0];
  for (let i = 0; i < segs; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    cum.push(cum[i] + Math.hypot(b.x - a.x, b.y - a.y));
  }

  const out = [];
  let seg = 0;
  for (let k = 0; k < n; k++) {
    const target = closed ? (k / n) * total : (k / (n - 1)) * total;
    while (seg < segs - 1 && cum[seg + 1] < target) seg++;
    const a = pts[seg];
    const b = pts[(seg + 1) % pts.length];
    const span = cum[seg + 1] - cum[seg];
    const u = span > 1e-9 ? clamp((target - cum[seg]) / span, 0, 1) : 0;
    out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return out;
}

function ringCost(a, b) {
  let cost = 0;
  for (let i = 0; i < a.length; i++) {
    const dx = a[i].x - b[i].x;
    const dy = a[i].y - b[i].y;
    cost += dx * dx + dy * dy;
  }
  return cost;
}

/**
 * Rotate + optionally reverse ring `b` so its point ordering best matches `a`
 * (minimizes total squared displacement => morphs travel the shortest path).
 * O(n^2); precompute once inside createMorph rather than per frame.
 */
export function alignRing(inputA, inputB) {
  const a = normalizePoints(inputA);
  const b = normalizePoints(inputB);
  const n = Math.min(a.length, b.length);
  if (n === 0) return [];
  let best = null;
  let bestCost = Infinity;
  for (const reversed of [false, true]) {
    const cand = reversed ? [...b].reverse() : b;
    for (let rot = 0; rot < n; rot++) {
      let cost = 0;
      for (let i = 0; i < n; i++) {
        const bp = cand[(i + rot) % n];
        const dx = a[i].x - bp.x;
        const dy = a[i].y - bp.y;
        cost += dx * dx + dy * dy;
      }
      if (cost < bestCost) {
        bestCost = cost;
        best = Array.from({ length: n }, (_, i) => cand[(i + rot) % n]);
      }
    }
  }
  return best;
}

/**
 * Precompute a morph between two shapes. Both are resampled to `samples` points;
 * closed rings are rotation/direction-aligned for minimal travel.
 */
export function createMorph(fromPts, toPts, { samples = 160, closed = true } = {}) {
  const n = Math.max(8, Math.floor(samples));
  const a = resamplePolyline(fromPts, n, { closed });
  let b = resamplePolyline(toPts, n, { closed });
  if (a.length !== n) throw new Error('createMorph: empty fromPts');
  if (b.length !== n) throw new Error('createMorph: empty toPts');
  if (closed) b = alignRing(a, b);
  return {
    samples: n,
    closed,
    /** Interpolated point list at morph amount t in [0, 1]. */
    at(t) {
      const u = clamp(t, 0, 1);
      const out = new Array(n);
      for (let i = 0; i < n; i++) {
        out[i] = {
          x: a[i].x + (b[i].x - a[i].x) * u,
          y: a[i].y + (b[i].y - a[i].y) * u,
        };
      }
      return out;
    },
  };
}

/**
 * One-shot convenience morph (no caching; prefer createMorph inside animations).
 */
export function morphPoints(fromPts, toPts, t, opts = {}) {
  return createMorph(fromPts, toPts, opts).at(t);
}

/**
 * Render a morphing shape at amount `progress` (0 = source, 1 = target) with the
 * same stroke/fill conventions as Shapes.js primitives.
 */
export function drawMorph(ctx, morphOrPts, toPts, progress, opts = {}) {
  if (!ctx) return;
  const p = clamp(progress ?? 1, 0, 1);
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0) return;

  const pts =
    morphOrPts && !Array.isArray(morphOrPts) && typeof morphOrPts.at === 'function'
      ? morphOrPts.at(p)
      : morphPoints(morphOrPts, toPts, p, { samples: opts.samples ?? 160, closed: opts.closed ?? true });
  if (!pts.length) return;

  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.strokeStyle = opts.stroke ?? opts.color ?? '#f2f2f2';
  ctx.lineWidth = opts.lineWidth ?? 2.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : ctx.strokeStyle;
    ctx.shadowBlur = opts.glowBlur ?? 14;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  const closed = opts.closed ?? true;
  if (closed) ctx.closePath();

  if (opts.fill) {
    ctx.save();
    ctx.globalAlpha *= clamp(opts.fillAlpha ?? 1, 0, 1);
    ctx.fillStyle = opts.fill;
    ctx.fill();
    ctx.restore();
  }
  if (opts.stroke !== null && opts.stroke !== false) ctx.stroke();
  ctx.restore();
}

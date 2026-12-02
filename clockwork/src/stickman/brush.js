/**
 * Smooth stickman limb brush with collinear-safe `bentPath`.
 */

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * Compute a smooth polyline from `a` through joint `j` to `b` with rounded fillet.
 * Clamps `cosT` strictly to `[-1, 1]` and falls back cleanly on collinear/zero-length
 * segments so straight poses NEVER produce `NaN` or missing limbs.
 */
export function bentPath(a, j, b, round = 0.55, steps = 16) {
  const v1x = a.x - j.x;
  const v1y = a.y - j.y;
  const v2x = b.x - j.x;
  const v2y = b.y - j.y;

  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 1e-5 || len2 < 1e-5) {
    return [{ x: a.x, y: a.y }, { x: b.x, y: b.y }];
  }

  const u1x = v1x / len1;
  const u1y = v1y / len1;
  const u2x = v2x / len2;
  const u2y = v2y / len2;

  const dot = u1x * u2x + u1y * u2y;
  const cosT = Math.max(-1, Math.min(1, dot));
  const theta = Math.acos(cosT);

  // Nearly straight (theta ~ pi) or folded back (theta ~ 0): straight polyline, zero NaN
  if (!Number.isFinite(theta) || theta < 1e-3 || Math.PI - theta < 1e-3 || round <= 0) {
    return [
      { x: a.x, y: a.y },
      { x: j.x, y: j.y },
      { x: b.x, y: b.y },
    ];
  }

  const trim = Math.min(len1, len2) * 0.5 * clamp(round, 0, 1);
  const p1 = { x: j.x + u1x * trim, y: j.y + u1y * trim };
  const p2 = { x: j.x + u2x * trim, y: j.y + u2y * trim };

  const n = Math.max(2, Math.floor(steps));
  const pts = [{ x: a.x, y: a.y }];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * p1.x + 2 * mt * t * j.x + t * t * p2.x,
      y: mt * mt * p1.y + 2 * mt * t * j.y + t * t * p2.y,
    });
  }
  pts.push({ x: b.x, y: b.y });
  return pts;
}

/**
 * Draw a smooth bent limb `(a -> j -> b)` on a 2D Canvas context.
 */
export function drawBentLimb(ctx, a, j, b, opts = {}) {
  const pts = bentPath(a, j, b, opts.round ?? 0.55, opts.steps ?? 16);
  if (pts.length < 2) return pts;

  ctx.save();
  ctx.globalAlpha *= clamp(opts.alpha ?? 1, 0, 1);
  ctx.strokeStyle = opts.color ?? opts.stroke ?? '#f8fafc';
  ctx.lineWidth = opts.lineWidth ?? 7;
  ctx.lineCap = opts.lineCap ?? 'round';
  ctx.lineJoin = opts.lineJoin ?? 'round';

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.stroke();
  ctx.restore();
  return pts;
}

/**
 * Darken or dim a `#rrggbb` or `#rgb` hex color for back-limb depth separation.
 */
export function dimHexColor(color, factor = 0.72) {
  if (typeof color !== 'string') return color;
  const f = clamp(factor, 0, 2);
  let hex = color.trim();
  if (hex[0] !== '#') return color;
  if (hex.length === 4) {
    hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(hex)) return color;
  const r = Math.round(clamp(parseInt(hex.slice(1, 3), 16) * f, 0, 255));
  const g = Math.round(clamp(parseInt(hex.slice(3, 5), 16) * f, 0, 255));
  const b = Math.round(clamp(parseInt(hex.slice(5, 7), 16) * f, 0, 255));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Draw a smooth limb `(a -> j -> b)` with optional stroke tapering from `startWidth` to `endWidth`.
 */
export function drawTaperedLimb(ctx, a, j, b, opts = {}) {
  const startWidth = opts.startWidth ?? opts.lineWidth ?? 7;
  const endWidth = opts.endWidth ?? startWidth * 0.72;
  if (Math.abs(startWidth - endWidth) < 0.15) {
    return drawBentLimb(ctx, a, j, b, opts);
  }

  const pts = bentPath(a, j, b, opts.round ?? 0.55, opts.steps ?? 16);
  if (pts.length < 2) return pts;

  ctx.save();
  ctx.globalAlpha *= clamp(opts.alpha ?? 1, 0, 1);
  ctx.strokeStyle = opts.color ?? opts.stroke ?? '#f8fafc';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const segs = pts.length - 1;
  for (let i = 0; i < segs; i++) {
    const u = (i + 0.5) / segs;
    ctx.lineWidth = startWidth + (endWidth - startWidth) * u;
    ctx.beginPath();
    ctx.moveTo(pts[i].x, pts[i].y);
    ctx.lineTo(pts[i + 1].x, pts[i + 1].y);
    ctx.stroke();
  }
  ctx.restore();
  return pts;
}

/**
 * Draw a soft elliptical floor shadow beneath a character, scaling cleanly with elevation.
 */
export function drawGroundShadow(ctx, x, y, radiusX = 32, radiusY = 7, opts = {}) {
  const elevation = Math.max(0, opts.elevation ?? 0);
  const scale = clamp(1 - elevation / 260, 0.28, 1);
  const rx = Math.max(4, radiusX * (1 + elevation / 520));
  const ry = Math.max(2, radiusY);
  const alpha = clamp((opts.alpha ?? 0.34) * scale, 0, 1);
  if (alpha <= 0.005) return;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  ctx.globalAlpha *= alpha;
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  grad.addColorStop(0, opts.color ?? 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

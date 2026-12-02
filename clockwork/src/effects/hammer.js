/**
 * Clockwork Kinetic Hammer Effect (Median `0! = 1` signature)
 */

import { FONT_SANS } from './text.js';

const DEG2RAD = Math.PI / 180;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));

/**
 * Schedule windup -> strike -> rebound on a Timeline matching Median's hammer timings:
 *   - windup at `at - 0.46` -> `back` deg
 *   - hit at `at - 0.16`    -> `hit` deg
 *   - rebound at `at`       -> `0` deg with `back.out(3)`
 */
export function hammer(tl, st, { at, back = -14, hit = 38, key = 'hammer' } = {}) {
  const windupStart = Math.max(0, at - 0.46);
  const hitStart = Math.max(0, at - 0.16);
  const windupDur = Math.max(0.05, hitStart - windupStart);
  const hitDur = Math.max(0.04, at - hitStart);

  tl.to(st, { [key]: back, duration: windupDur, ease: 'power2.out' }, windupStart);
  tl.to(st, { [key]: hit, duration: hitDur, ease: 'power3.in' }, hitStart);
  tl.to(st, { [key]: 0, duration: 0.40, ease: 'back.out(3)' }, at);
  return tl;
}

/**
 * Draw a hammering glyph rotated around its bottom-center pivot
 * `(x + m.width / 2, y + descent)` with optional multi-ghost motion-blur smear fan.
 */
export function drawHammer(ctx, ch, x, y, angle = 0, opts = {}) {
  const size = opts.size ?? 84;
  const weight = opts.weight ?? 700;
  const family = opts.family ?? FONT_SANS;
  const font = opts.font ?? `${weight} ${size}px ${family}`;
  const color = opts.color ?? '#f2f2f2';
  const alpha = clamp(opts.alpha ?? 1, 0, 1);
  if (alpha <= 0) return;

  const angleRad = opts.radians ? angle : angle * DEG2RAD;
  const smearDeg = opts.smear ?? 0;
  const smearRad = opts.radians ? smearDeg : smearDeg * DEG2RAD;
  const ghostCount = opts.ghosts ?? 6;

  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';

  const m = ctx.measureText(String(ch));
  const descent = m.actualBoundingBoxDescent ?? size * 0.15;
  const px = x + m.width / 2;
  const py = y + descent;

  if (Math.abs(smearRad) > 0.005 && ghostCount > 0) {
    for (let i = ghostCount; i >= 1; i--) {
      const f = i / ghostCount;
      const gAngle = angleRad - smearRad * f;
      const gAlpha = alpha * 0.18 * (1 - f * 0.72);
      ctx.save();
      ctx.globalAlpha *= gAlpha;
      ctx.translate(px, py);
      ctx.rotate(gAngle);
      ctx.fillStyle = opts.smearColor ?? color;
      ctx.fillText(String(ch), x - px, y - py);
      ctx.restore();
    }
  }

  ctx.globalAlpha *= alpha;
  ctx.translate(px, py);
  ctx.rotate(angleRad);
  if (opts.glow) {
    ctx.shadowColor = typeof opts.glow === 'string' ? opts.glow : color;
    ctx.shadowBlur = opts.glowBlur ?? 18;
  }
  ctx.fillStyle = color;
  ctx.fillText(String(ch), x - px, y - py);
  ctx.restore();
}

/**
 * Clockwork Stickman Sockets, Vector Props & Deterministic Scarf/Ribbon (Browser + Node, pure JS).
 */

import { FONT_SANS, glyph } from '../effects/text.js';
import { clamp } from '../utils/math.js';

/**
 * Compute world transform `{ x, y, angle }` for a stickman attachment socket.
 */
export function getSocketTransform(pose, socket = 'handR', facing = 1) {
  if (!pose) return { x: 0, y: 0, angle: 0 };
  const f = facing >= 0 ? 1 : -1;

  if (socket === 'twoHand') {
    const l = pose.armL?.end ?? pose.shoulder;
    const r = pose.armR?.end ?? pose.shoulder;
    return {
      x: (l.x + r.x) * 0.5,
      y: (l.y + r.y) * 0.5,
      angle: Math.atan2(r.y - l.y, r.x - l.x),
    };
  }
  if (socket === 'handL' || socket === 'handR') {
    const arm = socket === 'handL' ? pose.armL : pose.armR;
    return {
      x: arm.end.x,
      y: arm.end.y,
      angle: Math.atan2(arm.end.y - arm.joint.y, arm.end.x - arm.joint.x),
    };
  }
  if (socket === 'footL' || socket === 'footR') {
    const leg = socket === 'footL' ? pose.legL : pose.legR;
    return {
      x: leg.end.x,
      y: leg.end.y,
      angle: Math.atan2(leg.end.y - leg.joint.y, leg.end.x - leg.joint.x),
    };
  }
  if (socket === 'head') {
    return {
      x: pose.head.x,
      y: pose.head.y,
      angle: Math.atan2(pose.head.y - pose.shoulder.y, pose.head.x - pose.shoulder.x) + Math.PI / 2,
    };
  }
  // 'back'
  return {
    x: pose.shoulder.x - f * 6,
    y: pose.shoulder.y + 8,
    angle: Math.atan2(pose.hip.y - pose.shoulder.y, pose.hip.x - pose.shoulder.x),
  };
}

/**
 * Render a vector prop attached to a stickman socket.
 * Supports `staff`, `sword`, `hammer`, `pen`, `sign`, `ball`, `crown`, `hat`, `headband`.
 */
export function drawProp(ctx, prop, pose, scale = 1, facing = 1) {
  if (!prop || !pose) return;
  const type = typeof prop === 'string' ? prop : prop.type;
  const socket = prop.socket ?? (type === 'staff' ? 'twoHand' : type === 'crown' || type === 'hat' || type === 'headband' ? 'head' : 'handR');
  const xf = getSocketTransform(pose, socket, facing);
  const s = scale * (prop.scale ?? 1);
  const color = prop.color ?? '#e5c07b';
  const accent = prop.accent ?? '#7aa2f7';
  const f = facing >= 0 ? 1 : -1;

  ctx.save();
  ctx.translate(xf.x, xf.y);
  ctx.rotate(xf.angle + (prop.angleOffset ?? 0));
  ctx.scale(s, s);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (type === 'staff') {
    const len = prop.length ?? 132;
    ctx.strokeStyle = color;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-len * 0.5, 0);
    ctx.lineTo(len * 0.5, 0);
    ctx.stroke();

    // Grip bands & glowing tips
    ctx.strokeStyle = accent;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(14, 0);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(-len * 0.5, 0, 4.5, 0, Math.PI * 2);
    ctx.arc(len * 0.5, 0, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (type === 'sword') {
    const len = prop.length ?? 84;
    // Crossguard & hilt
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-12, 0);
    ctx.lineTo(6, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(6, -11);
    ctx.lineTo(6, 11);
    ctx.stroke();

    // Glowing blade
    if (prop.glow !== false) {
      ctx.shadowColor = color;
      ctx.shadowBlur = 12;
    }
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(6, -3.5);
    ctx.lineTo(len, 0);
    ctx.lineTo(6, 3.5);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'hammer') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(52, 0);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.fillRect(42, -18, 22, 36);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.strokeRect(42, -18, 22, 36);
  } else if (type === 'pen') {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.lineTo(32, 0);
    ctx.stroke();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(32, -3.2);
    ctx.lineTo(44, 0);
    ctx.lineTo(32, 3.2);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'sign') {
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 8);
    ctx.lineTo(0, -48);
    ctx.stroke();

    ctx.fillStyle = 'rgba(22, 26, 34, 0.92)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-42, -88, 84, 42, 8);
    ctx.fill();
    ctx.stroke();
    if (prop.text) {
      glyph(ctx, String(prop.text), 0, -67, {
        size: 18,
        weight: 700,
        color,
        align: 'center',
        baseline: 'middle',
        family: FONT_SANS,
      });
    }
  } else if (type === 'ball') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(10, 0, prop.radius ?? 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else if (type === 'crown') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-14, -20);
    ctx.lineTo(-14, -34);
    ctx.lineTo(-5, -26);
    ctx.lineTo(0, -38);
    ctx.lineTo(5, -26);
    ctx.lineTo(14, -34);
    ctx.lineTo(14, -20);
    ctx.closePath();
    ctx.fill();
  } else if (type === 'hat') {
    ctx.fillStyle = color;
    ctx.fillRect(-20, -24, 40, 4);
    ctx.fillRect(-13, -44, 26, 20);
  } else if (type === 'headband') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-19, -8);
    ctx.lineTo(19, -8);
    ctx.stroke();
    // Trailing tails
    ctx.beginPath();
    ctx.moveTo(-f * 18, -8);
    ctx.quadraticCurveTo(-f * 32, -4, -f * 42, 4);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draw a deterministic 6-node flowing scarf/cape ribbon trailing smoothly opposite velocity & facing.
 */
export function drawScarf(ctx, pose, t = 0, opts = {}) {
  if (!pose) return;
  const color = opts.color ?? '#ef4444';
  const length = opts.length ?? 56;
  const width = opts.width ?? 6.5;
  const facing = opts.facing ?? 1;
  const vx = opts.vx ?? 0;
  const vy = opts.vy ?? 0;
  const tailDir = Math.abs(vx) > 25 ? -Math.sign(vx) : -facing;
  const speedMag = Math.min(1.5, Math.hypot(vx, vy) / 280);
  const anchor = {
    x: pose.shoulder.x,
    y: pose.shoulder.y - 2,
  };

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha *= clamp(opts.alpha ?? 0.92, 0, 1);

  const nodes = 6;
  ctx.beginPath();
  ctx.moveTo(anchor.x, anchor.y);
  for (let i = 1; i <= nodes; i++) {
    const u = i / nodes;
    const flutter = Math.sin(t * (7.5 + speedMag * 7) - i * 1.1) * (4 + speedMag * 7) * u;
    const dragX = tailDir * length * u * (0.65 + speedMag * 0.55);
    const sagY = (1 - speedMag * 0.45) * 18 * u * u - clamp(vy / 300, -1, 1) * 14 * u;
    ctx.lineTo(anchor.x + dragX, anchor.y + sagY + flutter);
  }
  ctx.stroke();
  ctx.restore();
}

/**
 * Clockwork Stickman Pose Blending & 22-Pose Action/Expression Library (Browser + Node, pure JS).
 */

import { clamp, lerp, parseEase } from '../utils/math.js';

const TAU = Math.PI * 2;

function lerpPt(a, b, u) {
  return {
    x: lerp(a.x, b.x, u),
    y: lerp(a.y, b.y, u),
  };
}

function lerpLimb(a, b, u) {
  return {
    root: lerpPt(a.root, b.root, u),
    joint: lerpPt(a.joint, b.joint, u),
    end: lerpPt(a.end, b.end, u),
    reached: u < 0.5 ? a.reached : b.reached,
  };
}

export function clonePose(pose) {
  return {
    hip: { ...pose.hip },
    shoulder: { ...pose.shoulder },
    spineCtrl: { ...pose.spineCtrl },
    head: { ...pose.head },
    legL: {
      root: { ...pose.legL.root },
      joint: { ...pose.legL.joint },
      end: { ...pose.legL.end },
      reached: pose.legL.reached,
    },
    legR: {
      root: { ...pose.legR.root },
      joint: { ...pose.legR.joint },
      end: { ...pose.legR.end },
      reached: pose.legR.reached,
    },
    armL: {
      root: { ...pose.armL.root },
      joint: { ...pose.armL.joint },
      end: { ...pose.armL.end },
      reached: pose.armL.reached,
    },
    armR: {
      root: { ...pose.armR.root },
      joint: { ...pose.armR.joint },
      end: { ...pose.armR.end },
      reached: pose.armR.reached,
    },
    squashX: pose.squashX ?? 1,
    squashY: pose.squashY ?? 1,
    bodyRot: pose.bodyRot ?? 0,
    groundY: pose.groundY,
  };
}

/**
 * Smoothly blend between two IK stickman poses using normalized `u` in `[0, 1]`.
 */
export function blendPoses(poseA, poseB, u, ease = 'power2.inOut') {
  if (!poseA) return clonePose(poseB);
  if (!poseB) return clonePose(poseA);
  const rawU = clamp(u, 0, 1);
  const k = typeof ease === 'function' ? ease(rawU) : parseEase(ease)(rawU);

  return {
    hip: lerpPt(poseA.hip, poseB.hip, k),
    shoulder: lerpPt(poseA.shoulder, poseB.shoulder, k),
    spineCtrl: lerpPt(poseA.spineCtrl, poseB.spineCtrl, k),
    head: lerpPt(poseA.head, poseB.head, k),
    legL: lerpLimb(poseA.legL, poseB.legL, k),
    legR: lerpLimb(poseA.legR, poseB.legR, k),
    armL: lerpLimb(poseA.armL, poseB.armL, k),
    armR: lerpLimb(poseA.armR, poseB.armR, k),
    squashX: lerp(poseA.squashX ?? 1, poseB.squashX ?? 1, k),
    squashY: lerp(poseA.squashY ?? 1, poseB.squashY ?? 1, k),
    bodyRot: lerp(poseA.bodyRot ?? 0, poseB.bodyRot ?? 0, k),
    groundY: poseB.groundY ?? poseA.groundY,
  };
}

/**
 * Offset head/spine subtly to look toward target `(tx, ty)` while preserving neck length.
 */
export function applyLookAt(pose, tx, ty, sm, strength = 0.65) {
  if (!pose || !Number.isFinite(tx) || !Number.isFinite(ty)) return pose;
  const s = clamp(strength, 0, 1);
  const neckVecX = pose.head.x - pose.shoulder.x;
  const neckVecY = pose.head.y - pose.shoulder.y;
  const neckDist = Math.hypot(neckVecX, neckVecY) || (sm?.dims?.headR ?? 22) * 1.35;

  const baseAngle = Math.atan2(neckVecY, neckVecX);
  const aimAngle = Math.atan2(ty - pose.shoulder.y, tx - pose.shoulder.x);
  // Blend neck angle softly toward aim direction biased upward
  let diff = aimAngle - baseAngle;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  const maxTilt = 0.42 * s;
  const finalAngle = baseAngle + clamp(diff * 0.35, -maxTilt, maxTilt);

  const next = clonePose(pose);
  next.head = {
    x: pose.shoulder.x + Math.cos(finalAngle) * neckDist,
    y: pose.shoulder.y + Math.sin(finalAngle) * neckDist,
  };
  return next;
}

function finalizePose(sm, body, limbs, extra = {}) {
  const pose = {
    ...body,
    ...limbs,
    squashX: extra.squashX ?? 1,
    squashY: extra.squashY ?? 1,
    bodyRot: extra.bodyRot ?? 0,
    groundY: sm.y,
  };
  sm.pose = pose;
  return pose;
}

function rotatePointAround(pt, origin, rad) {
  if (!rad) return { x: pt.x, y: pt.y };
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = pt.x - origin.x;
  const dy = pt.y - origin.y;
  return {
    x: origin.x + dx * c - dy * s,
    y: origin.y + dx * s + dy * c,
  };
}

function rotatePoseAroundHip(pose, rad) {
  if (!rad) return pose;
  const o = pose.hip;
  const rotLimb = (limb) => ({
    root: rotatePointAround(limb.root, o, rad),
    joint: rotatePointAround(limb.joint, o, rad),
    end: rotatePointAround(limb.end, o, rad),
    reached: limb.reached,
  });
  return {
    ...pose,
    shoulder: rotatePointAround(pose.shoulder, o, rad),
    spineCtrl: rotatePointAround(pose.spineCtrl, o, rad),
    head: rotatePointAround(pose.head, o, rad),
    legL: rotLimb(pose.legL),
    legR: rotLimb(pose.legR),
    armL: rotLimb(pose.armL),
    armR: rotLimb(pose.armR),
    bodyRot: rad,
  };
}

export const POSE_LIBRARY = Object.freeze([
  'idle',
  'walk',
  'jump',
  'pointAt',
  'push',
  'think',
  'run',
  'slide',
  'flip',
  'fall',
  'land',
  'sit',
  'climb',
  'wave',
  'shrug',
  'facepalm',
  'celebrate',
  'dance',
  'punch',
  'kick',
  'uppercut',
  'block',
  'dodge',
  'hitReact',
  'knockdown',
  'grab',
  'holdTwoHand',
]);

// --- LOCOMOTION POSES ---

export function poseRun(sm, t = 0, speed = 1, opts = {}) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const freq = opts.freq ?? 2.35;
  const ph = t * freq * TAU;
  const strideLen = 48 * clamp(Math.abs(speed), 0.5, 1.5) * s;
  const liftH = 34 * clamp(Math.abs(speed), 0.5, 1.4) * s;

  const flight = Math.abs(Math.sin(ph)) * 14 * s;
  const hip = { x: sm.x, y: sm.y - d.legStand * 0.89 - flight };
  const body = sm._buildUpperBody(hip, 0.34, -0.14);

  const footPos = (phase) => ({
    x: sm.x + Math.sin(phase) * strideLen * f,
    y: sm.y - Math.max(0, Math.cos(phase)) * liftH - Math.max(0, Math.sin(phase) * 6 * s),
  });

  const armSwing = 40 * s;
  const handPos = (phase, lift = 0) => ({
    x: body.shoulder.x + Math.sin(phase) * armSwing * f,
    y: hip.y - 4 * s - Math.max(0, Math.sin(phase)) * 24 * s + lift,
  });

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footR: footPos(ph),
    footL: footPos(ph + Math.PI),
    handL: handPos(ph, 2 * s),
    handR: handPos(ph + Math.PI, -2 * s),
  });

  return finalizePose(sm, body, limbs, {
    squashX: 0.96 + (1 - Math.abs(Math.sin(ph))) * 0.05,
    squashY: 1.04 - (1 - Math.abs(Math.sin(ph))) * 0.05,
  });
}

export function poseSlide(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const settle = p < 0.2 ? Math.sin((p / 0.2) * Math.PI * 0.5) : 1;

  const hip = { x: sm.x - f * 12 * s * settle, y: sm.y - d.legStand * (1 - 0.52 * settle) };
  const body = sm._buildUpperBody(hip, -0.45 * settle, 0.16 * settle);

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footR: { x: sm.x + f * 58 * s * settle, y: sm.y - 6 * s },
    footL: { x: sm.x - f * 26 * s * settle, y: sm.y },
    handL: { x: hip.x - f * 30 * s * settle, y: sm.y - 4 * s },
    handR: { x: body.shoulder.x + f * 28 * s, y: hip.y - 10 * s },
  });

  return finalizePose(sm, body, limbs, { squashX: 1.06, squashY: 0.94 });
}

export function poseFlip(sm, progress = 0.5, opts = {}) {
  const p = clamp(progress, 0, 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const spins = opts.spins ?? 1;
  const height = opts.height ?? 145;

  if (p < 0.16) {
    const u = Math.sin((p / 0.16) * Math.PI * 0.5);
    const hip = { x: sm.x, y: sm.y - d.legStand + 26 * s * u };
    const body = sm._buildUpperBody(hip, 0.32 * u, -0.1 * u);
    const limbs = sm._solveLimbs(hip, body.shoulder, {
      footL: { x: sm.x - f * 16 * s, y: sm.y },
      footR: { x: sm.x + f * 18 * s, y: sm.y },
      handL: { x: body.shoulder.x - f * 28 * s, y: hip.y + 8 * s },
      handR: { x: body.shoulder.x - f * 20 * s, y: hip.y + 10 * s },
    });
    return finalizePose(sm, body, limbs, { squashX: 1 + 0.12 * u, squashY: 1 - 0.12 * u });
  }

  if (p < 0.84) {
    const u = (p - 0.16) / 0.68;
    const arc = Math.sin(u * Math.PI);
    const hip = { x: sm.x, y: sm.y - d.legStand - height * s * arc };
    const body = sm._buildUpperBody(hip, 0.25, 0.08);
    const limbs = sm._solveLimbs(hip, body.shoulder, {
      footL: { x: hip.x + f * 16 * s, y: hip.y + 34 * s },
      footR: { x: hip.x + f * 24 * s, y: hip.y + 28 * s },
      handL: { x: body.shoulder.x + f * 18 * s, y: hip.y + 18 * s },
      handR: { x: body.shoulder.x + f * 24 * s, y: hip.y + 14 * s },
    });
    const basePose = finalizePose(sm, body, limbs, { squashX: 0.94, squashY: 1.07 });
    const rot = f * u * spins * TAU;
    const spun = rotatePoseAroundHip(basePose, rot);
    sm.pose = spun;
    return spun;
  }

  return poseLand(sm, (p - 0.84) / 0.16);
}

export function poseFall(sm, t = 0) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const flail = Math.sin(t * 14) * 16 * s;

  const hip = { x: sm.x, y: sm.y - d.legStand - 35 * s };
  const body = sm._buildUpperBody(hip, -0.18, -0.12);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 22 * s, y: hip.y + d.legStand * 0.9 - flail * 0.4 },
    footR: { x: sm.x + f * 24 * s, y: hip.y + d.legStand * 0.82 + flail * 0.4 },
    handL: { x: body.shoulder.x - f * 38 * s, y: body.shoulder.y - 26 * s + flail },
    handR: { x: body.shoulder.x + f * 36 * s, y: body.shoulder.y - 28 * s - flail },
  });
  return finalizePose(sm, body, limbs);
}

export function poseLand(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const env = Math.sin(p * Math.PI);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x, y: sm.y - d.legStand + 26 * s * env };
  const body = sm._buildUpperBody(hip, 0.26 * env, -0.08 * env);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * (14 + 12 * env) * s, y: sm.y },
    footR: { x: sm.x + f * (14 + 12 * env) * s, y: sm.y },
    handL: { x: body.shoulder.x - f * (18 + 16 * env) * s, y: hip.y + (8 + 10 * env) * s },
    handR: { x: body.shoulder.x + f * (20 + 18 * env) * s, y: hip.y + (6 + 10 * env) * s },
  });
  return finalizePose(sm, body, limbs, {
    squashX: 1 + 0.14 * env,
    squashY: 1 - 0.14 * env,
  });
}

export function poseSit(sm, t = 0) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const breath = Math.sin(t * 2.2) * 2 * s;

  const hip = { x: sm.x - f * 8 * s, y: sm.y - 12 * s + breath * 0.3 };
  const body = sm._buildUpperBody(hip, -0.08, 0.05);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x + f * 48 * s, y: sm.y },
    footR: { x: sm.x + f * 32 * s, y: sm.y },
    handL: { x: hip.x + f * 18 * s, y: hip.y - 14 * s },
    handR: { x: hip.x + f * 26 * s, y: hip.y - 10 * s },
  });
  return finalizePose(sm, body, limbs);
}

export function poseClimb(sm, t = 0, opts = {}) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const ph = t * (opts.freq ?? 1.8) * TAU;
  const hip = { x: sm.x, y: sm.y - d.legStand * 0.92 + Math.sin(ph * 2) * 4 * s };
  const body = sm._buildUpperBody(hip, 0.12, -0.15);

  const reachY = (phase) => body.shoulder.y - 36 * s + Math.sin(phase) * 26 * s;
  const footY = (phase) => sm.y - 14 * s + Math.sin(phase) * 22 * s;

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x + f * 14 * s, y: footY(ph) },
    footR: { x: sm.x + f * 16 * s, y: footY(ph + Math.PI) },
    handL: { x: body.shoulder.x + f * 24 * s, y: reachY(ph + Math.PI) },
    handR: { x: body.shoulder.x + f * 26 * s, y: reachY(ph) },
  });
  return finalizePose(sm, body, limbs);
}

// --- STORYTELLING & EXPRESSION POSES ---

export function poseWave(sm, t = 0) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const wag = Math.sin(t * 10) * 18 * s;

  const hip = { x: sm.x, y: sm.y - d.legStand };
  const body = sm._buildUpperBody(hip, -0.05, 0.08);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 15 * s, y: sm.y },
    footR: { x: sm.x + f * 15 * s, y: sm.y },
    handL: { x: body.shoulder.x - f * 18 * s, y: hip.y + 8 * s },
    handR: { x: body.shoulder.x + f * 34 * s + wag, y: body.head.y - 16 * s + Math.abs(wag) * 0.25 },
    elbowDirR: -f,
  });
  return finalizePose(sm, body, limbs);
}

export function poseShrug(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const env = Math.sin(clamp(p * 1.4, 0, 1) * Math.PI * 0.5) * (p > 0.8 ? (1 - p) / 0.2 : 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x, y: sm.y - d.legStand + 6 * s * env };
  const body = sm._buildUpperBody(hip, -0.06 * env, 0.14 * env);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 16 * s, y: sm.y },
    footR: { x: sm.x + f * 16 * s, y: sm.y },
    handL: { x: body.shoulder.x - f * 36 * s, y: body.shoulder.y + 6 * s - 16 * s * env },
    handR: { x: body.shoulder.x + f * 38 * s, y: body.shoulder.y + 6 * s - 16 * s * env },
  });
  return finalizePose(sm, body, limbs);
}

export function poseFacepalm(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const u = Math.min(1, p / 0.35) * (p > 0.85 ? (1 - p) / 0.15 : 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x, y: sm.y - d.legStand + 5 * s * u };
  const body = sm._buildUpperBody(hip, 0.10 * u, 0.22 * u);
  const palm = {
    x: lerp(body.shoulder.x + f * 20 * s, body.head.x + f * d.headR * 0.65, u),
    y: lerp(hip.y + 6 * s, body.head.y + 2 * s, u),
  };

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 14 * s, y: sm.y },
    footR: { x: sm.x + f * 14 * s, y: sm.y },
    handL: { x: body.shoulder.x - f * 16 * s, y: hip.y + 10 * s },
    handR: palm,
    elbowDirR: -f,
  });
  return finalizePose(sm, body, limbs);
}

export function poseCelebrate(sm, t = 0) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const hop = Math.abs(Math.sin(t * 7.5)) * 18 * s;

  const hip = { x: sm.x, y: sm.y - d.legStand - hop };
  const body = sm._buildUpperBody(hip, -0.06, -0.10);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 18 * s, y: sm.y - hop * 0.8 },
    footR: { x: sm.x + f * 18 * s, y: sm.y - hop * 0.8 },
    handL: { x: body.shoulder.x - f * 28 * s, y: body.head.y - 34 * s },
    handR: { x: body.shoulder.x + f * 32 * s, y: body.head.y - 36 * s },
    elbowDirL: f,
    elbowDirR: -f,
  });
  return finalizePose(sm, body, limbs, {
    squashX: hop > 10 ? 0.95 : 1.03,
    squashY: hop > 10 ? 1.05 : 0.97,
  });
}

export function poseDance(sm, t = 0, opts = {}) {
  const bpm = opts.bpm ?? 120;
  const bps = bpm / 60;
  const beatPh = t * bps * Math.PI;
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const dip = Math.pow(Math.abs(Math.sin(beatPh)), 2) * 14 * s;
  const sway = Math.sin(beatPh * 0.5) * 14 * s;
  const hip = { x: sm.x + sway * 0.45, y: sm.y - d.legStand + dip };
  const body = sm._buildUpperBody(hip, Math.sin(beatPh * 0.5) * 0.16, Math.sin(beatPh) * 0.10);

  const armRUp = Math.sin(beatPh) > 0;
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 20 * s, y: sm.y - (armRUp ? 6 * s : 0) },
    footR: { x: sm.x + f * 22 * s, y: sm.y - (!armRUp ? 6 * s : 0) },
    handL: {
      x: body.shoulder.x - f * 30 * s + sway * 0.5,
      y: body.shoulder.y + (armRUp ? 12 * s : -30 * s),
    },
    handR: {
      x: body.shoulder.x + f * 32 * s + sway * 0.5,
      y: body.shoulder.y + (armRUp ? -32 * s : 12 * s),
    },
  });
  return finalizePose(sm, body, limbs, {
    squashX: 1 + (dip / (14 * s)) * 0.08,
    squashY: 1 - (dip / (14 * s)) * 0.08,
  });
}

// --- ACTION & COMBAT POSES ---

export function posePunch(sm, progress = 0.5, opts = {}) {
  const p = clamp(progress, 0, 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const armLen = d.upperArm + d.forearm;
  const yOff = (opts.targetYOffset ?? 0) * s;

  let ext = 0;
  let lean = 0.1;
  if (p < 0.28) {
    const u = p / 0.28;
    ext = -0.35 * Math.sin(u * Math.PI * 0.5);
    lean = -0.18 * u;
  } else if (p < 0.46) {
    const u = (p - 0.28) / 0.18;
    ext = lerp(-0.35, 1.0, Math.sin(u * Math.PI * 0.5));
    lean = lerp(-0.18, 0.36, u);
  } else {
    const u = (p - 0.46) / 0.54;
    ext = lerp(1.0, 0.05, u * u);
    lean = lerp(0.36, 0.08, u);
  }

  const hip = { x: sm.x + f * Math.max(0, ext) * 12 * s, y: sm.y - d.legStand * 0.93 };
  const body = sm._buildUpperBody(hip, lean, -0.06);
  const handTarget = {
    x: body.shoulder.x + f * ext * armLen * 0.98,
    y: body.shoulder.y + yOff - 4 * s,
  };

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 26 * s, y: sm.y },
    footR: { x: sm.x + f * 26 * s, y: sm.y },
    handL: { x: body.shoulder.x - f * 18 * s, y: body.shoulder.y + 10 * s },
    handR: handTarget,
  });
  return finalizePose(sm, body, limbs);
}

export function poseKick(sm, progress = 0.5, opts = {}) {
  const p = clamp(progress, 0, 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const kickHeight = opts.height ?? 1.15;

  let ext = 0;
  if (p < 0.24) {
    ext = -0.2 * (p / 0.24);
  } else if (p < 0.46) {
    ext = lerp(-0.2, 1.0, Math.sin(((p - 0.24) / 0.22) * Math.PI * 0.5));
  } else {
    ext = lerp(1.0, 0, (p - 0.46) / 0.54);
  }

  const hip = { x: sm.x - f * 8 * s * Math.max(0, ext), y: sm.y - d.legStand * 0.95 };
  const body = sm._buildUpperBody(hip, -0.34 * Math.max(0, ext), 0.1 * Math.max(0, ext));
  const legReach = (d.thigh + d.shin) * 0.97;
  const kickFoot = ext >= 0
    ? { x: hip.x + f * legReach * ext, y: hip.y - 28 * s * kickHeight * ext }
    : { x: hip.x + f * 16 * s, y: sm.y - 26 * s };

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 12 * s, y: sm.y },
    footR: kickFoot,
    handL: { x: body.shoulder.x - f * 24 * s, y: body.shoulder.y - 12 * s },
    handR: { x: body.shoulder.x + f * 22 * s, y: body.shoulder.y + 8 * s },
  });
  return finalizePose(sm, body, limbs);
}

export function poseUppercut(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const armLen = d.upperArm + d.forearm;

  let lift = 0;
  let dip = 0;
  if (p < 0.26) {
    dip = Math.sin((p / 0.26) * Math.PI * 0.5);
  } else if (p < 0.50) {
    const u = (p - 0.26) / 0.24;
    lift = Math.sin(u * Math.PI * 0.5);
    dip = 1 - lift;
  } else {
    lift = 1 - (p - 0.50) / 0.50;
  }

  const hop = lift * 20 * s;
  const hip = { x: sm.x + f * lift * 10 * s, y: sm.y - d.legStand + dip * 22 * s - hop };
  const body = sm._buildUpperBody(hip, 0.25 * dip + 0.12 * lift, -0.1 * lift);

  const fist = {
    x: body.shoulder.x + f * (14 + 34 * lift) * s,
    y: lerp(hip.y + 14 * s, body.head.y - armLen * 0.68, lift),
  };

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 20 * s, y: sm.y - hop * 0.7 },
    footR: { x: sm.x + f * 22 * s, y: sm.y - hop * 0.9 },
    handL: { x: body.shoulder.x - f * 20 * s, y: body.shoulder.y + 10 * s },
    handR: fist,
  });
  return finalizePose(sm, body, limbs, {
    squashX: lift > 0.5 ? 0.93 : 1 + 0.08 * dip,
    squashY: lift > 0.5 ? 1.07 : 1 - 0.08 * dip,
  });
}

export function poseBlock(sm, t = 0) {
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;
  const brace = Math.sin(t * 6) * 1.5 * s;

  const hip = { x: sm.x - f * 6 * s, y: sm.y - d.legStand * 0.90 + brace };
  const body = sm._buildUpperBody(hip, 0.14, 0.08);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 26 * s, y: sm.y },
    footR: { x: sm.x + f * 20 * s, y: sm.y },
    handL: { x: body.shoulder.x + f * 24 * s, y: body.head.y - 6 * s },
    handR: { x: body.shoulder.x + f * 28 * s, y: body.shoulder.y - 14 * s },
  });
  return finalizePose(sm, body, limbs);
}

export function poseDodge(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const env = Math.sin(p * Math.PI);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x - f * 22 * s * env, y: sm.y - d.legStand + 16 * s * env };
  const body = sm._buildUpperBody(hip, -0.58 * env, 0.15 * env);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 22 * s, y: sm.y },
    footR: { x: sm.x + f * 18 * s, y: sm.y },
    handL: { x: body.shoulder.x - f * 28 * s, y: body.shoulder.y - 12 * s },
    handR: { x: body.shoulder.x + f * 24 * s, y: body.shoulder.y + 12 * s },
  });
  return finalizePose(sm, body, limbs);
}

export function poseHitReact(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const env = p < 0.25 ? Math.sin((p / 0.25) * Math.PI * 0.5) : Math.max(0, 1 - (p - 0.25) / 0.75);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x - f * 16 * s * env, y: sm.y - d.legStand + 8 * s * env };
  const body = sm._buildUpperBody(hip, -0.45 * env, -0.25 * env);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 24 * s, y: sm.y },
    footR: { x: sm.x + f * 12 * s, y: sm.y - 12 * s * env },
    handL: { x: body.shoulder.x - f * 32 * s, y: body.shoulder.y - 20 * s * env },
    handR: { x: body.shoulder.x + f * 28 * s, y: body.shoulder.y - 28 * s * env },
  });
  return finalizePose(sm, body, limbs, { squashX: 0.94, squashY: 1.06 });
}

export function poseKnockdown(sm, progress = 0.5) {
  const p = clamp(progress, 0, 1);
  const u = Math.sin(clamp(p / 0.65, 0, 1) * Math.PI * 0.5);
  const d = sm.dims;
  const s = sm.scale;
  const f = sm.facing >= 0 ? 1 : -1;

  const arc = p < 0.65 ? Math.sin((p / 0.65) * Math.PI) * 32 * s : 0;
  const hip = { x: sm.x - f * 24 * s * u, y: lerp(sm.y - d.legStand, sm.y - 10 * s, u) - arc };
  const body = sm._buildUpperBody(hip, -0.3, -0.1);
  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: hip.x + f * 52 * s, y: sm.y },
    footR: { x: hip.x + f * 44 * s, y: sm.y - 8 * s * (1 - u) },
    handL: { x: body.shoulder.x - f * 24 * s, y: body.shoulder.y + 18 * s },
    handR: { x: body.shoulder.x + f * 20 * s, y: body.shoulder.y - 12 * s },
  });
  const basePose = finalizePose(sm, body, limbs);
  const spun = rotatePoseAroundHip(basePose, -f * 1.48 * u);
  sm.pose = spun;
  return spun;
}

export function poseGrab(sm, tx, ty) {
  return poseHoldTwoHand(sm, tx, ty, { spread: 14 });
}

export function poseHoldTwoHand(sm, tx, ty, opts = {}) {
  const d = sm.dims;
  const s = sm.scale;
  const targetX = tx ?? sm.x + sm.facing * 42 * s;
  const targetY = ty ?? sm.y - d.legStand - 24 * s;
  if (Math.abs(targetX - sm.x) > 4) sm.facing = targetX >= sm.x ? 1 : -1;
  const f = sm.facing >= 0 ? 1 : -1;

  const hip = { x: sm.x, y: sm.y - d.legStand * 0.96 };
  const body = sm._buildUpperBody(hip, 0.12, 0.04);
  const spread = (opts.spread ?? 18) * s;
  const tilt = opts.angle ?? -0.25 * f;
  const dx = Math.cos(tilt) * spread * 0.5;
  const dy = Math.sin(tilt) * spread * 0.5;

  const limbs = sm._solveLimbs(hip, body.shoulder, {
    footL: { x: sm.x - f * 18 * s, y: sm.y },
    footR: { x: sm.x + f * 20 * s, y: sm.y },
    handL: { x: targetX - dx, y: targetY - dy },
    handR: { x: targetX + dx, y: targetY + dy },
  });
  return finalizePose(sm, body, limbs);
}

/**
 * Evaluate any pose name from `POSE_LIBRARY` deterministically for `(sm, localT, duration, opts)`.
 */
export function evalPose(sm, action = 'idle', localT = 0, duration = 1, opts = {}) {
  const dur = Math.max(1e-4, Number(duration) || 1);
  const progress = clamp(localT / dur, 0, 1);

  switch (action) {
    case 'idle': return sm.idle(localT);
    case 'walk': return sm.walk(localT, opts.stride ?? 1, opts);
    case 'jump': return sm.jump(progress);
    case 'pointAt': return sm.pointAt(opts.tx ?? sm.x + sm.facing * 90, opts.ty ?? sm.y - 90);
    case 'push': return sm.push(localT, opts.lean ?? 0.38);
    case 'think': return sm.think(localT);
    case 'run': return poseRun(sm, localT, opts.speed ?? 1, opts);
    case 'slide': return poseSlide(sm, progress);
    case 'flip': return poseFlip(sm, progress, opts);
    case 'fall': return poseFall(sm, localT);
    case 'land': return poseLand(sm, progress);
    case 'sit': return poseSit(sm, localT);
    case 'climb': return poseClimb(sm, localT, opts);
    case 'wave': return poseWave(sm, localT);
    case 'shrug': return poseShrug(sm, progress);
    case 'facepalm': return poseFacepalm(sm, progress);
    case 'celebrate': return poseCelebrate(sm, localT);
    case 'dance': return poseDance(sm, localT, opts);
    case 'punch': return posePunch(sm, progress, opts);
    case 'kick': return poseKick(sm, progress, opts);
    case 'uppercut': return poseUppercut(sm, progress);
    case 'block': return poseBlock(sm, localT);
    case 'dodge': return poseDodge(sm, progress);
    case 'hitReact': return poseHitReact(sm, progress);
    case 'knockdown': return poseKnockdown(sm, progress);
    case 'grab': return poseGrab(sm, opts.tx, opts.ty);
    case 'holdTwoHand': return poseHoldTwoHand(sm, opts.tx, opts.ty, opts);
    default: return sm.idle(localT);
  }
}

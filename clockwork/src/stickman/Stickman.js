/**
 * Clockwork Stickman Rig: 2-bone analytical IK + Alan-Becker / Median silhouette
 * + procedural motion cycles + deterministic foot contact extractor.
 */

import { drawBentLimb, drawTaperedLimb, dimHexColor, drawGroundShadow } from './brush.js';
import {
  applyLookAt,
  blendPoses,
  poseBlock,
  poseCelebrate,
  poseClimb,
  poseDance,
  poseDodge,
  poseFacepalm,
  poseFall,
  poseFlip,
  poseGrab,
  poseHitReact,
  poseHoldTwoHand,
  poseKick,
  poseKnockdown,
  poseLand,
  posePunch,
  poseRun,
  poseShrug,
  poseSit,
  poseSlide,
  poseUppercut,
  poseWave,
} from './poses.js';
import { drawProp, drawScarf } from './props.js';

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, u) => a + (b - a) * u;

/**
 * Analytical 2-bone inverse kinematics solver (NaN-proof).
 */
export function solveIK2Bone(root, target, L1, L2, bendDir = 1) {
  const dx = target.x - root.x;
  const dy = target.y - root.y;
  const rawDist = Math.hypot(dx, dy);

  const minR = Math.abs(L1 - L2) + 1e-4;
  const maxR = L1 + L2 - 1e-4;
  const d = clamp(rawDist, minR, maxR);

  const dir = rawDist > 1e-5 ? Math.atan2(dy, dx) : Math.PI / 2;
  const cosA = clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1);
  const angleA = Math.acos(cosA);
  const bend = bendDir >= 0 ? 1 : -1;

  const jointAngle = dir + bend * angleA;
  const joint = {
    x: root.x + Math.cos(jointAngle) * L1,
    y: root.y + Math.sin(jointAngle) * L1,
  };

  const reached = rawDist <= L1 + L2;
  const end = reached
    ? { x: target.x, y: target.y }
    : {
        x: root.x + Math.cos(dir) * (L1 + L2),
        y: root.y + Math.sin(dir) * (L1 + L2),
      };

  return { root: { x: root.x, y: root.y }, joint, end, reached };
}

export const STICKMAN_PROFILES = Object.freeze({
  white: {
    color: '#f8fafc',
    solidHead: true,
    headStroke: 0,
  },
  orange: {
    color: '#fc6c00',
    solidHead: false,
    headStroke: 6.5,
  },
  blue: {
    color: '#60a5fa',
    solidHead: false,
    headStroke: 6.5,
  },
  red: {
    color: '#f87171',
    solidHead: true,
    headStroke: 0,
  },
  green: {
    color: '#4ade80',
    solidHead: false,
    headStroke: 6.5,
  },
  gold: {
    color: '#fbbf24',
    solidHead: true,
    headStroke: 0,
  },
  cyan: {
    color: '#22d3ee',
    solidHead: false,
    headStroke: 6.5,
  },
});

export class Stickman {
  /**
   * `(x, y)` is the ground contact anchor beneath the stickman's pelvis.
   */
  constructor(opts = {}) {
    this.x = opts.x ?? 960;
    this.y = opts.y ?? 720;
    this.scale = opts.scale ?? 1;
    this.facing = opts.facing ?? 1;
    this.profile = opts.profile ?? 'white';
    this.color = opts.color ?? null;
    this.opacity = opts.opacity ?? 1;
    this.round = opts.round ?? 0.55;

    // Proportions in unscaled px
    this.headR = opts.headR ?? 22;
    this.torsoLen = opts.torsoLen ?? 62;
    this.upperArm = opts.upperArm ?? 34;
    this.forearm = opts.forearm ?? 32;
    this.thigh = opts.thigh ?? 42;
    this.shin = opts.shin ?? 40;

    this.torsoWidth = opts.torsoWidth ?? 8.5;
    this.legWidth = opts.legWidth ?? 7.5;
    this.armWidth = opts.armWidth ?? 6.5;

    // Suite v2 opt-in visual enhancements (preserve exact v1 defaults)
    this.backLimbDim = opts.backLimbDim ?? 1.0;
    this.groundShadow = opts.groundShadow ?? false;
    this.taper = opts.taper ?? false;
    this.scarf = opts.scarf ?? null;
    this.prop = opts.prop ?? null;

    this.pose = null;
    this.idle(0);
  }

  get dims() {
    const s = this.scale;
    return {
      headR: this.headR * s,
      torsoLen: this.torsoLen * s,
      upperArm: this.upperArm * s,
      forearm: this.forearm * s,
      thigh: this.thigh * s,
      shin: this.shin * s,
      legStand: (this.thigh + this.shin) * 0.94 * s,
    };
  }

  _buildUpperBody(hip, leanRad, headTiltRad = 0) {
    const d = this.dims;
    const f = this.facing >= 0 ? 1 : -1;
    const spineAng = -Math.PI / 2 + leanRad * f;
    const shoulder = {
      x: hip.x + Math.cos(spineAng) * d.torsoLen,
      y: hip.y + Math.sin(spineAng) * d.torsoLen,
    };
    const spineCtrl = {
      x: (hip.x + shoulder.x) * 0.5 - f * Math.sin(leanRad) * d.torsoLen * 0.16,
      y: (hip.y + shoulder.y) * 0.5,
    };
    const neckLen = d.headR * 0.35;
    const headAng = spineAng + headTiltRad * f;
    const head = {
      x: shoulder.x + Math.cos(headAng) * (neckLen + d.headR),
      y: shoulder.y + Math.sin(headAng) * (neckLen + d.headR),
    };
    return { hip, shoulder, spineCtrl, head };
  }

  _solveLimbs(hip, shoulder, targets) {
    const d = this.dims;
    const f = this.facing >= 0 ? 1 : -1;
    // Knee bends forward (+facing), elbow bends backward (-facing)
    const kneeBend = -f;
    const elbowBend = f;

    const legL = solveIK2Bone(hip, targets.footL, d.thigh, d.shin, targets.kneeDirL ?? kneeBend);
    const legR = solveIK2Bone(hip, targets.footR, d.thigh, d.shin, targets.kneeDirR ?? kneeBend);
    const armL = solveIK2Bone(shoulder, targets.handL, d.upperArm, d.forearm, targets.elbowDirL ?? elbowBend);
    const armR = solveIK2Bone(shoulder, targets.handR, d.upperArm, d.forearm, targets.elbowDirR ?? elbowBend);

    return { legL, legR, armL, armR };
  }

  idle(t = 0) {
    const d = this.dims;
    const s = this.scale;
    const f = this.facing >= 0 ? 1 : -1;
    const breath = Math.sin(t * 2.4) * 2.5 * s;
    const sway = Math.sin(t * 1.2) * 2.0 * s;

    const hip = { x: this.x + sway, y: this.y - d.legStand + breath * 0.35 };
    const body = this._buildUpperBody(hip, 0.03 + Math.sin(t * 1.2) * 0.015);
    const stanceW = 14 * s;

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footL: { x: this.x - f * stanceW, y: this.y },
      footR: { x: this.x + f * stanceW, y: this.y },
      handL: { x: body.shoulder.x - f * 18 * s, y: hip.y + 8 * s + breath * 0.5 },
      handR: { x: body.shoulder.x + f * 20 * s, y: hip.y + 6 * s + breath * 0.5 },
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  walk(t = 0, stride = 1, opts = {}) {
    const d = this.dims;
    const s = this.scale;
    const f = this.facing >= 0 ? 1 : -1;
    const freq = opts.freq ?? 1.4;
    const ph = t * freq * TAU;
    const strideLen = 34 * stride * s;
    const liftH = 18 * Math.min(1.3, Math.abs(stride)) * s;

    const bob = Math.abs(Math.sin(ph)) * 6.5 * s;
    const hip = { x: this.x, y: this.y - d.legStand * 0.96 - bob };
    const lean = 0.14 * clamp(Math.abs(stride), 0, 1.3);
    const body = this._buildUpperBody(hip, lean, -0.05);

    const footPos = (phase) => {
      const fx = Math.sin(phase) * strideLen * f;
      const fy = Math.max(0, Math.cos(phase)) * liftH;
      return { x: this.x + fx, y: this.y - fy };
    };

    const armSwing = 28 * Math.min(1.2, Math.abs(stride)) * s;
    const handPos = (phase, sideOffset) => ({
      x: body.shoulder.x + Math.sin(phase) * armSwing * f + sideOffset * s,
      y: hip.y + 4 * s - Math.abs(Math.sin(phase)) * 8 * s,
    });

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footR: footPos(ph),
      footL: footPos(ph + Math.PI),
      handL: handPos(ph, -2 * f),
      handR: handPos(ph + Math.PI, 2 * f),
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  jump(progress = 0.5) {
    const p = clamp(progress, 0, 1);
    const d = this.dims;
    const s = this.scale;
    const f = this.facing >= 0 ? 1 : -1;

    let hipY = this.y - d.legStand;
    let lean = 0.1;
    let footLiftL = 0, footLiftR = 0;
    let footSpread = 14 * s;
    let handRaise = 0;

    if (p < 0.2) {
      // Anticipation crouch
      const u = Math.sin((p / 0.2) * Math.PI * 0.5);
      hipY += 22 * s * u;
      lean = 0.28 * u;
      handRaise = -18 * s * u;
    } else if (p < 0.8) {
      // Airborne parabolic arc + knee tuck at apex
      const u = (p - 0.2) / 0.6;
      const arc = Math.sin(u * Math.PI);
      hipY -= 95 * s * arc;
      lean = lerp(0.24, -0.08, u);
      footLiftL = 95 * s * arc + 22 * s * arc;
      footLiftR = 95 * s * arc + 12 * s * arc;
      footSpread = 18 * s;
      handRaise = 44 * s * arc;
    } else {
      // Landing absorb
      const u = Math.sin(((p - 0.8) / 0.2) * Math.PI);
      hipY += 18 * s * u;
      lean = 0.22 * u;
      handRaise = -10 * s * u;
    }

    const hip = { x: this.x, y: hipY };
    const body = this._buildUpperBody(hip, lean, -0.08);

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footL: { x: this.x - f * footSpread, y: this.y - footLiftL },
      footR: { x: this.x + f * footSpread, y: this.y - footLiftR },
      handL: { x: body.shoulder.x - f * 22 * s, y: hip.y - handRaise },
      handR: { x: body.shoulder.x + f * 24 * s, y: hip.y - handRaise * 1.1 },
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  pointAt(tx, ty) {
    const d = this.dims;
    const s = this.scale;
    const dirX = tx - this.x;
    if (Math.abs(dirX) > 4) this.facing = dirX >= 0 ? 1 : -1;
    const f = this.facing;

    const hip = { x: this.x, y: this.y - d.legStand };
    const body = this._buildUpperBody(hip, 0.08, 0.04);

    const ang = Math.atan2(ty - body.shoulder.y, tx - body.shoulder.x);
    const reach = Math.min(Math.hypot(tx - body.shoulder.x, ty - body.shoulder.y), (d.upperArm + d.forearm) * 0.98);
    const targetHand = {
      x: body.shoulder.x + Math.cos(ang) * reach,
      y: body.shoulder.y + Math.sin(ang) * reach,
    };

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footL: { x: this.x - f * 16 * s, y: this.y },
      footR: { x: this.x + f * 18 * s, y: this.y },
      handL: { x: body.shoulder.x - f * 16 * s, y: hip.y + 8 * s },
      handR: targetHand,
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  push(t = 0, lean = 0.38) {
    const d = this.dims;
    const s = this.scale;
    const f = this.facing >= 0 ? 1 : -1;
    const effort = Math.sin(t * 7.5) * 2.5 * s;

    const hip = { x: this.x - f * 8 * s, y: this.y - d.legStand * 0.91 + effort * 0.4 };
    const body = this._buildUpperBody(hip, lean, 0.05);

    const pushTarget = {
      x: body.shoulder.x + f * (d.upperArm + d.forearm) * 0.9,
      y: body.shoulder.y + 4 * s + effort * 0.3,
    };

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footL: { x: this.x - f * 32 * s, y: this.y },
      footR: { x: this.x + f * 16 * s, y: this.y },
      handL: { x: pushTarget.x - f * 4 * s, y: pushTarget.y + 5 * s },
      handR: pushTarget,
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  think(t = 0) {
    const d = this.dims;
    const s = this.scale;
    const f = this.facing >= 0 ? 1 : -1;
    const nod = Math.sin(t * 1.6) * 0.05;

    const hip = { x: this.x, y: this.y - d.legStand };
    const body = this._buildUpperBody(hip, -0.04, 0.14 + nod);

    const chin = {
      x: body.head.x + f * d.headR * 0.38,
      y: body.head.y + d.headR * 0.88,
    };

    const limbs = this._solveLimbs(hip, body.shoulder, {
      footL: { x: this.x - f * 14 * s, y: this.y },
      footR: { x: this.x + f * 14 * s, y: this.y },
      handL: { x: body.shoulder.x - f * 14 * s, y: hip.y + 10 * s },
      handR: chin,
      elbowDirR: -f,
    });

    this.pose = { ...body, ...limbs };
    return this.pose;
  }


  // Suite v2 pose library bindings
  run(t = 0, speed = 1, opts = {}) { return poseRun(this, t, speed, opts); }
  slide(progress = 0.5) { return poseSlide(this, progress); }
  flip(progress = 0.5, opts = {}) { return poseFlip(this, progress, opts); }
  fall(t = 0) { return poseFall(this, t); }
  land(progress = 0.5) { return poseLand(this, progress); }
  sit(t = 0) { return poseSit(this, t); }
  climb(t = 0, opts = {}) { return poseClimb(this, t, opts); }
  wave(t = 0) { return poseWave(this, t); }
  shrug(progress = 0.5) { return poseShrug(this, progress); }
  facepalm(progress = 0.5) { return poseFacepalm(this, progress); }
  celebrate(t = 0) { return poseCelebrate(this, t); }
  dance(t = 0, opts = {}) { return poseDance(this, t, opts); }
  punch(progress = 0.5, opts = {}) { return posePunch(this, progress, opts); }
  kick(progress = 0.5, opts = {}) { return poseKick(this, progress, opts); }
  uppercut(progress = 0.5) { return poseUppercut(this, progress); }
  block(t = 0) { return poseBlock(this, t); }
  dodge(progress = 0.5) { return poseDodge(this, progress); }
  hitReact(progress = 0.5) { return poseHitReact(this, progress); }
  knockdown(progress = 0.5) { return poseKnockdown(this, progress); }
  grab(tx, ty) { return poseGrab(this, tx, ty); }
  holdTwoHand(tx, ty, opts = {}) { return poseHoldTwoHand(this, tx, ty, opts); }

  lookAt(tx, ty, strength = 0.65) {
    this.pose = applyLookAt(this.pose, tx, ty, this, strength);
    return this.pose;
  }

  blendTo(targetPose, u, ease = 'power2.inOut') {
    this.pose = blendPoses(this.pose, targetPose, u, ease);
    return this.pose;
  }

  /**
   * Compute exact deterministic footstep timestamps in `[tStart, tEnd]`
   * aligned to `walk(t, stride)` half-cycle strikes (`sin(t * freq * 2pi) === 0`).
   */
  getFootContactEvents(tStart, tEnd, stride = 1, opts = {}) {
    const freq = opts.freq ?? 1.4;
    const halfPeriod = 0.5 / freq;
    const startIdx = Math.ceil((tStart + 1e-6) / halfPeriod);
    const endIdx = Math.floor((tEnd + 1e-6) / halfPeriod);
    const events = [];

    for (let k = startIdx; k <= endIdx; k++) {
      const t = Number((k * halfPeriod).toFixed(4));
      if (t >= tStart && t <= tEnd) {
        events.push({
          t,
          foot: k % 2 === 0 ? 'R' : 'L',
          strength: clamp(Math.abs(stride), 0.4, 1.3),
        });
      }
    }
    return events;
  }

  draw(ctx, pose = this.pose, opts = {}) {
    const p = pose ?? this.pose;
    if (!p || this.opacity <= 0) return;

    const prof = STICKMAN_PROFILES[this.profile] ?? STICKMAN_PROFILES.white;
    const color = this.color ?? prof.color;
    const backColor = this.backLimbDim < 0.999 ? dimHexColor(color, this.backLimbDim) : color;
    const s = this.scale;
    const d = this.dims;

    // Optional floor shadow computed from foot clearance above groundY
    const useShadow = opts.groundShadow ?? this.groundShadow;
    if (useShadow) {
      const groundY = p.groundY ?? this.y;
      const lowestFootY = Math.max(p.legL.end.y, p.legR.end.y);
      const elev = Math.max(0, groundY - lowestFootY);
      const shadowX = p.hip?.x ?? this.x;
      drawGroundShadow(ctx, shadowX, groundY + 2, 34 * s, 7 * s, {
        elevation: elev,
        alpha: 0.36 * clamp(this.opacity, 0, 1),
      });
    }

    ctx.save();
    ctx.globalAlpha *= clamp(this.opacity, 0, 1);

    const sx = p.squashX ?? 1;
    const sy = p.squashY ?? 1;
    if (Math.abs(sx - 1) > 1e-3 || Math.abs(sy - 1) > 1e-3) {
      const pivotX = p.hip?.x ?? this.x;
      const pivotY = p.groundY ?? this.y;
      ctx.translate(pivotX, pivotY);
      ctx.scale(sx, sy);
      ctx.translate(-pivotX, -pivotY);
    }

    const useTaper = opts.taper ?? this.taper;
    const limbFn = useTaper ? drawTaperedLimb : drawBentLimb;
    const drawLeg = (leg, col) => limbFn(ctx, leg.root, leg.joint, leg.end, {
      color: col,
      lineWidth: this.legWidth * s,
      startWidth: this.legWidth * s * 1.06,
      endWidth: this.legWidth * s * 0.72,
      round: this.round,
    });
    const drawArm = (arm, col) => limbFn(ctx, arm.root, arm.joint, arm.end, {
      color: col,
      lineWidth: this.armWidth * s,
      startWidth: this.armWidth * s * 1.04,
      endWidth: this.armWidth * s * 0.70,
      round: this.round,
    });

    // Optional scarf trailing behind torso
    const scarfCfg = opts.scarf ?? this.scarf;
    if (scarfCfg) {
      drawScarf(ctx, p, opts.time ?? 0, {
        ...(typeof scarfCfg === 'object' ? scarfCfg : { color: scarfCfg }),
        facing: this.facing,
        vx: opts.vx ?? 0,
        vy: opts.vy ?? 0,
      });
    }

    // Back limbs
    drawLeg(p.legL, backColor);
    drawArm(p.armL, backColor);

    // Curved spine
    ctx.strokeStyle = color;
    ctx.lineWidth = this.torsoWidth * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(p.hip.x, p.hip.y);
    ctx.quadraticCurveTo(p.spineCtrl.x, p.spineCtrl.y, p.shoulder.x, p.shoulder.y);
    ctx.stroke();

    // Active prop held in hand/twoHand/head (drawn between torso and front hand)
    const propCfg = opts.prop ?? this.prop;
    if (propCfg) {
      drawProp(ctx, propCfg, p, s, this.facing);
    }

    // Front limbs
    drawLeg(p.legR, color);
    drawArm(p.armR, color);

    // Head (solid matte circle or hollow ring per profile)
    ctx.beginPath();
    ctx.arc(p.head.x, p.head.y, d.headR, 0, TAU);
    if (prof.solidHead) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = (prof.headStroke || 6.5) * s;
      ctx.stroke();
    }

    ctx.restore();
  }
}

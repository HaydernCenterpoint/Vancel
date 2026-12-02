import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import {
  FONT_MATH,
  FONT_MONO,
  FONT_SANS,
  drawTyped,
  glyph,
  strikeThrough,
} from '../src/effects/text.js';
import {
  drawArc,
  drawArrow,
  drawChapterCard,
  drawCircle,
  drawDimensionBracket,
  drawLine,
  drawPolygon,
  drawSpotlight,
} from '../src/mobject/Shapes.js';
import { project3D } from '../src/mobject/Cube3D.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { blendPoses } from '../src/stickman/poses.js';
import { clamp, lerp, smoothstep } from '../src/utils/math.js';
import { TIMING, findWordTime } from './pi-median-en-timing.js';

export const meta = {
  id: 'pi-median-en',
  title: 'Median Style — The True Nature of Pi (English + Subtitles)',
  duration: TIMING.duration,
  fps: 60,
  voiceover: 'assets/vo/pi-median-en-vo.wav',
  ambient: { key: 'D', db: -23, seed: 314159 },
};

// Authentic @median-lab Obsidian palette tokens
const M = {
  chalk: '#ebebeb',
  dim: '#949494',
  muted: '#525252',
  ghost: '#262626',
  blue: '#6b8cae',
  gold: '#d4b46a',
  red: '#c96b6b',
  white: '#f8fafc',
};

function polygonVertices(cx, cy, r, sides, circumscribed = false) {
  const pts = [];
  const rad = circumscribed ? r / Math.cos(Math.PI / sides) : r;
  const rotOffset = -Math.PI / 2 + (circumscribed ? Math.PI / sides : 0);
  for (let i = 0; i < sides; i++) {
    const a = rotOffset + (i / sides) * Math.PI * 2;
    pts.push({
      x: cx + Math.cos(a) * rad,
      y: cy + Math.sin(a) * rad,
    });
  }
  return pts;
}

function drawRefuteCross(ctx, cx, cy, halfSize, p, color = M.red) {
  if (p <= 0.01) return;
  const p1 = clamp(p * 2, 0, 1);
  const p2 = clamp((p - 0.35) / 0.65, 0, 1);
  drawLine(ctx, cx - halfSize, cy - halfSize, cx + halfSize, cy + halfSize, {
    progress: p1,
    stroke: color,
    lineWidth: 3.5,
  });
  drawLine(ctx, cx + halfSize, cy - halfSize, cx - halfSize, cy + halfSize, {
    progress: p2,
    stroke: color,
    lineWidth: 3.5,
  });
}

function drawProjectedLoop(ctx, pts3D, projOpts, opts = {}) {
  if (!pts3D.length) return;
  const pts2D = pts3D.map((v) => project3D(v, projOpts));
  ctx.save();
  ctx.strokeStyle = opts.stroke ?? M.chalk;
  ctx.lineWidth = opts.lineWidth ?? 1.8;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.beginPath();
  ctx.moveTo(pts2D[0].x, pts2D[0].y);
  for (let i = 1; i < pts2D.length; i++) {
    ctx.lineTo(pts2D[i].x, pts2D[i].y);
  }
  if (opts.closed) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function draw3DSphereManifold(ctx, cx, cy, R, yaw, pitch, focusAlpha = 1, showHighlight = true) {
  const projOpts = { cx, cy, yaw, pitch, scale: R, fov: 0 };
  ctx.save();
  ctx.globalAlpha *= focusAlpha;

  // Outer silhouette halo
  drawCircle(ctx, cx, cy, R, { stroke: 'rgba(235,235,235,0.28)', lineWidth: 1.4 });

  // Faint latitude & longitude wireframes
  const steps = 40;
  for (const latDeg of [-45, 0, 45]) {
    const phi = (latDeg * Math.PI) / 180;
    const rr = Math.cos(phi);
    const yy = Math.sin(phi);
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      pts.push([Math.cos(th) * rr, yy, Math.sin(th) * rr]);
    }
    drawProjectedLoop(ctx, pts, projOpts, { stroke: '#4d4d4d', lineWidth: 1.15, closed: true });
  }
  for (let k = 0; k < 4; k++) {
    const az = (k / 4) * Math.PI;
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      pts.push([Math.cos(th) * Math.cos(az), Math.sin(th), Math.cos(th) * Math.sin(az)]);
    }
    drawProjectedLoop(ctx, pts, projOpts, { stroke: '#454545', lineWidth: 1.15, closed: true });
  }

  // Highlighted polar circle (phi = +42 deg) & geodesic arc over north pole
  if (showHighlight) {
    const capAngle = 0.72; // radians from north pole
    const ringY = Math.cos(capAngle);
    const ringR = Math.sin(capAngle);
    const ringPts = [];
    for (let i = 0; i <= steps; i++) {
      const th = (i / steps) * Math.PI * 2;
      ringPts.push([Math.cos(th) * ringR, ringY, Math.sin(th) * ringR]);
    }
    drawProjectedLoop(ctx, ringPts, projOpts, { stroke: M.blue, lineWidth: 2.8, closed: true });

    const diamArc = [];
    for (let i = 0; i <= 24; i++) {
      const u = lerp(-capAngle, capAngle, i / 24);
      diamArc.push([Math.sin(u), Math.cos(u), 0]);
    }
    drawProjectedLoop(ctx, diamArc, projOpts, { stroke: M.chalk, lineWidth: 2.2, closed: false });
  }

  ctx.restore();
}

function draw3DFlatPlaneManifold(ctx, cx, cy, R, yaw, pitch, focusAlpha = 1) {
  const projOpts = { cx, cy, yaw, pitch, scale: R * 0.86, fov: 0 };
  ctx.save();
  ctx.globalAlpha *= focusAlpha;

  for (let g = -3; g <= 3; g++) {
    const u = g / 3;
    drawProjectedLoop(ctx, [[-1.05, 0, u], [1.05, 0, u]], projOpts, { stroke: '#484848', lineWidth: 1.15 });
    drawProjectedLoop(ctx, [[u, 0, -1.05], [u, 0, 1.05]], projOpts, { stroke: '#484848', lineWidth: 1.15 });
  }

  const circlePts = [];
  for (let i = 0; i <= 48; i++) {
    const th = (i / 48) * Math.PI * 2;
    circlePts.push([Math.cos(th) * 0.72, 0, Math.sin(th) * 0.72]);
  }
  drawProjectedLoop(ctx, circlePts, projOpts, { stroke: M.chalk, lineWidth: 2.8, closed: true });
  drawProjectedLoop(ctx, [[-0.72, 0, 0], [0.72, 0, 0]], projOpts, { stroke: M.blue, lineWidth: 2.2 });

  ctx.restore();
}

function draw3DSaddleManifold(ctx, cx, cy, R, yaw, pitch, focusAlpha = 1) {
  const projOpts = { cx, cy, yaw, pitch, scale: R * 0.84, fov: 0 };
  ctx.save();
  ctx.globalAlpha *= focusAlpha;

  const gridN = 6;
  const segs = 22;
  const zSaddle = (x, z) => 0.42 * (x * x - z * z);

  for (let g = -gridN / 2; g <= gridN / 2; g++) {
    const v = (g / (gridN / 2)) * 1.0;
    const lineA = [];
    const lineB = [];
    for (let i = 0; i <= segs; i++) {
      const u = -1 + (2 * i) / segs;
      lineA.push([u, zSaddle(u, v), v]);
      lineB.push([v, zSaddle(v, u), u]);
    }
    drawProjectedLoop(ctx, lineA, projOpts, { stroke: '#4c4c4c', lineWidth: 1.15 });
    drawProjectedLoop(ctx, lineB, projOpts, { stroke: '#4c4c4c', lineWidth: 1.15 });
  }

  const ringPts = [];
  for (let i = 0; i <= 48; i++) {
    const th = (i / 48) * Math.PI * 2;
    const x = Math.cos(th) * 0.72;
    const z = Math.sin(th) * 0.72;
    ringPts.push([x, zSaddle(x, z), z]);
  }
  drawProjectedLoop(ctx, ringPts, projOpts, { stroke: M.gold, lineWidth: 2.8, closed: true });

  const diamPts = [];
  for (let i = 0; i <= 24; i++) {
    const x = -0.72 + (1.44 * i) / 24;
    diamPts.push([x, zSaddle(x, 0), 0]);
  }
  drawProjectedLoop(ctx, diamPts, projOpts, { stroke: M.chalk, lineWidth: 2.2 });

  ctx.restore();
}

export default function piMedianEn(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const S = TIMING.scenes;

  // Locate exact word anchors from synthesized voiceover
  const H = 's01-hook';
  const tHookThree = findWordTime(H, 'Three', 0, 1.7);
  const tHookCirc = findWordTime(H, 'circumference', 0, 5.2);
  const tHookDiv = findWordTime(H, 'divided', 0, 7.6);
  const tHookActually = findWordTime(H, 'actually', 0, 11.4);
  const tHookMeasure = findWordTime(H, 'measure', 0, 15.0);
  const tHookAppear = findWordTime(H, 'appear', 0, 20.5);

  const O = 's02-origin';
  const tOrigTwo = findWordTime(O, 'two', 0, 6.4);
  const tOrigFour = findWordTime(O, 'four', 1, 7.2);
  const tOrigVoted = findWordTime(O, 'voted', 0, 10.6);
  const tOrigSqIn = findWordTime(O, 'square', 0, 13.8);
  const tOrigSqOut = findWordTime(O, 'square', 1, 16.0);
  const tOrigRope = findWordTime(O, 'rope', 0, 18.8);

  const A = 's03-archimedes';
  const tArchIntro = findWordTime(A, 'Archimedes', 0, 2.2);
  const tArchPoly = findWordTime(A, 'polygons', 0, 7.6);
  const tArch6 = findWordTime(A, 'six', 0, 12.2);
  const tArch12 = findWordTime(A, 'twelve', 0, 13.0);
  const tArch24 = findWordTime(A, 'twenty', 0, 14.0);
  const tArch48 = findWordTime(A, 'forty', 0, 15.2);
  const tArch96 = findWordTime(A, 'ninety', 0, 16.6);
  const tArchLocked = findWordTime(A, 'locked', 0, 19.6);
  const tArchLimit = findWordTime(A, 'limit', 0, 27.5);

  const R = 's04-rotation';
  const tRotNotCircle = findWordTime(R, 'circles', 1, 4.4);
  const tRotFocus = findWordTime(R, 'rotation', 0, 6.2);
  const tRotDegrees = findWordTime(R, 'degrees', 0, 8.8);
  const tRotRadians = findWordTime(R, 'radians', 0, 12.0);
  const tRotHalf = findWordTime(R, 'half', 0, 14.2);
  const tRotWave = findWordTime(R, 'wave', 0, 18.0);
  const tRotPendulum = findWordTime(R, 'pendulum', 0, 20.8);
  const tRotSound = findWordTime(R, 'sound', 0, 22.8);
  const tRotAC = findWordTime(R, 'alternating', 0, 24.8);

  const C = 's05-curved';
  const tCurvFlat = findWordTime(C, 'flat', 0, 4.5);
  const tCurvSphere = findWordTime(C, 'sphere', 0, 7.5);
  const tCurvBelow = findWordTime(C, 'below', 0, 12.0);
  const tCurvSaddle = findWordTime(C, 'saddle', 0, 14.5);
  const tCurvAbove = findWordTime(C, 'above', 0, 18.0);
  const tCurvEuclid = findWordTime(C, 'Euclidean', 0, 25.0);

  const Y = 's06-synthesis';
  const tSyn1 = findWordTime(Y, 'Circumference', 0, 2.5);
  const tSyn2 = findWordTime(Y, 'Archimedes', 0, 5.2);
  const tSyn3 = findWordTime(Y, 'Radians', 0, 7.4);
  const tSyn4 = findWordTime(Y, 'curved', 0, 9.6);
  const tSynFinale = findWordTime(Y, 'Next', 0, 13.0);
  const tSynCloser = findWordTime(Y, 'closer', 0, 16.5);

  const st = {
    // Stickman global presenter (strictly pure matte-white, zero accessories)
    stickAlpha: 0,
    stickX: 155,
    stickPoseMode: 0, // 0=walk, 1=think, 2=shrug, 3=point, 4=idle-gaze

    // Act 0: s01-hook
    a0Alpha: 1,
    heroPiAlpha: 0.14,
    heroPiY: 465,
    heroPiScale: 1,
    digitsChars: 0,
    hookCircleP: 0,
    hookDiamP: 0,
    hookUnrollP: 0,
    hookRatioAlpha: 0,
    hookMeasureStrike: 0,
    hookEssenceFocus: 0,

    // Act 1: s02-origin
    a1CardAlpha: 0,
    a1CardP: 0,
    a1Alpha: 0,
    refuteTwoAlpha: 0,
    refuteFourAlpha: 0,
    refuteCrossP: 0,
    trapCircleP: 0,
    trapInSqP: 0,
    trapOutSqP: 0,
    trapEqAlpha: 0,
    ropeNoteAlpha: 0,

    // Act 2: s03-archimedes
    a2CardAlpha: 0,
    a2CardP: 0,
    a2Alpha: 0,
    archBadgeAlpha: 0,
    archCircleP: 0,
    archPolyRevealP: 0,
    polyStage: 0, // 0..4 => 6, 12, 24, 48, 96
    archLimitFocus: 0,

    // Act 3: s04-rotation
    a3CardAlpha: 0,
    a3CardP: 0,
    a3Alpha: 0,
    rotTitleStrike: 0,
    rotFocusAlpha: 0,
    rotCircleP: 0,
    rotRadArcP: 0, // 0..1 => 1 rad, then extends to pi rad
    rotSpinP: 0,
    pendulumLit: 0,
    soundLit: 0,
    acLit: 0,

    // Act 4: s05-curved
    a4CardAlpha: 0,
    a4CardP: 0,
    a4Alpha: 0,
    focusPlane: 0.9,
    focusSphere: 0.22,
    focusSaddle: 0.22,
    curvedFooterAlpha: 0,

    // Act 5: s06-synthesis
    a5Alpha: 0,
    synActiveRow: -1,
    synRowReveal: 0,
    synListFade: 1,
    finaleAlpha: 0,
  };

  const stick = new Stickman({
    x: 155,
    y: 835,
    scale: 0.88,
    facing: 1,
    profile: 'white',
    groundShadow: false,
    taper: true,
  });

  // =========================================================================
  // ACT 0: s01-hook (0s -> 24.99s) — Cold Open, Circle Unroll, Measurement vs Essence
  // =========================================================================
  tl.to(st, { heroPiAlpha: 1, duration: 0.85, ease: 'power3.out' }, 0.12);
  sfx(tl, 'chime', 0.22, { note: 'D4', volume: 0.36, seed: 101 });

  tl.to(st, { stickAlpha: 1, duration: 0.45, ease: 'power2.out' }, 0.65);
  tl.to(st, { stickX: 245, duration: 1.45, ease: 'power2.out' }, 0.65);
  for (const ev of stick.getFootContactEvents(0, 1.35, 1.0)) {
    sfx(tl, 'step', 0.65 + ev.t, { volume: 0.30 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }
  tl.set(st, { stickPoseMode: 1 }, 2.15);

  const digitsStr = '3.1415926535...';
  for (let i = 1; i <= digitsStr.length; i++) {
    const dt = tHookThree + (i - 1) * 0.11;
    tl.set(st, { digitsChars: i }, dt);
    if (i % 3 === 1) sfx(tl, 'tick', dt, { volume: 0.28, pitch: 820 + i * 28, seed: i });
  }

  tl.to(st, { heroPiY: 165, heroPiScale: 0.50, duration: 0.85, ease: 'power3.inOut' }, tHookCirc - 0.15);
  tl.to(st, { hookCircleP: 1, duration: 0.90, ease: 'power2.out' }, tHookCirc);
  sfx(tl, 'draw-stroke', tHookCirc, { dur: 0.85, volume: 0.42, seed: 102 });

  tl.to(st, { hookDiamP: 1, duration: 0.60, ease: 'power2.out' }, tHookCirc + 0.95);
  tl.to(st, { hookUnrollP: 1, duration: 1.55, ease: 'power3.inOut' }, tHookDiv - 0.10);
  geoCue(tl, {
    interaction: 'sliding',
    material: 'glass',
    preset: 'musical',
    force: 0.48,
    size: 0.34,
    duration: 1.25,
    position: { x: 0.3, y: 0, z: 0 },
  }, tHookDiv);

  tl.to(st, { hookRatioAlpha: 1, duration: 0.55, ease: 'power2.out' }, tHookDiv + 1.25);
  sfx(tl, 'chime', tHookDiv + 1.30, { note: 'A4', volume: 0.38, seed: 103 });

  tl.to(st, { hookMeasureStrike: 1, duration: 0.42, ease: 'power2.out' }, tHookMeasure - 0.05);
  sfx(tl, 'strike-slash', tHookMeasure - 0.05, { volume: 0.45, seed: 104 });

  tl.to(st, { hookEssenceFocus: 1, duration: 0.65, ease: 'power2.out' }, tHookActually - 0.05);
  tl.set(st, { stickPoseMode: 3 }, tHookAppear - 0.2);

  // Fade out Act 0 cleanly just as PART 1 begins
  const s1Start = S['s02-origin'].start;
  tl.to(st, { a0Alpha: 0, stickAlpha: 0, duration: 0.50, ease: 'power2.out' }, s1Start - 0.20);

  // =========================================================================
  // ACT 1: s02-origin (24.99s -> 49.74s) — Why Not 2 or 4? + Trapped Between Squares
  // =========================================================================
  tl.to(st, { a1CardAlpha: 1, a1CardP: 1, duration: 0.85, ease: 'power3.out' }, s1Start + 0.10);
  sfx(tl, 'chord-reveal', s1Start + 0.25, { note: 'D3', volume: 0.42, seed: 201 });
  tl.to(st, { a1CardAlpha: 0, duration: 0.55, ease: 'power2.out' }, s1Start + S['s02-origin'].leadIn - 0.45);

  tl.to(st, { a1Alpha: 1, stickAlpha: 1, duration: 0.55, ease: 'power2.out' }, s1Start + S['s02-origin'].leadIn - 0.15);
  tl.set(st, { stickPoseMode: 2 }, tOrigTwo - 0.35);

  tl.to(st, { refuteTwoAlpha: 1, duration: 0.32, ease: 'back.out(1.6)' }, tOrigTwo - 0.05);
  sfx(tl, 'pop-soft', tOrigTwo - 0.05, { volume: 0.46, seed: 202 });
  tl.to(st, { refuteFourAlpha: 1, duration: 0.32, ease: 'back.out(1.6)' }, tOrigFour - 0.05);
  sfx(tl, 'pop-soft', tOrigFour - 0.05, { volume: 0.46, seed: 203 });

  tl.to(st, { refuteCrossP: 1, duration: 0.42, ease: 'power2.out' }, tOrigVoted);
  sfx(tl, 'strike-slash', tOrigVoted, { volume: 0.48, seed: 204 });

  tl.to(st, { trapCircleP: 1, duration: 0.85, ease: 'power2.out' }, tOrigSqIn - 0.85);
  sfx(tl, 'draw-stroke', tOrigSqIn - 0.85, { dur: 0.78, volume: 0.42, seed: 205 });

  tl.set(st, { stickPoseMode: 3 }, tOrigSqIn - 0.15);
  tl.to(st, { trapInSqP: 1, duration: 0.80, ease: 'power2.out' }, tOrigSqIn);
  geoCue(tl, { interaction: 'collision', material: 'wood', preset: 'musical', force: 0.45, size: 0.4, pitch: 293.66, position: { x: -1, y: 0, z: 0 } }, tOrigSqIn + 0.15);

  tl.to(st, { trapOutSqP: 1, duration: 0.80, ease: 'power2.out' }, tOrigSqOut);
  geoCue(tl, { interaction: 'collision', material: 'glass', preset: 'musical', force: 0.48, size: 0.36, pitch: 440.0, position: { x: 1, y: 0, z: 0 } }, tOrigSqOut + 0.15);

  tl.to(st, { trapEqAlpha: 1, duration: 0.55, ease: 'power2.out' }, tOrigSqOut + 0.65);
  sfx(tl, 'chime', tOrigSqOut + 0.70, { note: 'F4', volume: 0.36, seed: 206 });

  tl.to(st, { ropeNoteAlpha: 1, duration: 0.50, ease: 'power2.out' }, tOrigRope);

  const s2Start = S['s03-archimedes'].start;
  tl.to(st, { a1Alpha: 0, stickAlpha: 0, duration: 0.50, ease: 'power2.out' }, s2Start - 0.25);

  // =========================================================================
  // ACT 2: s03-archimedes (49.74s -> 86.78s) — Polygons N = 6 -> 12 -> 24 -> 48 -> 96
  // =========================================================================
  tl.to(st, { a2CardAlpha: 1, a2CardP: 1, duration: 0.85, ease: 'power3.out' }, s2Start + 0.10);
  sfx(tl, 'chord-reveal', s2Start + 0.25, { note: 'D3', volume: 0.42, seed: 301 });
  tl.to(st, { a2CardAlpha: 0, duration: 0.55, ease: 'power2.out' }, s2Start + S['s03-archimedes'].leadIn - 0.45);

  tl.to(st, { a2Alpha: 1, stickAlpha: 1, duration: 0.55, ease: 'power2.out' }, s2Start + S['s03-archimedes'].leadIn - 0.15);
  tl.set(st, { stickPoseMode: 1 }, s2Start + S['s03-archimedes'].leadIn);

  tl.to(st, { archBadgeAlpha: 1, duration: 0.55, ease: 'power2.out' }, tArchIntro);
  sfx(tl, 'pop-soft', tArchIntro, { volume: 0.38, seed: 302 });

  tl.to(st, { archCircleP: 1, duration: 1.05, ease: 'power2.out' }, tArchIntro + 0.35);
  sfx(tl, 'draw-stroke', tArchIntro + 0.35, { dur: 0.85, volume: 0.40, seed: 303 });

  tl.to(st, { archPolyRevealP: 1, duration: 0.85, ease: 'power2.out' }, tArchPoly - 0.15);
  tl.set(st, { stickPoseMode: 3 }, tArch6 - 0.35);

  const stageSchedule = [
    { val: 0, at: tArch6, pitch: 293.66, pan: -1.5 },   // D4, N=6
    { val: 1, at: tArch12, pitch: 349.23, pan: -0.75 }, // F4, N=12
    { val: 2, at: tArch24, pitch: 392.00, pan: 0.0 },   // G4, N=24
    { val: 3, at: tArch48, pitch: 440.00, pan: 0.75 },  // A4, N=48
    { val: 4, at: tArch96, pitch: 587.33, pan: 1.5 },   // D5, N=96
  ];
  for (let i = 0; i < stageSchedule.length; i++) {
    const stg = stageSchedule[i];
    if (i > 0) {
      tl.to(st, { polyStage: stg.val, duration: 0.48, ease: 'power2.inOut' }, stg.at);
    }
    sfx(tl, 'tick', stg.at, { volume: 0.46, seed: 310 + i });
    geoCue(tl, {
      interaction: 'collision',
      material: i === 4 ? 'glass' : 'crystal',
      preset: 'musical',
      force: 0.44 + i * 0.05,
      size: 0.32 - i * 0.02,
      pitch: stg.pitch,
      position: { x: stg.pan, y: 0, z: 0 },
    }, stg.at + 0.02);
  }

  sfx(tl, 'chime', tArchLocked + 0.35, { note: 'A4', volume: 0.42, seed: 320 });

  tl.to(st, { archLimitFocus: 1, duration: 0.85, ease: 'power3.out' }, tArchLimit - 0.10);
  sfx(tl, 'chord-reveal', tArchLimit, { note: 'F3', volume: 0.42, seed: 321 });

  const s3Start = S['s04-rotation'].start;
  tl.to(st, { a2Alpha: 0, stickAlpha: 0, duration: 0.50, ease: 'power2.out' }, s3Start - 0.25);

  // =========================================================================
  // ACT 3: s04-rotation (86.78s -> 118.03s) — Circles -> Rotation (Radians) -> Sine Helix
  // =========================================================================
  tl.to(st, { a3CardAlpha: 1, a3CardP: 1, duration: 0.85, ease: 'power3.out' }, s3Start + 0.10);
  sfx(tl, 'chord-reveal', s3Start + 0.25, { note: 'D3', volume: 0.42, seed: 401 });
  tl.to(st, { a3CardAlpha: 0, duration: 0.55, ease: 'power2.out' }, s3Start + S['s04-rotation'].leadIn - 0.45);

  tl.to(st, { a3Alpha: 1, stickAlpha: 1, duration: 0.55, ease: 'power2.out' }, s3Start + S['s04-rotation'].leadIn - 0.15);
  tl.set(st, { stickPoseMode: 1 }, s3Start + S['s04-rotation'].leadIn);

  tl.to(st, { rotCircleP: 1, duration: 0.90, ease: 'power2.out' }, s3Start + S['s04-rotation'].leadIn);
  sfx(tl, 'draw-stroke', s3Start + S['s04-rotation'].leadIn, { dur: 0.80, volume: 0.36, seed: 402 });

  tl.to(st, { rotTitleStrike: 1, duration: 0.42, ease: 'power2.out' }, tRotNotCircle - 0.05);
  sfx(tl, 'strike-slash', tRotNotCircle - 0.05, { volume: 0.46, seed: 403 });

  tl.to(st, { rotFocusAlpha: 1, duration: 0.55, ease: 'power2.out' }, tRotFocus - 0.05);
  sfx(tl, 'chime', tRotFocus, { note: 'D5', volume: 0.38, seed: 404 });

  tl.to(st, { rotRadArcP: 0.45, duration: 0.70, ease: 'power2.out' }, tRotRadians - 0.10);
  tl.to(st, { rotRadArcP: 1.0, duration: 0.95, ease: 'power3.inOut' }, tRotHalf - 0.05);
  geoCue(tl, { interaction: 'sliding', material: 'glass', preset: 'musical', force: 0.42, size: 0.3, duration: 0.85 }, tRotHalf);

  tl.set(st, { stickPoseMode: 3 }, tRotWave - 0.25);
  tl.to(st, { rotSpinP: 1, duration: 10.5, ease: 'linear' }, tRotWave - 0.35);

  tl.to(st, { pendulumLit: 1, duration: 0.45, ease: 'power2.out' }, tRotPendulum - 0.05);
  sfx(tl, 'chime', tRotPendulum, { note: 'D5', volume: 0.40, pan: -0.45, seed: 410 });

  tl.to(st, { soundLit: 1, duration: 0.45, ease: 'power2.out' }, tRotSound - 0.05);
  sfx(tl, 'chime', tRotSound, { note: 'F5', volume: 0.40, pan: 0.0, seed: 411 });

  tl.to(st, { acLit: 1, duration: 0.45, ease: 'power2.out' }, tRotAC - 0.05);
  sfx(tl, 'chime', tRotAC, { note: 'A5', volume: 0.40, pan: 0.45, seed: 412 });

  const s4Start = S['s05-curved'].start;
  tl.to(st, { a3Alpha: 0, stickAlpha: 0, duration: 0.50, ease: 'power2.out' }, s4Start - 0.25);

  // =========================================================================
  // ACT 4: s05-curved (118.03s -> 149.18s) — 3D Manifolds: Sphere vs Flat vs Saddle
  // =========================================================================
  tl.to(st, { a4CardAlpha: 1, a4CardP: 1, duration: 0.85, ease: 'power3.out' }, s4Start + 0.10);
  sfx(tl, 'chord-reveal', s4Start + 0.25, { note: 'D3', volume: 0.42, seed: 501 });
  tl.to(st, { a4CardAlpha: 0, duration: 0.55, ease: 'power2.out' }, s4Start + S['s05-curved'].leadIn - 0.45);

  // Keep stickAlpha = 0 during full-width 3D triptych so zero overlap occurs
  tl.to(st, { a4Alpha: 1, duration: 0.65, ease: 'power2.out' }, s4Start + S['s05-curved'].leadIn - 0.10);
  tl.to(st, { focusPlane: 1.0, focusSphere: 0.25, focusSaddle: 0.25, duration: 0.55, ease: 'power2.out' }, tCurvFlat - 0.10);

  tl.to(st, { focusPlane: 0.26, focusSphere: 1.0, focusSaddle: 0.24, duration: 0.55, ease: 'power2.out' }, tCurvSphere - 0.10);
  geoCue(tl, { interaction: 'collision', material: 'glass', preset: 'musical', force: 0.48, size: 0.38, pitch: 293.66, position: { x: -2.2, y: 0, z: 0 } }, tCurvSphere);
  sfx(tl, 'pop-soft', tCurvBelow, { volume: 0.36, pan: -0.45, seed: 502 });

  tl.to(st, { focusPlane: 0.26, focusSphere: 0.34, focusSaddle: 1.0, duration: 0.55, ease: 'power2.out' }, tCurvSaddle - 0.10);
  geoCue(tl, { interaction: 'collision', material: 'metal', preset: 'musical', force: 0.44, size: 0.34, pitch: 440.0, position: { x: 2.2, y: 0, z: 0 } }, tCurvSaddle);
  sfx(tl, 'pop-soft', tCurvAbove, { volume: 0.36, pan: 0.45, seed: 503 });

  tl.to(st, { focusPlane: 1.0, focusSphere: 0.85, focusSaddle: 0.85, curvedFooterAlpha: 1, duration: 0.70, ease: 'power2.out' }, tCurvEuclid - 0.30);
  sfx(tl, 'chord-reveal', tCurvEuclid - 0.10, { note: 'A3', volume: 0.38, seed: 504 });

  const s5Start = S['s06-synthesis'].start;
  tl.to(st, { a4Alpha: 0, duration: 0.55, ease: 'power2.out' }, s5Start - 0.25);

  // =========================================================================
  // ACT 5: s06-synthesis (149.18s -> 174.83s) — 4-Layer Synthesis + 3D Sphere Outro
  // =========================================================================
  tl.to(st, { a5Alpha: 1, duration: 0.65, ease: 'power2.out' }, s5Start + 0.15);
  tl.to(st, { synRowReveal: 1, duration: 0.70, ease: 'power2.out' }, s5Start + 0.40);

  [
    [0, tSyn1, 'D4'],
    [1, tSyn2, 'F4'],
    [2, tSyn3, 'G4'],
    [3, tSyn4, 'A4'],
  ].forEach(([idx, at, note], k) => {
    tl.set(st, { synActiveRow: idx }, at - 0.05);
    sfx(tl, 'chime', at, { note, volume: 0.36, seed: 601 + k });
  });

  tl.to(st, { synListFade: 0, duration: 0.65, ease: 'power2.out' }, tSynFinale - 0.30);
  tl.to(st, { finaleAlpha: 1, stickAlpha: 1, duration: 0.85, ease: 'power3.out' }, tSynFinale + 0.15);
  tl.set(st, { stickPoseMode: 4 }, tSynFinale + 0.15);
  sfx(tl, 'chord-reveal', tSynCloser, { note: 'D3', volume: 0.42, seed: 610 });

  player.bindTimeline(tl, t0);

  // =========================================================================
  // Word-Synced Frameless English Subtitles (Safe Zone Bottom Y >= 948)
  // =========================================================================
  player.add(new SubtitleLayer({
    segments: TIMING.subtitles,
    fade: 0.14,
    fontSize: 32,
    font: `600 32px ${FONT_SANS}`,
    color: '#f2f2f2',
    highlightColor: M.gold,
    shadow: true,
    maxWidth: 0.76,
    bottomOffset: 62,
    lineHeight: 1.32,
    wordHighlight: true,
    zIndex: 100,
  }));

  // =========================================================================
  // Deterministic Render Layer
  // =========================================================================
  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;
      if (lt < 0 || lt > meta.duration) return;

      // Subtle breathing obsidian vignette focal shift
      drawSpotlight(ctx, 960, 460, 620, 420, 'rgba(255,255,255,0.03)', 1);

      // ----- ACT 0: Hook & Unrolling Circle -----
      if (st.a0Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a0Alpha;

        if (st.heroPiAlpha > 0.01) {
          drawSpotlight(ctx, 960, st.heroPiY, 220 * st.heroPiScale, 150 * st.heroPiScale, M.chalk, 0.07 * st.heroPiAlpha);
          glyph(ctx, 'π', 960, st.heroPiY, {
            size: 132 * st.heroPiScale,
            weight: 600,
            family: FONT_MATH,
            color: M.chalk,
            align: 'center',
            baseline: 'middle',
            alpha: st.heroPiAlpha,
          });
        }

        if (st.digitsChars > 0 && st.heroPiScale > 0.65) {
          drawTyped(ctx, digitsStr, 960, 565, {
            chars: st.digitsChars,
            size: 36,
            weight: 500,
            family: FONT_MONO,
            color: M.dim,
            align: 'center',
            centerFull: true,
            showCursor: false,
            alpha: clamp((st.heroPiScale - 0.65) / 0.35, 0, 1),
          });
        }

        if (st.hookCircleP > 0.005) {
          const r = 95;
          const C = 2 * Math.PI * r; // ~596.9 px
          const x0 = 665;
          const cy = 430;
          const floorY = cy + r;
          const rollX = x0 + st.hookUnrollP * C;

          // Ghost reference circle at rollX as rim peels off
          if (st.hookUnrollP > 0.01) {
            drawCircle(ctx, rollX, cy, r, { stroke: M.ghost, lineWidth: 1.5 });
            const spokeAng = Math.PI / 2 + st.hookUnrollP * Math.PI * 2;
            drawLine(ctx, rollX, cy, rollX + Math.cos(spokeAng) * r, cy + Math.sin(spokeAng) * r, {
              stroke: 'rgba(235,235,235,0.22)',
              lineWidth: 1.4,
            });
          }

          // Remaining curved rim
          if (1 - st.hookUnrollP > 0.01) {
            const remSweep = (1 - st.hookUnrollP) * Math.PI * 2;
            drawArc(ctx, rollX, cy, r, Math.PI / 2, Math.PI / 2 + remSweep, {
              progress: st.hookCircleP,
              stroke: M.chalk,
              lineWidth: 3.0,
            });
          }

          // Center dot
          drawCircle(ctx, rollX, cy, 4, { fill: M.chalk, stroke: null, alpha: st.hookCircleP });

          // Diameter across wheel
          if (st.hookDiamP > 0.005 && st.hookUnrollP < 0.85) {
            drawLine(ctx, rollX - r, cy, rollX + r, cy, {
              progress: st.hookDiamP,
              stroke: M.blue,
              lineWidth: 2.2,
              alpha: 1 - st.hookUnrollP * 0.9,
            });
            glyph(ctx, 'd', rollX + 12, cy - 16, {
              size: 22,
              family: FONT_MATH,
              color: M.blue,
              alpha: st.hookDiamP * (1 - st.hookUnrollP),
            });
          }

          // Unrolled circumference segment along ground line
          if (st.hookUnrollP > 0.01) {
            drawLine(ctx, x0, floorY, rollX, floorY, {
              stroke: M.gold,
              lineWidth: 3.6,
            });
            if (st.hookUnrollP > 0.25) {
              glyph(ctx, 'C  =  3.14159... × d', x0 + (st.hookUnrollP * C) * 0.5, floorY - 26, {
                size: 22,
                weight: 600,
                family: FONT_MONO,
                color: M.gold,
                align: 'center',
                alpha: smoothstep(0.25, 0.75, st.hookUnrollP),
              });
            }

            // 1d, 2d, 3d + 0.14159... comparison ticks directly below
            const tickY = floorY + 34;
            const dLen = r * 2;
            drawLine(ctx, x0, tickY, x0 + Math.min(rollX - x0, 3 * dLen), tickY, {
              stroke: M.blue,
              lineWidth: 2.2,
            });
            for (let k = 0; k <= 3; k++) {
              const tx = x0 + k * dLen;
              if (tx <= rollX + 4) {
                drawLine(ctx, tx, tickY - 7, tx, tickY + 7, { stroke: M.blue, lineWidth: 2.0 });
                if (k < 3 && rollX >= tx + dLen * 0.5) {
                  glyph(ctx, 'd', tx + dLen * 0.5, tickY + 24, {
                    size: 19,
                    family: FONT_MATH,
                    color: M.blue,
                    align: 'center',
                  });
                }
              }
            }
            if (st.hookUnrollP > 0.94) {
              drawLine(ctx, x0 + 3 * dLen, tickY, x0 + C, tickY, { stroke: M.gold, lineWidth: 2.5 });
              glyph(ctx, '+ 0.14159...', x0 + 3 * dLen + 10, tickY + 24, {
                size: 17,
                family: FONT_MONO,
                color: M.gold,
                align: 'left',
              });
            }
          }
        }

        if (st.hookRatioAlpha > 0.01) {
          const ry = 638;
          glyph(ctx, 'C / d  =  π', 960, ry, {
            size: 56,
            weight: 600,
            family: FONT_MATH,
            color: M.chalk,
            align: 'center',
            baseline: 'middle',
            alpha: st.hookRatioAlpha,
          });

          const mLabelAlpha = st.hookRatioAlpha * (1 - 0.65 * st.hookMeasureStrike);
          glyph(ctx, 'HOW TO MEASURE π', 960, ry + 70, {
            size: 18,
            weight: 600,
            family: FONT_SANS,
            color: M.dim,
            align: 'center',
            baseline: 'middle',
            alpha: mLabelAlpha,
          });
          if (st.hookMeasureStrike > 0.01) {
            strikeThrough(ctx, 855, ry + 70, 210, st.hookMeasureStrike, {
              color: M.red,
              lineWidth: 2.8,
            });
          }

          if (st.hookEssenceFocus > 0.01) {
            drawSpotlight(ctx, 960, ry + 126, 260, 42, M.gold, 0.11 * st.hookEssenceFocus);
            glyph(ctx, 'WHAT π ACTUALLY IS', 960, ry + 126, {
              size: 24,
              weight: 700,
              family: FONT_SANS,
              color: M.gold,
              align: 'center',
              baseline: 'middle',
              alpha: st.hookEssenceFocus,
            });
          }
        }
        ctx.restore();
      }

      // ----- CHAPTER CARD 1 -----
      if (st.a1CardAlpha > 0.005) {
        drawChapterCard(ctx, 'PART 1', 'Where Does This Number Come From?', st.a1CardP, {
          alpha: st.a1CardAlpha,
          watermark: '?',
        });
      }

      // ----- ACT 1: Why Not 2 or 4? + Square Trap -----
      if (st.a1Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a1Alpha;

        const hasTrap = st.trapCircleP > 0.05;
        const leftShift = smoothstep(0, 1, st.trapCircleP);
        const eqX = lerp(960, 620, leftShift);
        const eqY = lerp(310, 440, leftShift);

        glyph(ctx, 'π = 3.14159... ?', eqX, eqY, {
          size: lerp(64, 44, leftShift),
          weight: 600,
          family: FONT_MATH,
          color: M.chalk,
          align: 'center',
          baseline: 'middle',
        });

        const candY = eqY + 125;
        const candDim = 1 - 0.72 * st.refuteCrossP;
        if (st.refuteTwoAlpha > 0.01) {
          const tx = eqX - 110;
          glyph(ctx, '2', tx, candY, {
            size: 62,
            weight: 700,
            family: FONT_MONO,
            color: M.dim,
            align: 'center',
            baseline: 'middle',
            alpha: st.refuteTwoAlpha * candDim,
          });
          drawRefuteCross(ctx, tx, candY, 26, st.refuteCrossP);
        }
        if (st.refuteFourAlpha > 0.01) {
          const fx = eqX + 110;
          glyph(ctx, '4', fx, candY, {
            size: 62,
            weight: 700,
            family: FONT_MONO,
            color: M.dim,
            align: 'center',
            baseline: 'middle',
            alpha: st.refuteFourAlpha * candDim,
          });
          drawRefuteCross(ctx, fx, candY, 26, st.refuteCrossP);
        }

        if (st.refuteCrossP > 0.3) {
          glyph(ctx, 'FORCED BY FLAT GEOMETRY', eqX, candY + 95, {
            size: 18,
            weight: 600,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            alpha: smoothstep(0.3, 1.0, st.refuteCrossP),
          });
        }

        if (hasTrap) {
          const tcx = 1230;
          const tcy = 445;
          const tr = 155;

          drawCircle(ctx, tcx, tcy, tr, {
            progress: st.trapCircleP,
            stroke: M.chalk,
            lineWidth: 2.8,
          });

          if (st.trapInSqP > 0.005) {
            const inPts = polygonVertices(tcx, tcy, tr, 4, false);
            drawPolygon(ctx, inPts, {
              progress: st.trapInSqP,
              stroke: M.blue,
              lineWidth: 2.2,
              fill: 'rgba(107, 140, 174, 0.08)',
            });
            glyph(ctx, 'P(in) = 2√2 ≈ 2.828', tcx - 210, tcy + 205, {
              size: 20,
              family: FONT_MONO,
              color: M.blue,
              align: 'center',
              alpha: smoothstep(0.3, 1, st.trapInSqP),
            });
          }

          if (st.trapOutSqP > 0.005) {
            const outPts = polygonVertices(tcx, tcy, tr, 4, true);
            drawPolygon(ctx, outPts, {
              progress: st.trapOutSqP,
              stroke: M.gold,
              lineWidth: 2.2,
              dash: [7, 6],
            });
            glyph(ctx, 'P(out) = 4.000', tcx + 210, tcy + 205, {
              size: 20,
              family: FONT_MONO,
              color: M.gold,
              align: 'center',
              alpha: smoothstep(0.3, 1, st.trapOutSqP),
            });
          }

          if (st.trapEqAlpha > 0.01) {
            drawSpotlight(ctx, tcx, tcy + 275, 290, 40, M.chalk, 0.08 * st.trapEqAlpha);
            glyph(ctx, '2.828   <   π   <   4.000', tcx, tcy + 275, {
              size: 30,
              weight: 700,
              family: FONT_MONO,
              color: M.chalk,
              align: 'center',
              alpha: st.trapEqAlpha,
            });
          }

          if (st.ropeNoteAlpha > 0.01) {
            glyph(ctx, 'MEASUREMENTS ESTIMATE · GEOMETRY PROVES', 960, 815, {
              size: 16,
              weight: 600,
              family: FONT_SANS,
              color: M.dim,
              align: 'center',
              alpha: st.ropeNoteAlpha,
            });
          }
        }

        ctx.restore();
      }

      // ----- CHAPTER CARD 2 -----
      if (st.a2CardAlpha > 0.005) {
        drawChapterCard(ctx, 'PART 2', 'The Limit Between Straight and Curved', st.a2CardP, {
          alpha: st.a2CardAlpha,
          watermark: 'N',
        });
      }

      // ----- ACT 2: Archimedes Polygons N = 6 -> 96 -----
      if (st.a2Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a2Alpha;

        // Clean frameless historical attribution line (zero card borders)
        if (st.archBadgeAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.archBadgeAlpha;
          drawLine(ctx, 210, 108, 210, 162, { stroke: M.gold, lineWidth: 2.5 });
          glyph(ctx, 'ARCHIMEDES OF SYRACUSE', 232, 126, {
            size: 22,
            weight: 700,
            family: FONT_SANS,
            color: M.chalk,
            align: 'left',
          });
          glyph(ctx, '287 – 212 B.C. · Method of Exhaustion', 232, 156, {
            size: 16,
            weight: 500,
            family: FONT_SANS,
            color: M.dim,
            align: 'left',
          });
          ctx.restore();
        }

        const acx = 960;
        const acy = 455;
        const ar = 205;
        const dimPoly = 1 - 0.65 * st.archLimitFocus;

        // Smooth polygon side interpolation between stages [6, 12, 24, 48, 96]
        const stageSizes = [6, 12, 24, 48, 96];
        const stageF = clamp(st.polyStage, 0, 4);
        const sIdx = Math.floor(stageF);
        const sFrac = stageF - sIdx;
        const nA = stageSizes[sIdx];
        const nB = stageSizes[Math.min(4, sIdx + 1)];
        const exactN = Math.round(lerp(nA, nB, sFrac));

        const lowBound = exactN * Math.sin(Math.PI / exactN);
        const highBound = exactN * Math.tan(Math.PI / exactN);

        drawSpotlight(ctx, acx, acy, 260, 260, 'rgba(235,235,235,0.06)', st.archCircleP * dimPoly);
        drawCircle(ctx, acx, acy, ar, {
          progress: st.archCircleP,
          stroke: M.chalk,
          lineWidth: 2.8,
          alpha: dimPoly,
        });

        if (st.archPolyRevealP > 0.005) {
          ctx.save();
          ctx.globalAlpha *= dimPoly;

          // Delicate radial spokes (every spoke for <= 24, every 2nd/4th for denser)
          const spokeStep = exactN > 48 ? 4 : exactN > 24 ? 2 : 1;
          const inPts = polygonVertices(acx, acy, ar, exactN, false);
          for (let i = 0; i < inPts.length; i += spokeStep) {
            drawLine(ctx, acx, acy, inPts[i].x, inPts[i].y, {
              stroke: 'rgba(235,235,235,0.12)',
              lineWidth: 1.0,
              alpha: st.archPolyRevealP,
            });
          }

          drawPolygon(ctx, inPts, {
            progress: st.archPolyRevealP,
            stroke: M.blue,
            lineWidth: 2.0,
          });
          const outPts = polygonVertices(acx, acy, ar, exactN, true);
          drawPolygon(ctx, outPts, {
            progress: st.archPolyRevealP,
            stroke: M.gold,
            lineWidth: 1.8,
          });

          // Counter top-right of diagram
          glyph(ctx, `N = ${exactN}`, acx + 265, acy - 165, {
            size: 36,
            weight: 700,
            family: FONT_MONO,
            color: M.chalk,
            align: 'left',
            alpha: st.archPolyRevealP,
          });
          glyph(ctx, 'SIDES', acx + 265, acy - 130, {
            size: 14,
            weight: 600,
            family: FONT_SANS,
            color: M.dim,
            align: 'left',
            alpha: st.archPolyRevealP,
          });

          // Live bounding inequality below
          const loStr = exactN >= 96 ? '3.1408' : lowBound.toFixed(4);
          const hiStr = exactN >= 96 ? '3.1429' : highBound.toFixed(4);
          glyph(ctx, `${loStr}   <   π   <   ${hiStr}`, acx, acy + 272, {
            size: 38,
            weight: 700,
            family: FONT_MONO,
            color: exactN >= 96 ? M.gold : M.chalk,
            align: 'center',
            alpha: st.archPolyRevealP,
          });
          glyph(ctx, 'P(inscribed)   <   Circumference   <   P(circumscribed)', acx, acy + 322, {
            size: 18,
            weight: 500,
            family: FONT_SANS,
            color: M.dim,
            align: 'center',
            alpha: st.archPolyRevealP,
          });

          ctx.restore();
        }

        if (st.archLimitFocus > 0.01) {
          drawSpotlight(ctx, acx, acy, 340, 120, M.gold, 0.16 * st.archLimitFocus);
          glyph(ctx, 'π  =  LIMIT', acx, acy - 12, {
            size: 62,
            weight: 700,
            family: FONT_MATH,
            color: M.chalk,
            align: 'center',
            baseline: 'middle',
            alpha: st.archLimitFocus,
          });
          glyph(ctx, 'THE EXACT PRICE OF SMOOTHING CORNERS INTO A CURVE', acx, acy + 44, {
            size: 17,
            weight: 600,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            alpha: st.archLimitFocus,
          });
        }

        ctx.restore();
      }

      // ----- CHAPTER CARD 3 -----
      if (st.a3CardAlpha > 0.005) {
        drawChapterCard(ctx, 'PART 3', 'Pi Is Really About Rotation', st.a3CardP, {
          alpha: st.a3CardAlpha,
          watermark: 'ω',
        });
      }

      // ----- ACT 3: Rotation -> Radians -> 3D Helix Projection + 3 Icons -----
      if (st.a3Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a3Alpha;

        // Top header contrast: CIRCLES? -> ROTATION
        glyph(ctx, 'CIRCLES?', 770, 138, {
          size: 32,
          weight: 700,
          family: FONT_SANS,
          color: M.dim,
          align: 'center',
          baseline: 'middle',
          alpha: 1 - 0.65 * st.rotTitleStrike,
        });
        if (st.rotTitleStrike > 0.01) {
          strikeThrough(ctx, 682, 138, 176, st.rotTitleStrike, { color: M.red, lineWidth: 3.0 });
        }

        if (st.rotFocusAlpha > 0.01) {
          drawArrow(ctx, 880, 138, 955, 138, { stroke: M.muted, lineWidth: 2, headSize: 10, alpha: st.rotFocusAlpha });
          drawSpotlight(ctx, 1110, 138, 170, 40, M.gold, 0.14 * st.rotFocusAlpha);
          glyph(ctx, 'ROTATION (RADIANS)', 1110, 138, {
            size: 32,
            weight: 700,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            baseline: 'middle',
            alpha: st.rotFocusAlpha,
          });
        }

        // Unit Circle on left + Continuous Sine/Helix Wave on right
        const ucx = 510;
        const ucy = 435;
        const ur = 132;
        drawLine(ctx, ucx - ur - 24, ucy, ucx + ur + 24, ucy, { stroke: M.ghost, lineWidth: 1.4, alpha: st.rotCircleP });
        drawLine(ctx, ucx, ucy - ur - 24, ucx, ucy + ur + 24, { stroke: M.ghost, lineWidth: 1.4, alpha: st.rotCircleP });
        drawCircle(ctx, ucx, ucy, ur, { progress: st.rotCircleP, stroke: M.chalk, lineWidth: 2.5 });
        glyph(ctx, 'r = 1', ucx + 66, ucy - 16, { size: 18, family: FONT_MATH, color: M.dim, alpha: st.rotCircleP });

        // Radian angle sweep: 1 rad (st.rotRadArcP <= 0.45) -> pi rad (half-turn)
        const radAngle =
          st.rotRadArcP <= 0.45
            ? lerp(0, 1.0, clamp(st.rotRadArcP / 0.45, 0, 1))
            : lerp(1.0, Math.PI, clamp((st.rotRadArcP - 0.45) / 0.55, 0, 1));
        const liveTheta = st.rotSpinP > 0 ? radAngle + st.rotSpinP * Math.PI * 6 : radAngle;

        if (st.rotRadArcP > 0.01) {
          drawArc(ctx, ucx, ucy, ur * 0.42, 0, -radAngle, {
            stroke: M.gold,
            lineWidth: 3.0,
            anticlockwise: true,
          });
          drawArc(ctx, ucx, ucy, ur, 0, -radAngle, {
            stroke: M.gold,
            lineWidth: 3.5,
            anticlockwise: true,
          });
        }

        const tipX = ucx + Math.cos(-liveTheta) * ur;
        const tipY = ucy + Math.sin(-liveTheta) * ur;
        drawLine(ctx, ucx, ucy, tipX, tipY, { stroke: M.gold, lineWidth: 2.8, alpha: st.rotCircleP });
        drawCircle(ctx, tipX, tipY, 6, { fill: M.gold, stroke: null, alpha: st.rotCircleP });

        if (st.rotRadArcP > 0.30) {
          const radLabel = st.rotRadArcP < 0.55 ? '1 rad' : 'π rad = 180° (half-turn)';
          glyph(ctx, radLabel, ucx, ucy + ur + 42, {
            size: 20,
            weight: 600,
            family: FONT_MONO,
            color: M.gold,
            align: 'center',
            alpha: smoothstep(0.3, 0.6, st.rotRadArcP),
          });
        }

        // Sine wave + subtle 3D helical depth shadow projected on the right
        const waveX0 = 760;
        const waveW = 790;
        drawLine(ctx, waveX0, ucy, waveX0 + waveW, ucy, { stroke: M.ghost, lineWidth: 1.4, alpha: st.rotFocusAlpha });

        if (st.rotSpinP > 0.002) {
          const waveVis = clamp(st.rotSpinP * 4.2, 0, 1);
          // 3D depth quadrature wave (subtle blue shadow)
          ctx.save();
          ctx.strokeStyle = 'rgba(107, 140, 174, 0.34)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          const samples = 140;
          for (let i = 0; i <= samples; i++) {
            const u = (i / samples) * waveVis;
            const px = waveX0 + u * waveW;
            const ang = liveTheta - u * Math.PI * 4;
            const depthOff = Math.cos(ang) * 26;
            const py = ucy + Math.sin(-ang) * ur * 0.85 - depthOff * 0.35;
            if (i === 0) ctx.moveTo(px + depthOff * 0.5, py);
            else ctx.lineTo(px + depthOff * 0.5, py);
          }
          ctx.stroke();

          // Primary horizontal projection sine wave
          ctx.strokeStyle = M.chalk;
          ctx.lineWidth = 2.8;
          ctx.beginPath();
          for (let i = 0; i <= samples; i++) {
            const u = (i / samples) * waveVis;
            const px = waveX0 + u * waveW;
            const ang = liveTheta - u * Math.PI * 4;
            const py = ucy + Math.sin(-ang) * ur;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.restore();

          // Projection beam from rotating tip to wave origin
          drawLine(ctx, tipX, tipY, waveX0, tipY, {
            stroke: M.dim,
            lineWidth: 1.4,
            dash: [5, 5],
          });
          drawCircle(ctx, waveX0, tipY, 5.5, { fill: M.chalk, stroke: null });

          drawDimensionBracket(ctx, waveX0, ucy - ur - 34, waveX0 + waveW * 0.5, ucy - ur - 34, '1 CYCLE = 2π', {
            offset: 0,
            color: M.dim,
            labelColor: M.chalk,
            labelSize: 18,
            labelGap: 72,
            alpha: smoothstep(0.15, 0.5, waveVis),
          });
        }

        // Bottom 3 real-world rotation phenomena icons (well above subtitles at y=735)
        const iconY = 730;
        const icons = [
          { x: 560, label: 'PENDULUM', sub: 'T = 2π √(L / g)', lit: st.pendulumLit },
          { x: 960, label: 'SOUND WAVE', sub: 'y = A sin(2π f t)', lit: st.soundLit },
          { x: 1360, label: 'AC CURRENT', sub: 'I = I₀ sin(2π f t)', lit: st.acLit },
        ];
        icons.forEach((ic, idx) => {
          const op = lerp(0.22, 1.0, ic.lit);
          const col = ic.lit > 0.5 ? M.gold : M.dim;
          if (ic.lit > 0.05) drawSpotlight(ctx, ic.x, iconY + 12, 130, 56, M.gold, 0.10 * ic.lit);
          ctx.save();
          ctx.globalAlpha *= op;
          if (idx === 0) {
            const pAng = Math.sin(lt * 2.6) * 0.42;
            const px = ic.x + Math.sin(pAng) * 34;
            const py = iconY - 22 + Math.cos(pAng) * 34;
            drawLine(ctx, ic.x - 16, iconY - 22, ic.x + 16, iconY - 22, { stroke: col, lineWidth: 2 });
            drawLine(ctx, ic.x, iconY - 22, px, py, { stroke: col, lineWidth: 2 });
            drawCircle(ctx, px, py, 6, { fill: col, stroke: null });
          } else if (idx === 1) {
            for (let b = -3; b <= 3; b++) {
              const bh = 8 + 18 * Math.abs(Math.sin(lt * 5.2 + b * 0.7));
              drawLine(ctx, ic.x + b * 9, iconY - bh * 0.5, ic.x + b * 9, iconY + bh * 0.5, { stroke: col, lineWidth: 2.5 });
            }
          } else {
            ctx.strokeStyle = col;
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            for (let s = 0; s <= 24; s++) {
              const u = s / 24;
              const xx = ic.x - 34 + u * 68;
              const yy = iconY + Math.sin(u * Math.PI * 4 - lt * 6) * 14;
              if (s === 0) ctx.moveTo(xx, yy);
              else ctx.lineTo(xx, yy);
            }
            ctx.stroke();
          }
          glyph(ctx, ic.label, ic.x, iconY + 46, { size: 17, weight: 700, family: FONT_SANS, color: M.chalk, align: 'center' });
          glyph(ctx, ic.sub, ic.x, iconY + 72, { size: 15, family: FONT_MONO, color: col, align: 'center' });
          ctx.restore();
        });

        ctx.restore();
      }

      // ----- CHAPTER CARD 4 -----
      if (st.a4CardAlpha > 0.005) {
        drawChapterCard(ctx, 'PART 4', 'When C / d Is No Longer Pi', st.a4CardP, {
          alpha: st.a4CardAlpha,
          watermark: 'K',
        });
      }

      // ----- ACT 4: 3D Manifolds — Sphere vs Flat Plane vs Saddle -----
      if (st.a4Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a4Alpha;

        glyph(ctx, 'CONSTANT π = 3.14159...', 960, 124, {
          size: 22,
          weight: 600,
          family: FONT_MONO,
          color: M.dim,
          align: 'center',
        });

        const yawSlow = -0.52 + lt * 0.16;
        const mCy = 445;
        const mR = 148;

        // Sphere (Left)
        if (st.focusSphere > 0.45) drawSpotlight(ctx, 410, mCy, 210, 210, M.blue, 0.10 * st.focusSphere);
        draw3DSphereManifold(ctx, 410, mCy, mR, yawSlow, 0.36, st.focusSphere);
        ctx.save();
        ctx.globalAlpha *= st.focusSphere;
        glyph(ctx, 'SPHERE  (K > 0)', 410, mCy + 205, { size: 22, weight: 700, family: FONT_SANS, color: M.chalk, align: 'center' });
        glyph(ctx, 'C / d  <  π', 410, mCy + 245, { size: 30, weight: 700, family: FONT_MONO, color: M.blue, align: 'center' });
        ctx.restore();

        // Flat Plane (Center)
        if (st.focusPlane > 0.45) drawSpotlight(ctx, 960, mCy, 210, 170, M.chalk, 0.08 * st.focusPlane);
        draw3DFlatPlaneManifold(ctx, 960, mCy, mR, yawSlow * 0.5, 0.56, st.focusPlane);
        ctx.save();
        ctx.globalAlpha *= st.focusPlane;
        glyph(ctx, 'FLAT PLANE  (K = 0)', 960, mCy + 205, { size: 22, weight: 700, family: FONT_SANS, color: M.chalk, align: 'center' });
        glyph(ctx, 'C / d  =  π', 960, mCy + 245, { size: 30, weight: 700, family: FONT_MONO, color: M.chalk, align: 'center' });
        ctx.restore();

        // Hyperbolic Saddle (Right)
        if (st.focusSaddle > 0.45) drawSpotlight(ctx, 1510, mCy, 210, 210, M.gold, 0.10 * st.focusSaddle);
        draw3DSaddleManifold(ctx, 1510, mCy, mR, yawSlow + 0.4, 0.44, st.focusSaddle);
        ctx.save();
        ctx.globalAlpha *= st.focusSaddle;
        glyph(ctx, 'SADDLE  (K < 0)', 1510, mCy + 205, { size: 22, weight: 700, family: FONT_SANS, color: M.chalk, align: 'center' });
        glyph(ctx, 'C / d  >  π', 1510, mCy + 245, { size: 30, weight: 700, family: FONT_MONO, color: M.gold, align: 'center' });
        ctx.restore();

        if (st.curvedFooterAlpha > 0.01) {
          glyph(ctx, 'C = πd  IS THE SIGNATURE OF FLAT EUCLIDEAN SPACE', 960, 792, {
            size: 20,
            weight: 700,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            alpha: st.curvedFooterAlpha,
          });
        }

        ctx.restore();
      }

      // ----- ACT 5: Synthesis + Serene Finale -----
      if (st.a5Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a5Alpha;

        if (st.synListFade > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.synListFade;
          const rows = [
            { num: '01', title: 'MEASUREMENT', desc: 'C / d is how we measure π, not what it is', accent: M.dim },
            { num: '02', title: 'LIMIT', desc: 'The exact boundary between straight polygons and curves', accent: M.blue },
            { num: '03', title: 'ROTATION', desc: 'One natural half-turn measured in radians', accent: M.gold },
            { num: '04', title: 'FLAT GEOMETRY', desc: 'C = πd holds only where space curvature K = 0', accent: M.chalk },
          ];
          rows.forEach((rw, idx) => {
            const ry = 230 + idx * 145;
            const active = st.synActiveRow === idx;
            const seen = st.synActiveRow > idx;
            const rAlpha = st.synRowReveal * (st.synActiveRow < 0 ? 0.72 : active ? 1.0 : seen ? 0.50 : 0.32);

            if (active) drawSpotlight(ctx, 960, ry, 520, 62, rw.accent, 0.10);
            ctx.save();
            ctx.globalAlpha *= rAlpha;
            glyph(ctx, rw.num, 430, ry, { size: 22, weight: 700, family: FONT_MONO, color: active ? M.gold : M.muted, align: 'left', baseline: 'middle' });
            glyph(ctx, rw.title, 505, ry - 14, { size: 30, weight: 700, family: FONT_SANS, color: M.chalk, align: 'left', baseline: 'middle' });
            glyph(ctx, rw.desc, 505, ry + 24, { size: 20, weight: 400, family: FONT_SANS, color: M.dim, align: 'left', baseline: 'middle' });
            drawLine(ctx, 430, ry + 62, 1490, ry + 62, { stroke: M.ghost, lineWidth: 1.0 });
            ctx.restore();
          });
          ctx.restore();
        }

        if (st.finaleAlpha > 0.01) {
          drawSpotlight(ctx, 960, 440, 320, 320, M.gold, 0.10 * st.finaleAlpha);
          draw3DSphereManifold(ctx, 960, 440, 200, lt * 0.14, 0.30, 0.68 * st.finaleAlpha, false);
          glyph(ctx, 'π', 960, 440, {
            size: 132,
            weight: 600,
            family: FONT_MATH,
            color: M.chalk,
            align: 'center',
            baseline: 'middle',
            alpha: st.finaleAlpha,
          });
          glyph(ctx, 'ROTATION · OSCILLATION · CIRCULAR SYMMETRY', 960, 720, {
            size: 20,
            weight: 600,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            alpha: st.finaleAlpha * 0.90,
          });
        }

        ctx.restore();
      }

      // ----- Pure Matte-White Stickman Presenter (ZERO scarf, ZERO face, ZERO props) -----
      if (st.stickAlpha > 0.005) {
        stick.x = st.stickX;
        stick.y = 835;
        stick.opacity = st.stickAlpha;
        stick.scarf = null;
        stick.prop = null;

        let basePose;
        const mode = Math.round(st.stickPoseMode);
        if (mode === 0) {
          basePose = stick.walk(lt, 1.0);
        } else if (mode === 1) {
          basePose = stick.think(lt);
        } else if (mode === 2) {
          basePose = stick.shrug(0.65 + 0.15 * Math.sin(lt * 2.2));
        } else if (mode === 3) {
          basePose = stick.pointAt(940, 445);
        } else {
          basePose = blendPoses(stick.idle(lt), stick.think(lt), 0.35);
        }
        stick.pose = basePose;
        stick.lookAt(960, 445, 0.55);
        stick.draw(ctx, stick.pose);
      }
    },
  });
}

import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { createSpring, SPRING_PRESETS } from '../src/Spring.js';
import { lerpColor } from '../src/Color.js';
import { stagger } from '../src/Stagger.js';
import { Mobject, MobjectGroup } from '../src/mobject/Mobject.js';
import {
  FONT_MATH,
  FONT_MONO,
  FONT_SANS,
  drawScramble,
  drawTyped,
  glyph,
  strikeThrough,
} from '../src/effects/text.js';
import {
  drawArc,
  drawCircle,
  drawDimensionBracket,
  drawLine,
  drawPolygon,
  drawRect,
  drawSpotlight,
} from '../src/mobject/Shapes.js';
import { project3D } from '../src/mobject/Cube3D.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { blendPoses } from '../src/stickman/poses.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';
import { TIMING, findWordTime } from './pi-v5-en-timing.js';

export const meta = {
  id: 'pi-v5-en',
  title: 'Why Pi Hides Everywhere — Clockwork v5 (EN + Subtitles)',
  duration: TIMING.duration,
  fps: 60,
  voiceover: 'assets/vo/pi-v5-en-vo.wav',
  ambient: { key: 'D', db: -23, seed: 314159 },
};

const M = {
  chalk: '#ebebeb',
  dim: '#949494',
  muted: '#525252',
  ghost: '#262626',
  blue: '#6b8cae',
  gold: '#d4b46a',
  green: '#52b788',
  red: '#c96b6b',
  white: '#f8fafc',
};

class DotMobject extends Mobject {
  constructor(opts = {}) {
    super(opts);
    this.radius = opts.radius ?? 8;
    this.inside = Boolean(opts.inside);
    this.nx = opts.nx ?? 0;
    this.ny = opts.ny ?? 0;
  }

  render(ctx) {
    drawCircle(ctx, 0, 0, this.radius, {
      fill: this.fill,
      stroke: this.stroke,
      lineWidth: 1.5,
      progress: this.drawProgress,
    });
  }
}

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
  for (let i = 1; i < pts2D.length; i++) ctx.lineTo(pts2D[i].x, pts2D[i].y);
  if (opts.closed) ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function draw3DSphereWireframe(ctx, cx, cy, R, yaw, pitch, alpha = 1) {
  const projOpts = { cx, cy, yaw, pitch, scale: R, fov: 0 };
  ctx.save();
  ctx.globalAlpha *= alpha;
  drawCircle(ctx, cx, cy, R, { stroke: 'rgba(235,235,235,0.30)', lineWidth: 1.4 });
  const steps = 36;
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
    drawProjectedLoop(ctx, pts, projOpts, { stroke: '#464646', lineWidth: 1.15, closed: true });
  }
  ctx.restore();
}

function drawSpringCoil(ctx, anchorX, anchorY, massY, coils = 7, width = 26, color = M.chalk) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  const topLead = 18;
  const botLead = 18;
  const bodySpan = Math.max(20, massY - anchorY - topLead - botLead);
  ctx.lineTo(anchorX, anchorY + topLead);
  for (let i = 1; i <= coils * 2; i++) {
    const u = i / (coils * 2);
    const side = i % 2 === 1 ? 1 : -1;
    const x = i === coils * 2 ? anchorX : anchorX + side * width * 0.5;
    const y = anchorY + topLead + u * bodySpan;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(anchorX, massY);
  ctx.stroke();
  ctx.restore();
}

export default function piV5En(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const cam = player.camera;
  const S = TIMING.scenes;

  // Word-locked timestamps from synthesized voiceover
  const tCircles = findWordTime('s01-hook', 'circles', 0, 1.8);
  const tThree = findWordTime('s01-hook', 'three', 0, 3.0);
  const tPhysics = findWordTime('s01-hook', 'physics', 0, 6.2);
  const tAtAll = findWordTime('s01-hook', 'all', 0, 8.8);

  const tSquare = findWordTime('s02-chance', 'square', 0, 13.0);
  const tChance = findWordTime('s02-chance', 'chance', 0, 15.8);
  const tInside = findWordTime('s02-chance', 'inside', 0, 18.2);
  const tConverge = findWordTime('s02-chance', 'three', 0, 20.5);

  const tArchIntro = findWordTime('s03-archimedes', 'Archimedes', 0, 24.0);
  const tArch6 = findWordTime('s03-archimedes', 'six', 0, 28.0);
  const tArch12 = findWordTime('s03-archimedes', 'twelve', 0, 28.6);
  const tArch24 = findWordTime('s03-archimedes', 'twenty', 0, 29.4);
  const tArch48 = findWordTime('s03-archimedes', 'forty', 0, 30.2);
  const tArch96 = findWordTime('s03-archimedes', 'ninety', 0, 31.2);
  const tArchLocked = findWordTime('s03-archimedes', 'locked', 0, 33.0);

  const tSprings = findWordTime('s04-oscillation', 'springs', 0, 40.5);
  const tEulers = findWordTime('s04-oscillation', 'Euler', 0, 43.0);
  const tNotCircles = findWordTime('s04-oscillation', 'circles', 0, 46.5);
  const tHalfTurn = findWordTime('s04-oscillation', 'half', 0, 49.5);

  const tFinStart = S['s05-finale'].start;
  const tSymmetry = findWordTime('s05-finale', 'symmetry', 0, 56.5);
  const tWaiting = findWordTime('s05-finale', 'waiting', 0, 58.8);

  const st = {
    stickAlpha: 0,
    stickPoseMode: 0, // 0=walk, 1=think, 2=point, 3=idle-gaze

    // Act 1: Hook
    a1Alpha: 1,
    heroPiAlpha: 0.16,
    scrambleHookP: 0,
    circleDrawP: 0,
    unrollP: 0,
    unrollColor: '#6b8cae',
    digitsChars: 0,
    hookCircleStrike: 0,
    hookEssenceAlpha: 0,

    // Act 2: Monte Carlo Stagger Grid
    a2Alpha: 0,
    mcBoxP: 0,
    mcReadoutAlpha: 0,
    mcFormulaPulse: 0,
    mcPiDisp: 0,

    // Act 3: Archimedes Limit + Camera Spring
    a3Alpha: 0,
    archCircleP: 0,
    archPolyRevealP: 0,
    polyStage: 0,
    archBadgeAlpha: 0,

    // Act 4: Springs, Waves, Euler's Identity
    a4Alpha: 0,
    oscPhase: 0,
    oscAmpBoost: 0,
    eulerScrambleP: 0,
    oscStrikeP: 0,
    waveDrawP: 0,

    // Act 5: Finale
    a5Alpha: 0,
    finScrambleP: 0,
    finOrbitIn: 0,
  };

  // Pure matte-white Stickman (ZERO scarf, ZERO face, ZERO props) driven via v5 Adapter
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
  // ACT 1: s01-hook (0.00s -> 11.05s) — DrawScramble, Unrolling Wheel, Adapter Walk
  // =========================================================================
  tl.to(st, { heroPiAlpha: 1, duration: 0.75, ease: 'outCubic' }, 0.05);
  tl.to(st, { scrambleHookP: 1, duration: 1.35, ease: 'outQuart' }, 0.25);
  sfx(tl, 'chime', 0.25, { note: 'D4', volume: 0.36, seed: 101 });

  tl.to(st, { stickAlpha: 1, duration: 0.40, ease: 'outQuad' }, 0.55);
  tl.to(stick, { x: 250, ease: createSpring({ bounce: 0.20, duration: 0.65 }), duration: 1.30 }, 0.55);
  for (const ev of stick.getFootContactEvents(0, 1.20, 1.0)) {
    sfx(tl, 'step', 0.55 + ev.t, { volume: 0.28 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }
  tl.set(st, { stickPoseMode: 1 }, 1.90);

  tl.to(st, { circleDrawP: 1, duration: 0.85, ease: 'outQuad' }, tCircles - 0.15);
  sfx(tl, 'draw-stroke', tCircles - 0.15, { dur: 0.78, volume: 0.38, seed: 102 });

  const digitsStr = '3.14159...';
  for (let i = 1; i <= digitsStr.length; i++) {
    tl.set(st, { digitsChars: i }, tThree + (i - 1) * 0.10);
  }
  tl.to(st, { unrollP: 1, unrollColor: '#d4b46a', duration: 1.45, ease: 'inOutCubic' }, tThree + 0.10);
  geoCue(tl, { interaction: 'sliding', material: 'glass', preset: 'musical', force: 0.45, size: 0.32, duration: 1.1 }, tThree + 0.20);

  tl.to(st, { hookCircleStrike: 1, duration: 0.40, ease: 'outQuad' }, tPhysics);
  sfx(tl, 'strike-slash', tPhysics, { volume: 0.42, seed: 103 });
  tl.to(st, { hookEssenceAlpha: 1, duration: 0.55, ease: createSpring({ bounce: 0.32, duration: 0.50 }) }, tPhysics + 0.55);

  const s2Start = S['s02-chance'].start;
  tl.to(st, { a1Alpha: 0, duration: 0.45, ease: 'outQuad' }, s2Start - 0.20);

  // =========================================================================
  // ACT 2: s02-chance (11.05s -> 22.86s) — 8x8 Staggered Monte Carlo Lattice
  // =========================================================================
  tl.to(st, { a2Alpha: 1, duration: 0.45, ease: 'outQuad' }, s2Start + 0.15);
  tl.set(st, { stickPoseMode: 2 }, s2Start + 0.35);

  tl.to(st, { mcBoxP: 1, duration: 0.90, ease: 'outCubic' }, s2Start + 0.25);
  sfx(tl, 'draw-stroke', s2Start + 0.25, { dur: 0.75, volume: 0.36, seed: 201 });

  // Build deterministic 8x8 (64 dots) MobjectGroup spanning unit square [-1, 1]^2
  const mcCx = 960;
  const mcCy = 425;
  const mcR = 192;
  const mcCols = 8;
  const mcRows = 8;
  const mcRng = mulberry32(314159);
  const mcDots = new MobjectGroup({ opacity: 1 });
  let mcInsideTotal = 0;

  for (let r = 0; r < mcRows; r++) {
    for (let c = 0; c < mcCols; c++) {
      const baseNx = -0.875 + c * 0.25;
      const baseNy = -0.875 + r * 0.25;
      const nx = clamp(baseNx + (mcRng() - 0.5) * 0.11, -0.94, 0.94);
      const ny = clamp(baseNy + (mcRng() - 0.5) * 0.11, -0.94, 0.94);
      const inside = nx * nx + ny * ny <= 1.0;
      if (inside) mcInsideTotal++;
      mcDots.add(
        new DotMobject({
          x: mcCx + nx * mcR,
          y: mcCy + ny * mcR,
          nx,
          ny,
          inside,
          radius: 8.5,
          scale: 0.05,
          opacity: 0,
          fill: '#2c3544',
          stroke: '#6b8cae',
        })
      );
    }
  }

  const mcStagger = stagger(0.028, { grid: [mcCols, mcRows], from: 'center', jitter: 0.014, seed: 314 });
  tl.to(
    mcDots.children,
    {
      scale: 1,
      opacity: 1,
      fill: (tgt) => (tgt.inside ? '#d4b46a' : '#404856'),
      stroke: (tgt) => (tgt.inside ? '#ebebeb' : '#525252'),
      duration: 0.55,
      ease: SPRING_PRESETS.bouncy(),
      delay: mcStagger,
    },
    tSquare + 0.10
  );

  // Subtle staggered crystal pops across dot waves
  for (let i = 0; i < 64; i += 8) {
    const d = mcStagger(mcDots.children[i], i, mcDots.children);
    geoCue(
      tl,
      {
        interaction: 'collision',
        material: 'crystal',
        preset: 'musical',
        force: 0.36,
        size: 0.24,
        pitch: mcDots.children[i].inside ? 587.33 : 349.23,
        position: { x: mcDots.children[i].nx * 2, y: 0, z: 0 },
      },
      tSquare + 0.14 + d
    );
  }

  tl.to(st, { mcReadoutAlpha: 1, mcPiDisp: 3.14159, duration: 1.65, ease: 'outQuart' }, tChance - 0.10);
  // Additive blend pulse on convergence word
  tl.to(st, { mcFormulaPulse: [14, 0], duration: 0.65, ease: 'outQuad', composition: 'blend' }, tConverge);
  sfx(tl, 'chime', tConverge, { note: 'D5', volume: 0.42, seed: 205 });

  const s3Start = S['s03-archimedes'].start;
  tl.to(st, { a2Alpha: 0, duration: 0.45, ease: 'outQuad' }, s3Start - 0.20);

  // =========================================================================
  // ACT 3: s03-archimedes (22.86s -> 38.56s) — Polygons + Camera Spring Zoom/Tilt
  // =========================================================================
  tl.to(st, { a3Alpha: 1, duration: 0.45, ease: 'outQuad' }, s3Start + 0.15);
  tl.set(st, { stickPoseMode: 1 }, s3Start + 0.20);

  tl.to(st, { archBadgeAlpha: 1, duration: 0.45, ease: 'outQuad' }, tArchIntro);
  tl.to(st, { archCircleP: 1, duration: 0.85, ease: 'outQuad' }, tArchIntro + 0.15);
  sfx(tl, 'draw-stroke', tArchIntro + 0.15, { dur: 0.78, volume: 0.38, seed: 301 });
  tl.to(st, { archPolyRevealP: 1, duration: 0.70, ease: 'outQuad' }, tArch6 - 0.65);

  const polySchedule = [
    { val: 0, at: tArch6, pitch: 293.66, pan: -1.4 },
    { val: 1, at: tArch12, pitch: 349.23, pan: -0.7 },
    { val: 2, at: tArch24, pitch: 392.00, pan: 0.0 },
    { val: 3, at: tArch48, pitch: 440.00, pan: 0.7 },
    { val: 4, at: tArch96, pitch: 587.33, pan: 1.4 },
  ];
  const polySpring = createSpring({ bounce: 0.30, duration: 0.42 });
  for (let i = 0; i < polySchedule.length; i++) {
    const p = polySchedule[i];
    if (i > 0) {
      tl.to(st, { polyStage: p.val, duration: 0.48, ease: polySpring }, p.at);
    }
    sfx(tl, 'tick', p.at, { volume: 0.42, seed: 310 + i });
    geoCue(tl, {
      interaction: 'collision',
      material: i === 4 ? 'glass' : 'crystal',
      preset: 'musical',
      force: 0.44 + i * 0.04,
      size: 0.30 - i * 0.02,
      pitch: p.pitch,
      position: { x: p.pan, y: 0, z: 0 },
    }, p.at + 0.02);
  }

  // Camera spring zoom & subtle rotation locking onto exact Archimedes bounds
  cam.zoomTo(1.08, { ease: createSpring({ bounce: 0.18, duration: 0.65 }), at: tArchLocked });
  cam.rotateTo(-0.016, { duration: 0.75, ease: 'inOutCubic', at: tArchLocked });
  sfx(tl, 'chime', tArchLocked + 0.1, { note: 'A4', volume: 0.40, seed: 320 });

  const s4Start = S['s04-oscillation'].start;
  cam.zoomTo(1.0, { duration: 0.60, ease: 'outQuint', at: s4Start - 0.30 });
  cam.rotateTo(0, { duration: 0.60, ease: 'outQuint', at: s4Start - 0.30 });
  tl.to(st, { a3Alpha: 0, duration: 0.45, ease: 'outQuad' }, s4Start - 0.20);

  // =========================================================================
  // ACT 4: s04-oscillation (38.56s -> 52.62s) — Harmonic Spring + Wave + Euler
  // =========================================================================
  tl.to(st, { a4Alpha: 1, duration: 0.45, ease: 'outQuad' }, s4Start + 0.15);
  tl.set(st, { stickPoseMode: 2 }, s4Start + 0.25);

  tl.to(st, { waveDrawP: 1, duration: 0.90, ease: 'outCubic' }, s4Start + 0.25);
  tl.to(st, { oscPhase: Math.PI * 6, duration: 13.0, ease: 'linear' }, s4Start + 0.20);

  // Euler identity scramble reveal
  tl.to(st, { eulerScrambleP: 1, duration: 1.25, ease: 'outQuart' }, tEulers - 0.25);
  sfx(tl, 'chime', tEulers + 0.45, { note: 'D5', volume: 0.42, seed: 401 });

  // Additive amplitude breathing on "natural half-turn"
  tl.to(st, { oscAmpBoost: [26, 0], duration: 1.6, ease: 'inOutSine', composition: 'blend' }, tHalfTurn - 0.2);
  tl.to(st, { oscStrikeP: 1, duration: 0.40, ease: 'outQuad' }, tNotCircles);
  sfx(tl, 'strike-slash', tNotCircles, { volume: 0.40, seed: 402 });

  const s5Start = S['s05-finale'].start;
  tl.to(st, { a4Alpha: 0, duration: 0.45, ease: 'outQuad' }, s5Start - 0.20);

  // =========================================================================
  // ACT 5: s05-finale (52.62s -> 63.01s) — 3D Geodesic Sphere, Orbital Stagger & Finale
  // =========================================================================
  tl.to(st, { a5Alpha: 1, duration: 0.55, ease: 'outCubic' }, s5Start + 0.15);
  tl.set(st, { stickPoseMode: 3 }, s5Start + 0.20);

  const orbGroup = new MobjectGroup({ opacity: 1 });
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    orbGroup.add(
      new DotMobject({
        x: 960 + Math.cos(a) * 235,
        y: 435 + Math.sin(a) * 235,
        radius: 4.5,
        scale: 0.1,
        opacity: 0,
        fill: i % 2 === 0 ? M.gold : M.blue,
        stroke: M.chalk,
      })
    );
  }
  tl.to(
    orbGroup.children,
    {
      scale: 1,
      opacity: 0.9,
      duration: 0.65,
      ease: createSpring({ bounce: 0.35, duration: 0.50 }),
      delay: stagger(0.032, { grid: [6, 4], from: 'center', seed: 314 }),
    },
    s5Start + 0.45
  );
  tl.to(st, { finOrbitIn: 1, duration: 1.2, ease: 'outQuart' }, tSymmetry - 0.20);
  tl.to(st, { finScrambleP: 1, duration: 1.35, ease: 'outQuart' }, s5Start + 0.85);
  sfx(tl, 'chord-reveal', tWaiting, { note: 'D3', volume: 0.44, seed: 501 });

  player.bindTimeline(tl, t0);

  // Word-Synced Frameless English Subtitles (Safe Zone Y >= 948)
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

  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;
      if (lt < 0 || lt > meta.duration) return;

      drawSpotlight(ctx, 960, 445, 580, 380, 'rgba(255,255,255,0.03)', 1);

      // ----- ACT 1: Hook & Unroll -----
      if (st.a1Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a1Alpha;

        drawScramble(ctx, 'WHY IS π EVERYWHERE?', 960, 148, {
          progress: st.scrambleHookP,
          chars: 'uppercase',
          from: 'center',
          size: 38,
          weight: 700,
          family: FONT_MONO,
          color: M.chalk,
          align: 'center',
          seed: 314,
        });

        const r = 92;
        const C = 2 * Math.PI * r;
        const x0 = 670;
        const cy = 415;
        const floorY = cy + r;
        const rollX = x0 + st.unrollP * C;

        drawSpotlight(ctx, 960, 300, 140, 90, M.chalk, 0.06 * st.heroPiAlpha);
        glyph(ctx, 'π', 960, 260, {
          size: 74,
          weight: 600,
          family: FONT_MATH,
          color: M.chalk,
          align: 'center',
          baseline: 'middle',
          alpha: st.heroPiAlpha,
        });

        if (st.circleDrawP > 0.005) {
          drawCircle(ctx, rollX, cy, r, { stroke: M.ghost, lineWidth: 1.5, alpha: st.unrollP > 0.01 ? 1 : 0 });
          if (1 - st.unrollP > 0.01) {
            drawArc(ctx, rollX, cy, r, Math.PI / 2, Math.PI / 2 + (1 - st.unrollP) * Math.PI * 2, {
              progress: st.circleDrawP,
              stroke: M.chalk,
              lineWidth: 2.8,
            });
          }
          drawCircle(ctx, rollX, cy, 4, { fill: M.chalk, stroke: null, alpha: st.circleDrawP });
        }

        if (st.unrollP > 0.01) {
          drawLine(ctx, x0, floorY, rollX, floorY, { stroke: st.unrollColor, lineWidth: 3.6 });
          if (st.digitsChars > 0) {
            drawTyped(ctx, digitsStr, 960, floorY - 32, {
              chars: st.digitsChars,
              size: 24,
              weight: 600,
              family: FONT_MONO,
              color: st.unrollColor,
              align: 'center',
              centerFull: true,
              showCursor: false,
            });
          }
          const dLen = r * 2;
          const tickY = floorY + 34;
          drawLine(ctx, x0, tickY, x0 + Math.min(rollX - x0, 3 * dLen), tickY, { stroke: M.blue, lineWidth: 2.2 });
          for (let k = 0; k <= 3; k++) {
            const tx = x0 + k * dLen;
            if (tx <= rollX + 4) {
              drawLine(ctx, tx, tickY - 7, tx, tickY + 7, { stroke: M.blue, lineWidth: 2.0 });
            }
          }
        }

        if (st.unrollP > 0.5) {
          const rAlpha = smoothstep(0.5, 1.0, st.unrollP);
          glyph(ctx, 'CIRCLES ONLY', 960, 665, {
            size: 24,
            weight: 600,
            family: FONT_SANS,
            color: M.dim,
            align: 'center',
            alpha: rAlpha * (1 - 0.65 * st.hookCircleStrike),
          });
          if (st.hookCircleStrike > 0.01) {
            strikeThrough(ctx, 865, 665, 190, st.hookCircleStrike, { color: M.red, lineWidth: 3.0 });
          }
        }

        if (st.hookEssenceAlpha > 0.01) {
          drawSpotlight(ctx, 960, 730, 260, 42, M.gold, 0.11 * st.hookEssenceAlpha);
          glyph(ctx, 'CHANCE · LIMITS · OSCILLATION', 960, 730, {
            size: 22,
            weight: 700,
            family: FONT_SANS,
            color: M.gold,
            align: 'center',
            alpha: st.hookEssenceAlpha,
          });
        }
        ctx.restore();
      }

      // ----- ACT 2: Staggered Monte Carlo Lattice -----
      if (st.a2Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a2Alpha;

        glyph(ctx, 'MONTE CARLO PROBABILITY', 960, 145, {
          size: 24,
          weight: 700,
          family: FONT_SANS,
          color: M.dim,
          align: 'center',
        });

        drawRect(ctx, mcCx - mcR, mcCy - mcR, mcR * 2, mcR * 2, {
          progress: st.mcBoxP,
          stroke: M.dim,
          lineWidth: 2.2,
        });
        drawCircle(ctx, mcCx, mcCy, mcR, {
          progress: st.mcBoxP,
          stroke: M.chalk,
          lineWidth: 2.6,
        });

        mcDots.draw(ctx);

        if (st.mcReadoutAlpha > 0.01) {
          const pulseScale = 1 + st.mcFormulaPulse * 0.012;
          drawSpotlight(ctx, 960, 725, 320, 56, M.gold, 0.10 * st.mcReadoutAlpha);
          const ratioEst = ((4 * mcInsideTotal) / mcDots.children.length).toFixed(3);
          glyph(ctx, `4 × (${mcInsideTotal}/${mcDots.children.length}) = ${ratioEst}   (N→∞: ${st.mcPiDisp.toFixed(4)})`, 960, 725, {
            size: 27 * pulseScale,
            weight: 700,
            family: FONT_MONO,
            color: M.gold,
            align: 'center',
            baseline: 'middle',
            alpha: st.mcReadoutAlpha,
          });
          glyph(ctx, 'IN-CIRCLE RATIO  =  π / 4', 960, 775, {
            size: 16,
            weight: 600,
            family: FONT_SANS,
            color: M.dim,
            align: 'center',
            alpha: st.mcReadoutAlpha,
          });
        }

        ctx.restore();
      }

      // ----- ACT 3: Archimedes Polygon Bounds -----
      if (st.a3Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a3Alpha;

        if (st.archBadgeAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.archBadgeAlpha;
          drawLine(ctx, 210, 110, 210, 162, { stroke: M.gold, lineWidth: 2.5 });
          glyph(ctx, 'ARCHIMEDES OF SYRACUSE', 232, 128, { size: 22, weight: 700, family: FONT_SANS, color: M.chalk, align: 'left' });
          glyph(ctx, 'Method of Exhaustion · N = 6 → 96', 232, 156, { size: 16, weight: 500, family: FONT_SANS, color: M.dim, align: 'left' });
          ctx.restore();
        }

        const acx = 960;
        const acy = 440;
        const ar = 195;
        const stageSizes = [6, 12, 24, 48, 96];
        const stageF = clamp(st.polyStage, 0, 4);
        const sIdx = Math.floor(stageF);
        const exactN = Math.round(lerp(stageSizes[sIdx], stageSizes[Math.min(4, sIdx + 1)], stageF - sIdx));
        const lowBound = exactN >= 96 ? '3.1408' : (exactN * Math.sin(Math.PI / exactN)).toFixed(4);
        const hiBound = exactN >= 96 ? '3.1429' : (exactN * Math.tan(Math.PI / exactN)).toFixed(4);

        drawSpotlight(ctx, acx, acy, 245, 245, 'rgba(235,235,235,0.06)', st.archCircleP);
        drawCircle(ctx, acx, acy, ar, { progress: st.archCircleP, stroke: M.chalk, lineWidth: 2.6 });

        if (st.archPolyRevealP > 0.005) {
          const inPts = polygonVertices(acx, acy, ar, exactN, false);
          const spokeStep = exactN > 48 ? 4 : exactN > 24 ? 2 : 1;
          for (let i = 0; i < inPts.length; i += spokeStep) {
            drawLine(ctx, acx, acy, inPts[i].x, inPts[i].y, {
              stroke: 'rgba(235,235,235,0.12)',
              lineWidth: 1.0,
              alpha: st.archPolyRevealP,
            });
          }
          drawPolygon(ctx, inPts, { progress: st.archPolyRevealP, stroke: M.blue, lineWidth: 2.0 });
          drawPolygon(ctx, polygonVertices(acx, acy, ar, exactN, true), {
            progress: st.archPolyRevealP,
            stroke: M.gold,
            lineWidth: 1.8,
          });

          glyph(ctx, `N = ${exactN}`, acx + 255, acy - 150, {
            size: 36,
            weight: 700,
            family: FONT_MONO,
            color: M.chalk,
            align: 'left',
            alpha: st.archPolyRevealP,
          });
          glyph(ctx, `${lowBound}  <  π  <  ${hiBound}`, acx, acy + 265, {
            size: 34,
            weight: 700,
            family: FONT_MONO,
            color: exactN >= 96 ? M.gold : M.chalk,
            align: 'center',
            alpha: st.archPolyRevealP,
          });
        }

        ctx.restore();
      }

      // ----- ACT 4: Spring Oscillator + 3D Phase Wave + Euler's Identity -----
      if (st.a4Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a4Alpha;

        drawScramble(ctx, 'e^(iπ) + 1 = 0', 960, 148, {
          progress: st.eulerScrambleP,
          chars: 'symbols',
          from: 'center',
          size: 46,
          weight: 700,
          family: FONT_MATH,
          color: M.gold,
          align: 'center',
          seed: 271,
        });

        glyph(ctx, 'CIRCLES?', 510, 210, {
          size: 20,
          weight: 700,
          family: FONT_SANS,
          color: M.dim,
          align: 'center',
          alpha: 1 - 0.65 * st.oscStrikeP,
        });
        if (st.oscStrikeP > 0.01) {
          strikeThrough(ctx, 452, 210, 116, st.oscStrikeP, { color: M.red, lineWidth: 2.5 });
        }

        // Physical spring oscillator on left driving vertical harmonic motion
        const anchorX = 485;
        const anchorY = 265;
        const eqY = 465;
        const amp = 105 + st.oscAmpBoost;
        const massY = eqY + Math.sin(st.oscPhase) * amp;
        drawLine(ctx, anchorX - 38, anchorY, anchorX + 38, anchorY, { stroke: M.dim, lineWidth: 3 });
        drawSpringCoil(ctx, anchorX, anchorY, massY - 18, 8, 30, M.chalk);
        drawCircle(ctx, anchorX, massY, 20, { fill: M.gold, stroke: M.chalk, lineWidth: 2.2 });
        glyph(ctx, 'T = 2π √(m / k)', anchorX, 665, {
          size: 22,
          weight: 600,
          family: FONT_MONO,
          color: M.blue,
          align: 'center',
        });

        // Continuous pseudo-linear color gradient sine wave + 3D helical shadow on right
        const wx0 = 700;
        const wLen = 860;
        drawLine(ctx, wx0, eqY, wx0 + wLen, eqY, { stroke: M.ghost, lineWidth: 1.4 });
        if (st.waveDrawP > 0.01) {
          const segs = 120;
          const visSegs = Math.max(2, Math.floor(segs * st.waveDrawP));
          for (let i = 1; i <= visSegs; i++) {
            const u0 = (i - 1) / segs;
            const u1 = i / segs;
            const ph0 = st.oscPhase - u0 * Math.PI * 4;
            const ph1 = st.oscPhase - u1 * Math.PI * 4;
            const xA = wx0 + u0 * wLen;
            const xB = wx0 + u1 * wLen;
            const yA = eqY + Math.sin(ph0) * amp;
            const yB = eqY + Math.sin(ph1) * amp;
            const gradCol = lerpColor(M.gold, M.blue, u1, { space: 'linear' });
            drawLine(ctx, xA, yA, xB, yB, { stroke: gradCol, lineWidth: 3.0 });

            // Faint quadrature shadow curve
            const qA = eqY + Math.cos(ph0) * amp * 0.45;
            const qB = eqY + Math.cos(ph1) * amp * 0.45;
            drawLine(ctx, xA + 14, qA, xB + 14, qB, { stroke: 'rgba(107, 140, 174, 0.25)', lineWidth: 1.4 });
          }
          drawLine(ctx, anchorX + 20, massY, wx0, massY, { stroke: M.dim, lineWidth: 1.4, dash: [5, 5] });
          drawCircle(ctx, wx0, massY, 5.5, { fill: M.gold, stroke: null });
          drawDimensionBracket(ctx, wx0, eqY - amp - 30, wx0 + wLen * 0.5, eqY - amp - 30, 'HALF-TURN = π', {
            offset: 0,
            color: M.dim,
            labelColor: M.chalk,
            labelSize: 18,
            labelGap: 78,
          });
        }

        ctx.restore();
      }

      // ----- ACT 5: Finale — 3D Geodesic Sphere + Staggered Orbit -----
      if (st.a5Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.a5Alpha;

        drawSpotlight(ctx, 960, 435, 320, 320, M.gold, 0.10);
        draw3DSphereWireframe(ctx, 960, 435, 195, lt * 0.22, 0.34, 0.72);
        orbGroup.draw(ctx);

        glyph(ctx, 'π', 960, 435, {
          size: 132,
          weight: 600,
          family: FONT_MATH,
          color: M.chalk,
          align: 'center',
          baseline: 'middle',
        });

        drawScramble(ctx, 'RANDOMNESS · LIMITS · SPRINGS · WAVES', 960, 728, {
          progress: st.finScrambleP,
          chars: 'uppercase',
          from: 'center',
          size: 21,
          weight: 700,
          family: FONT_MONO,
          color: M.gold,
          align: 'center',
          seed: 99,
        });

        ctx.restore();
      }

      // ----- Pure Matte-White Stickman Presenter (ZERO scarf, ZERO face, ZERO props) -----
      if (st.stickAlpha > 0.005) {
        stick.y = 835;
        stick.opacity = st.stickAlpha;
        stick.scarf = null;
        stick.prop = null;

        const mode = Math.round(st.stickPoseMode);
        let basePose;
        if (mode === 0) basePose = stick.walk(lt, 1.0);
        else if (mode === 1) basePose = stick.think(lt);
        else if (mode === 2) basePose = stick.pointAt(940, 435);
        else basePose = blendPoses(stick.idle(lt), stick.think(lt), 0.35);

        stick.pose = basePose;
        stick.lookAt(960, 435, 0.55);
        stick.draw(ctx, stick.pose);
      }
    },
  });
}

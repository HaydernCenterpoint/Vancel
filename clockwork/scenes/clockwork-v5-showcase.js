import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { createSpring, SPRING_PRESETS } from '../src/Spring.js';
import { stagger } from '../src/Stagger.js';
import { Mobject, MobjectGroup } from '../src/mobject/Mobject.js';
import {
  FONT_MATH,
  FONT_MONO,
  FONT_SANS,
  drawScramble,
  glyph,
} from '../src/effects/text.js';
import { drawCircle, drawLine, drawRect, drawSpotlight } from '../src/mobject/Shapes.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { clamp, lerp } from '../src/utils/math.js';

export const meta = {
  id: 'clockwork-v5-showcase',
  title: 'Clockwork v5 Animation Engine Showcase',
  duration: 12.0,
  fps: 60,
};

class TileNode extends Mobject {
  constructor(opts = {}) {
    super(opts);
    this.size = opts.size ?? 72;
    this.accent = opts.accent ?? '#6b8cae';
  }

  render(ctx) {
    const half = this.size * 0.5;
    drawRect(ctx, -half, -half, this.size, this.size, {
      radius: 10,
      fill: this.fill,
      stroke: this.stroke,
      lineWidth: 2.0,
      progress: this.drawProgress,
    });
  }
}

export default function clockworkV5Showcase(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const cam = player.camera;

  const st = {
    act1Alpha: 1,
    scrambleP: 0,
    act2Alpha: 0,
    ringPulse: 0,
    act3Alpha: 0,
    stickPoseMix: 0,
    orbitVal: { angle: 0, radius: 130 },
  };

  // =========================================================================
  // ACT 1 (0.0s - 4.2s): 6x4 Spatial Stagger Grid + Pseudo-Linear Color + Scramble
  // =========================================================================
  tl.to(st, { scrambleP: 1, duration: 1.45, ease: 'outQuart' }, 0.15);
  sfx(tl, 'key-tap', 0.2, { volume: 0.45, seed: 1 });
  sfx(tl, 'chime', 1.45, { note: 'D5', volume: 0.55, seed: 2 });

  const cols = 6;
  const rows = 4;
  const cellW = 132;
  const cellH = 112;
  const originX = 960 - ((cols - 1) * cellW) * 0.5;
  const originY = 470 - ((rows - 1) * cellH) * 0.5;

  const gridGroup = new MobjectGroup({ opacity: 1 });
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      gridGroup.add(
        new TileNode({
          x: originX + c * cellW,
          y: originY + r * cellH,
          size: 74,
          scale: 0.15,
          opacity: 0,
          fill: '#2b4466',
          stroke: '#6b8cae',
        })
      );
    }
  }

  const delayGrid = stagger(0.055, { grid: [cols, rows], from: 'center', jitter: 0.018, seed: 42 });
  tl.to(
    gridGroup.children,
    {
      scale: 1,
      opacity: 1,
      rotation: stagger([-0.22, 0.22], { grid: [cols, rows], from: 'center' }),
      fill: '#d4b46a',
      stroke: '#f8fafc',
      duration: 0.65,
      ease: SPRING_PRESETS.bouncy(),
      delay: delayGrid,
    },
    0.55
  );

  // Schedule geo-sound chimes matching staggered waves
  for (let i = 0; i < gridGroup.children.length; i += 4) {
    const d = delayGrid(gridGroup.children[i], i, gridGroup.children);
    geoCue(
      tl,
      { interaction: 'collision', material: 'glass', preset: 'musical', force: 0.45, size: 0.3, position: { x: (i % cols) - 2.5, y: 0, z: 0 } },
      0.60 + d
    );
  }

  // Flip tiles smoothly downward before Act 2
  tl.to(
    gridGroup.children,
    {
      scale: 0.2,
      opacity: 0,
      duration: 0.42,
      ease: 'inCubic',
      delay: stagger(0.025, { grid: [cols, rows], from: 'last' }),
    },
    3.45
  );
  tl.to(st, { act1Alpha: 0, duration: 0.35, ease: 'power2.out' }, 3.85);

  // =========================================================================
  // ACT 2 (4.0s - 8.2s): 3-Regime Spring Lanes + `.stretch(1.2)` + Additive Blend
  // =========================================================================
  tl.to(st, { act2Alpha: 1, duration: 0.35, ease: 'power2.out' }, 4.05);

  const springLanes = [
    { label: 'BOUNCY  (bounce: 0.55)', x: 480, targetX: 1380, y: 310, color: PALETTE.amber, spring: createSpring({ bounce: 0.55, duration: 0.58 }) },
    { label: 'SNAPPY  (bounce: 0.25)', x: 480, targetX: 1380, y: 475, color: PALETTE.blue, spring: createSpring({ bounce: 0.25, duration: 0.42 }) },
    { label: 'STRETCHED TO 1.40s', x: 480, targetX: 1380, y: 640, color: PALETTE.green, spring: createSpring({ bounce: 0.42, duration: 0.45 }), dur: 1.40 },
  ];

  springLanes.forEach((lane, idx) => {
    const vars = { x: lane.targetX, ease: lane.spring };
    if (lane.dur) vars.duration = lane.dur;
    tl.to(lane, vars, 4.35 + idx * 0.25);
    sfx(tl, 'pop', 4.35 + idx * 0.25, { volume: 0.55, seed: 20 + idx });

    // Additive overlapping bob stacked via composition: 'blend'
    tl.to(lane, { y: [-28, 16, 0], duration: 0.9, ease: 'inOutSine', composition: 'blend' }, 5.05 + idx * 0.20);
  });

  // Ring radius animated by keyframe array + additive recoil
  tl.to(st, { ringPulse: [0, 36, 18], duration: 1.1, ease: 'outBack(2)' }, 5.20);
  tl.to(st, { ringPulse: [0, 22, 0], duration: 0.7, ease: 'outQuad', composition: 'blend' }, 5.75);
  sfx(tl, 'chord-reveal', 5.85, { note: 'D4', volume: 0.55, seed: 25 });

  tl.to(st, { act2Alpha: 0, duration: 0.35, ease: 'power2.out' }, 7.85);

  // =========================================================================
  // ACT 3 (8.0s - 12.0s): Keyframes + Loop/Alternate + Camera & Stickman via Adapter
  // =========================================================================
  tl.to(st, { act3Alpha: 1, duration: 0.40, ease: 'power2.out' }, 8.05);

  // Pure matte-white Stickman animated via built-in Adapter directly on timeline!
  const stick = new Stickman({ x: 340, y: 825, scale: 0.92, facing: 1, profile: 'white', groundShadow: false });
  tl.to(stick, { x: 700, scale: 1.0, duration: 1.35, ease: createSpring({ bounce: 0.22, duration: 0.55 }) }, 8.25);
  for (const ev of stick.getFootContactEvents(0, 1.30, 1.0)) {
    sfx(tl, 'step', 8.25 + ev.t, { volume: 0.38 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }
  tl.to(st, { stickPoseMix: 1, duration: 0.45, ease: 'outCubic' }, 9.60);

  // Looping alternating orbital motion with keyframe radius
  tl.to(st.orbitVal, { angle: Math.PI * 2, duration: 1.4, loop: 1, alternate: true, ease: 'inOutCubic' }, 8.30);
  tl.to(st.orbitVal, { radius: [{ to: 185, duration: 0.7, ease: 'outBack(2)' }, { to: 120, duration: 0.7, ease: 'inOutQuad' }] }, 8.30);

  // Camera spring zoom & slight dramatic rotation settle
  cam.zoomTo(1.08, { ease: createSpring({ bounce: 0.18, duration: 0.65 }), at: 8.60 });
  cam.rotateTo(-0.025, { duration: 0.85, ease: 'inOutCubic', at: 8.60 });
  cam.zoomTo(1.0, { duration: 0.90, ease: 'outQuint', at: 10.20 });
  cam.rotateTo(0, { duration: 0.90, ease: 'outQuint', at: 10.20 });
  sfx(tl, 'chime', 10.25, { note: 'A5', volume: 0.60, seed: 30 });

  player.bindTimeline(tl, t0);

  player.add(new SubtitleLayer({
    segments: [
      { start: 0.2, end: 3.9, text: 'Anime.js v5 upgrade: 3D spatial stagger and pseudo-linear color.' },
      { start: 4.1, end: 7.9, text: 'Three-regime springs, iso-damping stretch, and additive blend.' },
      { start: 8.1, end: 11.8, text: 'Keyframes, alternating loops, and adapter-bound Stickman & Camera.' },
    ],
    fontSize: 30,
    bottomOffset: 58,
    highlightColor: PALETTE.amber,
  }));

  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;

      // Act 1
      if (st.act1Alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.act1Alpha;
        drawSpotlight(ctx, 960, 470, 520, 320, PALETTE.blue, 0.08);
        drawScramble(ctx, 'CLOCKWORK × ANIME V5', 960, 138, {
          progress: st.scrambleP,
          chars: 'uppercase',
          from: 'center',
          size: 46,
          weight: 700,
          family: FONT_MONO,
          color: PALETTE.ink,
          align: 'center',
          seed: 77,
        });
        gridGroup.draw(ctx);
        ctx.restore();
      }

      // Act 2
      if (st.act2Alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.act2Alpha;
        glyph(ctx, 'SPRING SOLVER · STRETCH · ADDITIVE BLEND', 960, 132, {
          size: 28,
          weight: 700,
          family: FONT_SANS,
          color: PALETTE.inkDim,
          align: 'center',
        });

        for (const lane of springLanes) {
          drawLine(ctx, 480, lane.y, 1380, lane.y, { stroke: PALETTE.ghost, lineWidth: 2 });
          glyph(ctx, lane.label, 480, lane.y - 34, {
            size: 17,
            weight: 600,
            family: FONT_MONO,
            color: PALETTE.inkDim,
            align: 'left',
          });
          drawCircle(ctx, lane.x, lane.y, 20 + st.ringPulse * 0.18, {
            fill: lane.color,
            stroke: PALETTE.ink,
            lineWidth: 2,
          });
        }
        ctx.restore();
      }

      // Act 3
      if (st.act3Alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.act3Alpha;
        const ocx = 1140;
        const ocy = 450;
        drawCircle(ctx, ocx, ocy, st.orbitVal.radius, { stroke: PALETTE.ghost, lineWidth: 2 });
        const px = ocx + Math.cos(st.orbitVal.angle) * st.orbitVal.radius;
        const py = ocy + Math.sin(st.orbitVal.angle) * st.orbitVal.radius;
        drawLine(ctx, ocx, ocy, px, py, { stroke: PALETTE.blue, lineWidth: 2.5 });
        drawCircle(ctx, px, py, 16, { fill: PALETTE.amber, stroke: PALETTE.ink, lineWidth: 2 });
        glyph(ctx, 'ADAPTER + KEYFRAMES', ocx, 145, {
          size: 28,
          weight: 700,
          family: FONT_SANS,
          color: PALETTE.ink,
          align: 'center',
        });

        stick.opacity = st.act3Alpha;
        const walking = stick.walk(lt, 1.0);
        const celebrating = stick.pointAt(ocx, ocy);
        stick.pose = stick.blendTo(celebrating, st.stickPoseMix);
        if (st.stickPoseMix < 0.5) stick.pose = walking;
        else stick.pose = stick.blendTo(celebrating, smoothBlend(st.stickPoseMix));
        stick.draw(ctx, stick.pose);
        ctx.restore();
      }
    },
  });
}

function smoothBlend(u) {
  const x = clamp(u, 0, 1);
  return x * x * (3 - 2 * x);
}

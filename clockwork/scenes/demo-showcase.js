import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { drawTyped, drawReelSlot, drawEquation, glyph, flash } from '../src/effects/text.js';
import { hammer, drawHammer } from '../src/effects/hammer.js';
import {
  drawRect,
  drawArrow,
  drawDimensionBracket,
  drawStrip,
  drawSpotlight,
  drawChapterCard,
} from '../src/mobject/Shapes.js';
import { Axes2D } from '../src/mobject/Graph.js';
import { drawExplodedCube } from '../src/mobject/Cube3D.js';
import { Stickman } from '../src/stickman/Stickman.js';

export const meta = {
  id: 'demo-showcase',
  title: 'Clockwork + SoundForge Showcase',
  duration: 18.0,
  fps: 60,
};

export default function demoShowcase(player, { t0 = 0 } = {}) {
  const st = {
    // Act 1 (0.0 - 6.0s): Kinetic 0! = 1
    act1Alpha: 1,
    typedCount: 0,
    typedAlpha: 1,
    introY: 500,
    hammer: 0,
    hammerMode: 0,
    cascadeAlpha: 0,
    tok0: 0,
    tok1: 0,
    tok2: 0,
    tok3: 0,
    tok4: 0,
    tok5: 0,
    tok6: 0,
    eq6Alpha: 0,
    reel0: 0,
    reel1: 0,
    reel2: 0,
    reel3: 0,
    reel4: 0,
    act1Glow: 0,

    // Act 2 (6.0 - 12.5s): Chapter Card -> (x^2)'=2x -> (x^3)'=3x^2
    cardP: 0,
    cardAlpha: 0,
    sqAlpha: 0,
    sqDraw: 0,
    sqBracket: 0,
    stripR: 0,
    stripB: 0,
    stripC: 0,
    eq2Alpha: 0,
    cubeAlpha: 0,
    cubeExplode: 0,
    cubeYaw: 0,
    eq3Alpha: 0,

    // Act 3 (12.5 - 18.0s): Parabola + Stickman + Tangent + Finale
    act3Alpha: 0,
    axesP: 0,
    curveP: 0,
    walkX: 430,
    walkActive: 0,
    jumpP: -1,
    pushActive: 0,
    tanX: 1.15,
    tanP: 0,
    arrowP: 0,
    finaleAlpha: 0,
  };

  const tl = createTimeline({ t0 });

  // ================= ACT 1 (0.0s - 6.0s) =================
  [0.18, 0.42, 0.66, 0.90].forEach((kt, i) => {
    tl.set(st, { typedCount: i + 1 }, kt);
    sfx(tl, 'key-tap', kt, { volume: 0.55, seed: i + 1 });
  });

  tl.set(st, { hammerMode: 1 }, 1.22);
  sfx(tl, 'whoosh', 1.70, { align: 'apex', dur: 0.42, volume: 0.72 });
  hammer(tl, st, { at: 1.70, back: -16, hit: 38, key: 'hammer' });
  sfx(tl, 'hammer-hit', 1.70, { volume: 0.9 });
  sfx(tl, 'pop', 1.74, { volume: 0.65 });
  player.camera.shake({ intensity: 13, duration: 0.22, freq: 42, at: t0 + 1.70 });

  tl.to(st, { introY: 360, typedAlpha: 0.35, duration: 0.45, ease: 'power3.out' }, 1.75);
  tl.set(st, { cascadeAlpha: 1 }, 1.75);

  const cascade = [
    ['tok0', 1.78, 'pop-soft', 1],
    ['tok1', 1.96, 'tick', 2],
    ['tok2', 2.14, 'pop-soft', 3],
    ['tok3', 2.30, 'tick', 4],
    ['tok4', 2.46, 'pop-soft', 5],
    ['tok5', 2.62, 'tick', 6],
    ['tok6', 2.78, 'pop-soft', 7],
  ];
  for (const [k, at, sound, seed] of cascade) {
    tl.to(st, { [k]: 1, duration: 0.22, ease: 'back.out(2)' }, at);
    sfx(tl, sound, at, { volume: 0.6, seed });
  }
  tl.to(st, { eq6Alpha: 1, duration: 0.25, ease: 'power2.out' }, 3.0);
  sfx(tl, 'chime', 3.02, { note: 'D5', volume: 0.52 });

  tl.to(st, { typedAlpha: 0, duration: 0.28 }, 3.25);
  sfx(tl, 'swish', 3.38, { volume: 0.55 });
  tl.to(st, { reel0: 1, duration: 0.48, ease: 'power3.inOut' }, 3.45);
  sfx(tl, 'reel-click', 3.65, { volume: 0.62, seed: 10 });
  tl.to(st, { reel1: 1, duration: 0.44, ease: 'power3.inOut' }, 3.82);
  sfx(tl, 'reel-click', 4.02, { volume: 0.58, seed: 11 });
  tl.to(st, { reel2: 1, duration: 0.44, ease: 'power3.inOut' }, 4.10);
  tl.to(st, { reel3: 1, duration: 0.44, ease: 'power3.inOut' }, 4.35);
  sfx(tl, 'reel-click', 4.48, { volume: 0.58, seed: 12 });
  tl.to(st, { reel4: 1, duration: 0.52, ease: 'power3.inOut' }, 4.65);
  sfx(tl, 'chime', 5.02, { note: 'A5', volume: 0.68 });
  sfx(tl, 'chord-reveal', 5.18, { note: 'D3', volume: 0.65 });
  tl.to(st, { act1Glow: 1, duration: 0.45, ease: 'power2.out' }, 5.05);
  tl.to(st, { act1Alpha: 0, duration: 0.40, ease: 'power2.inOut' }, 5.60);

  // ================= ACT 2 (6.0s - 12.5s) =================
  tl.to(st, { cardAlpha: 1, cardP: 1, duration: 0.55, ease: 'power3.out' }, 6.02);
  sfx(tl, 'chord-reveal', 6.06, { note: 'D3', volume: 0.7 });
  tl.to(st, { cardAlpha: 0, duration: 0.35, ease: 'power2.in' }, 7.05);

  // (x^2)' = 2x progressive square
  tl.set(st, { sqAlpha: 1 }, 7.35);
  tl.to(st, { sqDraw: 1, duration: 0.65, ease: 'power2.out' }, 7.38);
  sfx(tl, 'draw-stroke', 7.40, { dur: 0.55, volume: 0.65 });
  tl.to(st, { sqBracket: 1, duration: 0.45, ease: 'power2.out' }, 7.85);
  sfx(tl, 'snap', 8.05, { volume: 0.65 });

  tl.to(st, { stripR: 1, duration: 0.45, ease: 'power3.out' }, 8.30);
  sfx(tl, 'clock-tick', 8.32, { volume: 0.6, seed: 1 });
  sfx(tl, 'chime', 8.38, { note: 'D5', volume: 0.55 });

  tl.to(st, { stripB: 1, duration: 0.45, ease: 'power3.out' }, 8.70);
  sfx(tl, 'clock-tick', 8.72, { volume: 0.6, seed: 2 });
  sfx(tl, 'chime', 8.78, { note: 'F5', volume: 0.55 });

  tl.to(st, { stripC: 1, duration: 0.35, ease: 'back.out(1.7)' }, 9.10);
  sfx(tl, 'pop-soft', 9.12, { volume: 0.55 });
  sfx(tl, 'chime', 9.18, { note: 'A5', volume: 0.6 });

  tl.to(st, { eq2Alpha: 1, duration: 0.45, ease: 'power2.out' }, 9.35);
  sfx(tl, 'chime', 9.55, { note: 'D6', volume: 0.5 });

  // Transition to 3D Exploded Cube (x^3)' = 3x^2
  tl.to(st, { sqAlpha: 0, duration: 0.38, ease: 'power2.in' }, 9.95);
  tl.to(st, { cubeAlpha: 1, duration: 0.45, ease: 'power2.out' }, 10.12);
  sfx(tl, 'sub-drop', 10.12, { volume: 0.78 });
  player.camera.zoomTo(1.10, { duration: 1.1, ease: 'power3.inOut', at: t0 + 10.15 });
  player.camera.moveTo({ x: 920, y: 540 }, { duration: 1.1, ease: 'power3.inOut', at: t0 + 10.15 });

  sfx(tl, 'whoosh-big', 10.85, { align: 'apex', dur: 0.55, volume: 0.75 });
  tl.to(st, { cubeExplode: 1, duration: 1.05, ease: 'power3.out' }, 10.55);
  tl.to(st, { cubeYaw: 0.48, duration: 1.85, ease: 'sine.inOut' }, 10.25);
  sfx(tl, 'chime', 11.10, { note: 'E5', volume: 0.58 });
  tl.to(st, { eq3Alpha: 1, duration: 0.45, ease: 'power2.out' }, 11.15);
  sfx(tl, 'chime', 11.45, { note: 'A5', volume: 0.62 });

  tl.to(st, { cubeAlpha: 0, duration: 0.35, ease: 'power2.in' }, 12.15);
  player.camera.zoomTo(1.0, { duration: 0.55, ease: 'power3.out', at: t0 + 12.25 });
  player.camera.moveTo({ x: 960, y: 540 }, { duration: 0.55, ease: 'power3.out', at: t0 + 12.25 });

  // ================= ACT 3 (12.5s - 18.0s) =================
  const axes = new Axes2D({
    x: 960,
    y: 540,
    width: 960,
    height: 520,
    xRange: [-1, 3.2],
    yRange: [-0.4, 4.4],
    xStep: 1,
    yStep: 1,
    showGrid: true,
    xLabel: 'x',
    yLabel: 'y',
  });
  const parabola = (x) => x * x;

  tl.set(st, { act3Alpha: 1 }, 12.50);
  tl.to(st, { axesP: 1, duration: 0.55, ease: 'power2.out' }, 12.50);
  tl.to(st, { curveP: 1, duration: 0.85, ease: 'power2.inOut' }, 12.65);
  sfx(tl, 'draw-stroke', 12.68, { dur: 0.72, volume: 0.65 });

  // Stickman walk on ground axis -> jump onto curve -> push tangent vector
  const groundY = axes.yToScreen(0);
  const stickman = new Stickman({ x: 430, y: groundY, scale: 0.88, profile: 'white' });
  const footContacts = stickman.getFootContactEvents(13.25, 14.38, 1.0, { freq: 1.5 });
  footContacts.forEach((ev, idx) => {
    sfx(tl, 'step', ev.t, { volume: 0.58 * ev.strength, seed: idx + 1 });
  });

  tl.set(st, { walkActive: 1 }, 13.15);
  tl.to(st, { walkX: 830, duration: 1.25, ease: 'linear' }, 13.15);
  tl.set(st, { walkActive: 0 }, 14.42);

  // Jump onto parabola at x = 1.15
  tl.fromTo(st, { jumpP: 0 }, { jumpP: 1, duration: 0.68, ease: 'linear' }, 14.42);
  sfx(tl, 'jump', 14.48, { volume: 0.72 });
  sfx(tl, 'land', 15.08, { volume: 0.75 });

  // Camera tracks & zooms onto tangent push
  const targetPt = axes.toScreen(1.45, parabola(1.45));
  player.camera.zoomTo(1.24, { duration: 0.9, ease: 'power3.out', at: t0 + 15.05 });
  player.camera.moveTo({ x: targetPt.x + 40, y: targetPt.y - 40 }, { duration: 0.9, ease: 'power3.out', at: t0 + 15.05 });

  tl.set(st, { jumpP: -1, pushActive: 1 }, 15.12);
  tl.to(st, { tanX: 1.52, duration: 1.45, ease: 'power2.inOut' }, 15.15);
  tl.to(st, { tanP: 1, arrowP: 1, duration: 0.75, ease: 'power3.out' }, 15.22);
  sfx(tl, 'draw-stroke', 15.24, { dur: 0.55, volume: 0.62 });
  sfx(tl, 'chime', 15.85, { note: 'A5', volume: 0.62 });

  // Pull back & reveal CLOCKWORK finale lockup
  player.camera.zoomTo(1.0, { duration: 0.65, ease: 'power3.out', at: t0 + 16.85 });
  player.camera.moveTo({ x: 960, y: 540 }, { duration: 0.65, ease: 'power3.out', at: t0 + 16.85 });
  tl.to(st, { act3Alpha: 0.16, finaleAlpha: 1, duration: 0.65, ease: 'power2.out' }, 16.92);
  sfx(tl, 'chord-reveal', 17.02, { note: 'D3', volume: 0.82 });

  player.bindTimeline(tl, t0);

  const subLayer = new SubtitleLayer({
    segments: [
      { start: t0 + 0.15, end: t0 + 3.2, text: 'Kinetic typography driven by a deterministic clock.' },
      { start: t0 + 3.3, end: t0 + 5.8, text: 'Zero factorial swaps cleanly to one.' },
      { start: t0 + 6.0, end: t0 + 10.0, text: 'Differential strips turn algebra into geometry.' },
      { start: t0 + 10.1, end: t0 + 12.4, text: 'And expand effortlessly into 3D space.' },
      { start: t0 + 12.55, end: t0 + 16.8, text: '2-bone IK limbs sync footsteps and tangent motion.' },
      { start: t0 + 16.95, end: t0 + 17.95, text: 'Clockwork + SoundForge — built for frame-exact cinema.' },
    ],
  });
  player.add(subLayer);

  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;
      if (lt < 0 || lt > meta.duration) return;

      // ---------- ACT 1 RENDER ----------
      if (st.act1Alpha > 0.01 && lt < 6.05) {
        ctx.save();
        ctx.globalAlpha *= st.act1Alpha;

        if (st.typedAlpha > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.typedAlpha;
          if (st.hammerMode < 0.5) {
            drawTyped(ctx, '0! =', 960, st.introY, {
              chars: st.typedCount,
              size: 108,
              weight: 700,
              align: 'center',
              centerFull: true,
              time: lt,
              showCursor: lt < 1.22,
              cursorColor: PALETTE.blue,
              color: PALETTE.ink,
            });
          } else {
            glyph(ctx, '0', 848, st.introY, { size: 108, weight: 700, color: PALETTE.ink });
            const smear = Math.abs(st.hammer) > 4 ? st.hammer * 0.65 : 0;
            drawHammer(ctx, '!', 916, st.introY, st.hammer, {
              size: 108,
              weight: 700,
              color: PALETTE.amber,
              smear,
              ghosts: 6,
            });
            glyph(ctx, ' =', 956, st.introY, { size: 108, weight: 700, color: PALETTE.ink });
          }
          ctx.restore();
        }

        const dtImpact = lt - 1.70;
        if (dtImpact >= 0 && dtImpact < 0.22) {
          flash(ctx, dtImpact, 0.22, {
            maxAlpha: 0.22,
            radial: true,
            x: 960,
            y: st.introY - 24,
            radius: 520,
            color: PALETTE.amber,
          });
        }

        if (st.cascadeAlpha > 0.01) {
          const cy = 540;
          if (st.act1Glow > 0.01) {
            drawSpotlight(ctx, 960, cy, 430, 115, PALETTE.blue, 0.16 * st.act1Glow);
          }
          const slotOpts = { size: 84, weight: 700, color: PALETTE.ink, align: 'center', baseline: 'middle' };

          if (st.tok0 > 0.01) {
            ctx.save();
            ctx.globalAlpha *= st.tok0;
            if (st.reel0 > 0) drawReelSlot(ctx, '3!', '0!', st.reel0, 565, cy, 1, { ...slotOpts, toColor: PALETTE.blue });
            else glyph(ctx, '3!', 565, cy, slotOpts);
            ctx.restore();
          }
          if (st.tok1 > 0.01) glyph(ctx, '=', 665, cy, { ...slotOpts, color: PALETTE.inkDim, alpha: st.tok1 });
          if (st.tok2 > 0.01) {
            ctx.save();
            ctx.globalAlpha *= st.tok2;
            if (st.reel1 > 0) drawReelSlot(ctx, '3', '?', st.reel1, 760, cy, 1, { ...slotOpts, toColor: PALETTE.muted });
            else glyph(ctx, '3', 760, cy, slotOpts);
            ctx.restore();
          }
          if (st.tok3 > 0.01) glyph(ctx, '×', 845, cy, { ...slotOpts, color: PALETTE.muted, alpha: st.tok3 });
          if (st.tok4 > 0.01) {
            ctx.save();
            ctx.globalAlpha *= st.tok4;
            if (st.reel2 > 0) drawReelSlot(ctx, '2', '?', st.reel2, 930, cy, 1, { ...slotOpts, toColor: PALETTE.muted });
            else glyph(ctx, '2', 930, cy, slotOpts);
            ctx.restore();
          }
          if (st.tok5 > 0.01) glyph(ctx, '×', 1015, cy, { ...slotOpts, color: PALETTE.muted, alpha: st.tok5 });
          if (st.tok6 > 0.01) {
            ctx.save();
            ctx.globalAlpha *= st.tok6;
            if (st.reel3 > 0) drawReelSlot(ctx, '1', '?', st.reel3, 1100, cy, 1, { ...slotOpts, toColor: PALETTE.muted });
            else glyph(ctx, '1', 1100, cy, slotOpts);
            ctx.restore();
          }
          if (st.eq6Alpha > 0.01) {
            glyph(ctx, '=', 1200, cy, { ...slotOpts, color: PALETTE.inkDim, alpha: st.eq6Alpha });
            ctx.save();
            ctx.globalAlpha *= st.eq6Alpha;
            if (st.reel4 > 0) {
              drawReelSlot(ctx, '6', '1', st.reel4, 1295, cy, -1, {
                ...slotOpts,
                toColor: PALETTE.green,
                glow: st.act1Glow > 0.3 ? PALETTE.green : false,
              });
            } else {
              glyph(ctx, '6', 1295, cy, { ...slotOpts, color: PALETTE.inkDim });
            }
            ctx.restore();
          }
        }
        ctx.restore();
      }

      // ---------- ACT 2 RENDER ----------
      if (st.cardAlpha > 0.01) {
        drawChapterCard(ctx, 'ACT II · GEOMETRY TO CALCULUS', "From (x²)' = 2x to (x³)' = 3x²", st.cardP, {
          alpha: st.cardAlpha,
          watermark: 'dx',
        });
      }

      if (st.sqAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.sqAlpha;
        const sx = 380;
        const sy = 320;
        const size = 250;
        const dx = 66;

        drawRect(ctx, sx, sy, size, size, {
          progress: st.sqDraw,
          stroke: PALETTE.ink,
          fill: 'rgba(235, 235, 235, 0.07)',
          lineWidth: 2.5,
        });
        glyph(ctx, 'x²', sx + size / 2, sy + size / 2, {
          size: 46,
          weight: 700,
          color: PALETTE.ink,
          align: 'center',
          baseline: 'middle',
          alpha: st.sqDraw,
          math: true,
        });

        if (st.sqBracket > 0.01) {
          drawDimensionBracket(ctx, sx, sy, sx + size, sy, 'x', {
            offset: -28,
            progress: st.sqBracket,
            color: PALETTE.inkDim,
          });
          drawDimensionBracket(ctx, sx, sy + size, sx, sy, 'x', {
            offset: -28,
            progress: st.sqBracket,
            color: PALETTE.inkDim,
          });
        }

        if (st.stripR > 0.01) {
          drawStrip(ctx, sx + size, sy, dx, size, {
            progress: st.stripR,
            growAxis: 'x',
            fill: 'rgba(122, 162, 247, 0.22)',
            stroke: PALETTE.blue,
            label: 'x·Δx',
            labelSize: 20,
            hatch: true,
          });
          drawDimensionBracket(ctx, sx + size, sy, sx + size + dx, sy, 'Δx', {
            offset: -28,
            progress: st.stripR,
            color: PALETTE.blue,
            labelColor: PALETTE.blue,
          });
        }

        if (st.stripB > 0.01) {
          drawStrip(ctx, sx, sy + size, size, dx, {
            progress: st.stripB,
            growAxis: 'y',
            fill: 'rgba(82, 183, 136, 0.22)',
            stroke: PALETTE.green,
            label: 'x·Δx',
            labelSize: 20,
            hatch: true,
          });
        }

        if (st.stripC > 0.01) {
          drawStrip(ctx, sx + size, sy + size, dx, dx, {
            progress: st.stripC,
            fill: 'rgba(229, 192, 123, 0.28)',
            stroke: PALETTE.amber,
            label: 'Δx²',
            labelSize: 16,
          });
        }

        if (st.eq2Alpha > 0.01) {
          drawEquation(
            ctx,
            [
              { text: '(x + Δx)²' },
              { text: '=', color: PALETTE.inkDim },
              { text: 'x²' },
              { text: '+', color: PALETTE.inkDim },
              { text: '2x·Δx', color: PALETTE.blue },
              { text: '+', color: PALETTE.inkDim },
              { text: 'Δx²', color: PALETTE.amber },
            ],
            1220,
            435,
            { size: 42, weight: 600, alpha: st.eq2Alpha }
          );
          drawEquation(
            ctx,
            [
              { text: "(x²)'", color: PALETTE.ink },
              { text: '=', color: PALETTE.inkDim },
              { text: '2x', color: PALETTE.green },
            ],
            1220,
            545,
            {
              size: 62,
              weight: 700,
              alpha: st.eq2Alpha,
              pill: 'rgba(82, 183, 136, 0.11)',
              pillBorder: 'rgba(82, 183, 136, 0.36)',
            }
          );
        }
        ctx.restore();
      }

      if (st.cubeAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.cubeAlpha;
        drawSpotlight(ctx, 640, 540, 320, 280, PALETTE.blue, 0.10);
        drawExplodedCube(ctx, 640, 540, 170, 48, st.cubeExplode, -0.58 + st.cubeYaw, 0.42, {
          alpha: st.cubeAlpha,
          gap: 34,
        });
        if (st.eq3Alpha > 0.01) {
          drawEquation(
            ctx,
            [
              { text: "(x³)'", color: PALETTE.ink },
              { text: '=', color: PALETTE.inkDim },
              { text: '3x²', color: PALETTE.blue },
            ],
            1240,
            510,
            {
              size: 68,
              weight: 700,
              alpha: st.eq3Alpha,
              pill: 'rgba(122, 162, 247, 0.12)',
              pillBorder: 'rgba(122, 162, 247, 0.35)',
            }
          );
          glyph(ctx, '+ 3x·Δx² + Δx³  →  0', 1240, 600, {
            size: 28,
            weight: 500,
            color: PALETTE.inkDim,
            align: 'center',
            alpha: st.eq3Alpha * 0.85,
            math: true,
          });
        }
        ctx.restore();
      }

      // ---------- ACT 3 RENDER ----------
      if (st.act3Alpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.act3Alpha;

        axes.draw(ctx, st.axesP);
        axes.drawFunction(ctx, parabola, -0.8, 2.25, st.curveP, {
          color: PALETTE.ink,
          lineWidth: 3.5,
          glow: 'rgba(235, 235, 235, 0.35)',
        });

        const curvePt = axes.toScreen(st.tanX, parabola(st.tanX));
        if (st.tanP > 0.01) {
          axes.drawTangent(ctx, parabola, st.tanX, {
            progress: st.tanP,
            span: 0.72,
            color: PALETTE.amber,
            lineWidth: 3.2,
            glow: PALETTE.amber,
          });
          // Tangent vector arrow pushed by Stickman
          const slope = 2 * st.tanX;
          const dx = 0.42;
          const tip = axes.toScreen(st.tanX + dx, parabola(st.tanX) + slope * dx);
          drawArrow(ctx, curvePt.x, curvePt.y, tip.x, tip.y, {
            progress: st.arrowP,
            stroke: PALETTE.green,
            lineWidth: 4,
            headSize: 15,
            filledHead: true,
            glow: PALETTE.green,
          });
          glyph(ctx, `y' = ${(2 * st.tanX).toFixed(1)}`, tip.x + 16, tip.y + 10, {
            size: 26,
            weight: 700,
            color: PALETTE.amber,
            align: 'left',
            alpha: st.arrowP,
            math: true,
          });
        }

        // Stickman choreography
        const jumpStart = { x: 830, y: groundY };
        const jumpEnd = axes.toScreen(1.02, parabola(1.02));
        if (st.walkActive > 0.5) {
          stickman.x = st.walkX;
          stickman.y = groundY;
          stickman.walk(lt, 1.0, { freq: 1.5 });
          stickman.draw(ctx);
        } else if (st.jumpP >= 0 && st.jumpP <= 1) {
          const u = st.jumpP;
          stickman.x = jumpStart.x + (jumpEnd.x - jumpStart.x) * u;
          stickman.y = jumpStart.y + (jumpEnd.y - jumpStart.y) * u;
          stickman.jump(u);
          stickman.draw(ctx);
        } else if (st.pushActive > 0.5) {
          const footX = st.tanX - 0.14;
          const footPt = axes.toScreen(footX, parabola(footX));
          stickman.x = footPt.x;
          stickman.y = footPt.y;
          stickman.push(lt, 0.36);
          stickman.draw(ctx);
        }

        ctx.restore();
      }

      // ---------- FINALE LOCKUP ----------
      if (st.finaleAlpha > 0.01) {
        drawSpotlight(ctx, 960, 520, 480, 180, PALETTE.blue, 0.16 * st.finaleAlpha);
        glyph(ctx, 'CLOCKWORK', 960, 500, {
          size: 108,
          weight: 700,
          color: PALETTE.ink,
          align: 'center',
          baseline: 'middle',
          alpha: st.finaleAlpha,
          glow: 'rgba(122, 162, 247, 0.45)',
        });
        glyph(ctx, 'DETERMINISTIC MOTION  ·  SOUNDFORGE DSP', 960, 578, {
          size: 20,
          weight: 600,
          color: PALETTE.blue,
          align: 'center',
          baseline: 'middle',
          alpha: st.finaleAlpha * 0.9,
        });
      }
    },
  });
}

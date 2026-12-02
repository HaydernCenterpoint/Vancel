import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import {
  FONT_MONO,
  FONT_SANS,
  drawTyped,
  drawEquation,
  glyph,
  strikeThrough,
  flash,
} from '../src/effects/text.js';
import { hammer, drawHammer } from '../src/effects/hammer.js';
import {
  drawRect,
  drawLine,
  drawDimensionBracket,
  drawStrip,
  drawSpotlight,
  drawChapterCard,
} from '../src/mobject/Shapes.js';
import { Axes2D } from '../src/mobject/Graph.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { clamp } from '../src/utils/math.js';

export const meta = {
  id: 'demo-30s',
  title: "30s Demo — (1/x)' = -1/x²",
  duration: 30.0,
  fps: 60,
};

export default function demo30s(player, { t0 = 0 } = {}) {
  const AREA_K = 360 * 270; // Constant screen area = 1

  const st = {
    // Act 1: Hook & Chapter Card
    typedCount: 0,
    hookMode: 0, // 0 = typing, 1 = hammer "?" -> "-1/x²"
    hammer: 0,
    resolved: 0,
    headerY: 480,
    headerScale: 1,
    headerAlpha: 1,
    wrongAlpha: 0,
    strikeP: 0,
    chapterAlpha: 0,
    chapterP: 0,

    // Act 2: Constant-area rectangle + Stickman push
    rectAlpha: 0,
    rectProgress: 0,
    rectW: 360,
    bracketP: 0,
    eqAreaAlpha: 0,
    walkerAlpha: 0,
    walkerX: 1160,
    pushing: 0,

    // Act 3: Differential strips + 3-step derivation
    stripGreenP: 0,
    stripRedP: 0,
    stripPairAlpha: 0,
    line1Alpha: 0,
    line2Alpha: 0,
    line3Alpha: 0,

    // Act 4: Hyperbola y = 1/x + tangent + stickman
    graphAlpha: 0,
    axesP: 0,
    curveP: 0,
    curveX: 0.62,
    tangentAlpha: 0,
    gStickAlpha: 0,

    // Act 5: Grand synthesis & finale
    pillsAlpha: 0,
    pill1: 0,
    pill2: 0,
    pill3: 0,
    finaleAlpha: 0,
  };

  const tl = createTimeline({ t0 });
  const cam = player.camera;

  // =========================================================================
  // ACT 1 (0.00s - 5.20s): Kinetic Hook "(1/x)' = ?", Refutation, Chapter Card
  // =========================================================================
  const heroText = "(1/x)' = ?";
  const keyBursts = [
    [1, 0.16],
    [4, 0.36],
    [6, 0.56],
    [8, 0.78],
    [10, 1.02],
  ];
  keyBursts.forEach(([chars, at], i) => {
    tl.set(st, { typedCount: chars }, at);
    sfx(tl, 'key-tap', at, { volume: 0.55, seed: i + 1 });
  });

  tl.to(st, { wrongAlpha: 1, duration: 0.25, ease: 'back.out(2)' }, 1.62);
  sfx(tl, 'pop-soft', 1.65, { volume: 0.58, seed: 3 });

  tl.to(st, { strikeP: 1, duration: 0.24, ease: 'power3.out' }, 2.18);
  sfx(tl, 'strike-slash', 2.18, { volume: 0.74 });
  sfx(tl, 'error-buzz', 2.24, { volume: 0.35 });

  tl.set(st, { hookMode: 1 }, 2.70);
  sfx(tl, 'whoosh', 3.25, { align: 'apex', dur: 0.44, volume: 0.76 });
  hammer(tl, st, { at: 3.25, back: -16, hit: 38, key: 'hammer' });
  tl.set(st, { resolved: 1 }, 3.25);
  sfx(tl, 'hammer-hit', 3.25, { volume: 0.92 });
  sfx(tl, 'pop', 3.29, { volume: 0.64, seed: 2 });
  cam.shake({ intensity: 12, duration: 0.24, freq: 42, at: t0 + 3.25 });

  tl.to(st, { headerY: 92, headerScale: 0.60, wrongAlpha: 0, duration: 0.55, ease: 'power3.out' }, 3.50);
  sfx(tl, 'swish', 3.52, { volume: 0.50 });

  // Chapter card 3.90s - 5.20s
  tl.to(st, { chapterAlpha: 1, chapterP: 1, duration: 0.45, ease: 'power2.out' }, 3.90);
  sfx(tl, 'chord-reveal', 3.94, { note: 'D3', volume: 0.72 });
  tl.to(st, { chapterAlpha: 0, duration: 0.32, ease: 'power2.out' }, 4.92);

  // =========================================================================
  // ACT 2 (5.20s - 11.80s): Constant-Area Rectangle + Stickman Push
  // =========================================================================
  tl.to(st, { rectAlpha: 1, rectProgress: 1, duration: 0.78, ease: 'power2.out' }, 5.30);
  sfx(tl, 'draw-stroke', 5.32, { dur: 0.60, volume: 0.62 });
  sfx(tl, 'chime', 5.88, { note: 'D5', volume: 0.54 });

  tl.to(st, { bracketP: 1, duration: 0.68, ease: 'power2.out' }, 6.30);
  sfx(tl, 'tick', 6.35, { volume: 0.58, seed: 1 });
  sfx(tl, 'tick', 6.68, { volume: 0.58, seed: 2 });

  tl.to(st, { eqAreaAlpha: 1, duration: 0.45, ease: 'back.out(1.6)' }, 6.90);
  sfx(tl, 'pop-soft', 6.92, { volume: 0.60, seed: 5 });

  const pushWalker = new Stickman({ x: 1160, y: 710, scale: 0.96, facing: -1, profile: 'white' });
  tl.to(st, { walkerAlpha: 1, duration: 0.28, ease: 'power2.out' }, 7.42);
  tl.to(st, { walkerX: 735, duration: 1.25, ease: 'none' }, 7.45);
  for (const ev of pushWalker.getFootContactEvents(0, 1.2, 1.25)) {
    sfx(tl, 'step', 7.45 + ev.t, { volume: 0.45 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }

  // Stickman braces & pushes rectangle wide then narrow then settles back
  tl.set(st, { pushing: 1 }, 8.70);
  tl.to(st, { rectW: 485, walkerX: 860, duration: 0.95, ease: 'power2.inOut' }, 8.80);
  sfx(tl, 'whoosh-big', 9.45, { align: 'apex', dur: 0.55, volume: 0.66 });
  tl.to(st, { rectW: 295, walkerX: 670, duration: 0.90, ease: 'power2.inOut' }, 9.85);
  sfx(tl, 'swish', 10.28, { volume: 0.54 });
  tl.to(st, { rectW: 360, walkerX: 735, duration: 0.68, ease: 'back.out(1.4)' }, 10.85);
  sfx(tl, 'snap', 11.45, { volume: 0.68 });

  // =========================================================================
  // ACT 3 (11.80s - 19.60s): Differential Strips & Origin of the Minus Sign
  // =========================================================================
  tl.to(st, { walkerAlpha: 0, eqAreaAlpha: 0, duration: 0.35, ease: 'power2.out' }, 11.80);
  tl.to(cam, { zoom: 1.05, x: 995, duration: 0.75, ease: 'power2.inOut' }, 11.90);

  // Green +Δx strip on right edge
  tl.to(st, { stripGreenP: 1, duration: 0.90, ease: 'power2.out' }, 12.25);
  sfx(tl, 'draw-stroke', 12.26, { dur: 0.52, volume: 0.60 });
  [12.42, 12.76, 13.10].forEach((tTick, i) => {
    sfx(tl, 'clock-tick', tTick, { volume: 0.58, seed: i + 1 });
  });
  sfx(tl, 'snap', 13.22, { volume: 0.66 });

  // Red -Δh strip along top edge
  tl.to(st, { stripRedP: 1, duration: 0.85, ease: 'power2.out' }, 13.85);
  sfx(tl, 'sub-drop', 13.88, { volume: 0.64 });
  sfx(tl, 'strike-slash', 14.08, { volume: 0.60 });

  // 3-step aligned algebraic balance on right
  tl.to(st, { stripPairAlpha: 1, line1Alpha: 1, duration: 0.50, ease: 'power2.out' }, 15.15);
  sfx(tl, 'snap', 15.18, { volume: 0.62 });
  sfx(tl, 'chime', 15.32, { note: 'F5', volume: 0.56 });

  tl.to(st, { line2Alpha: 1, duration: 0.55, ease: 'power2.out' }, 16.65);
  sfx(tl, 'chime', 16.72, { note: 'A5', volume: 0.60 });

  tl.to(st, { line3Alpha: 1, duration: 0.55, ease: 'back.out(1.7)' }, 18.00);
  sfx(tl, 'chord-reveal', 18.04, { note: 'D3', volume: 0.74 });
  sfx(tl, 'pop', 18.12, { volume: 0.60, seed: 4 });

  // =========================================================================
  // ACT 4 (19.60s - 26.20s): Live Hyperbola y = 1/x & Negative Tangent Slope
  // =========================================================================
  tl.to(cam, { zoom: 1.0, x: 960, y: 540, duration: 0.65, ease: 'power3.out' }, 19.60);
  tl.to(
    st,
    {
      rectAlpha: 0,
      stripGreenP: 0,
      stripRedP: 0,
      stripPairAlpha: 0,
      line1Alpha: 0,
      line2Alpha: 0,
      line3Alpha: 0,
      duration: 0.36,
      ease: 'power2.out',
    },
    19.60
  );
  sfx(tl, 'swish', 19.62, { volume: 0.54 });

  tl.to(st, { graphAlpha: 1, axesP: 1, duration: 0.65, ease: 'power2.out' }, 19.95);
  sfx(tl, 'draw-stroke', 19.98, { dur: 0.55, volume: 0.56 });

  tl.to(st, { curveP: 1, duration: 0.95, ease: 'power2.out' }, 20.38);
  sfx(tl, 'riser', 20.42, { dur: 0.75, volume: 0.42 });

  tl.to(st, { tangentAlpha: 1, duration: 0.35, ease: 'power2.out' }, 21.22);
  tl.to(st, { curveX: 2.85, duration: 4.55, ease: 'sine.inOut' }, 21.28);
  [21.60, 22.40, 23.20, 24.00, 24.80].forEach((tTick, i) => {
    sfx(tl, 'clock-tick', tTick, { volume: 0.55, seed: i + 10 });
  });
  sfx(tl, 'chime', 22.15, { note: 'D5', volume: 0.56 });

  // Stickman on graph baseline jumps & points at moving tangent dot
  tl.to(st, { gStickAlpha: 1, duration: 0.30, ease: 'power2.out' }, 22.60);
  sfx(tl, 'jump', 23.40, { volume: 0.56 });
  sfx(tl, 'land', 23.88, { volume: 0.62 });
  sfx(tl, 'pop', 24.05, { volume: 0.55, seed: 6 });

  // =========================================================================
  // ACT 5 (26.20s - 30.00s): Grand Synthesis & Clockwork × SoundForge Finale
  // =========================================================================
  tl.to(st, { graphAlpha: 0.08, gStickAlpha: 0.08, tangentAlpha: 0, headerAlpha: 0.35, duration: 0.48, ease: 'power2.out' }, 26.22);
  tl.to(st, { pillsAlpha: 1, pill1: 1, duration: 0.35, ease: 'back.out(1.8)' }, 26.45);
  sfx(tl, 'pop-soft', 26.48, { volume: 0.62, seed: 1 });

  tl.to(st, { pill2: 1, duration: 0.35, ease: 'back.out(1.8)' }, 26.85);
  sfx(tl, 'pop-soft', 26.88, { volume: 0.62, seed: 2 });

  tl.to(st, { pill3: 1, duration: 0.35, ease: 'back.out(1.8)' }, 27.25);
  sfx(tl, 'pop-soft', 27.28, { volume: 0.62, seed: 3 });

  tl.to(st, { finaleAlpha: 1, duration: 0.60, ease: 'power3.out' }, 27.75);
  sfx(tl, 'chord-reveal', 27.80, { note: 'D3', volume: 0.78 });
  sfx(tl, 'chime', 28.15, { note: 'D6', volume: 0.58 });

  player.bindTimeline(tl, t0);

  // Frameless Vietnamese Subtitles
  player.add(
    new SubtitleLayer({
      segments: [
        { start: t0 + 0.15, end: t0 + 3.15, text: 'Tại sao đạo hàm của 1/x lại luôn có dấu trừ?' },
        { start: t0 + 3.35, end: t0 + 5.10, text: 'Không phải quy ước — mà vì diện tích luôn bằng 1.' },
        { start: t0 + 5.30, end: t0 + 8.75, text: 'Xét hình chữ nhật rộng x, cao 1/x — diện tích luôn giữ đúng bằng 1.' },
        { start: t0 + 8.85, end: t0 + 11.70, text: 'Khi đẩy chiều rộng x tăng lên, chiều cao bắt buộc phải hạ xuống.' },
        { start: t0 + 12.00, end: t0 + 15.05, text: 'Thêm dải xanh +Δx/x bên phải, phải bớt dải đỏ −x·Δh trên đỉnh.' },
        { start: t0 + 15.20, end: t0 + 19.45, text: 'Cân bằng diện tích: x·Δh = −Δx/x  ⇒  (1/x)\' = −1/x².' },
        { start: t0 + 19.80, end: t0 + 26.05, text: 'Trên đồ thị y = 1/x, tiếp tuyến luôn dốc xuống với hệ số góc âm.' },
        { start: t0 + 26.30, end: t0 + 29.85, text: 'Clockwork + SoundForge — Toán học trực quan & SFX khớp từng khung hình.' },
      ],
    })
  );

  const axes = new Axes2D({
    x: 960,
    y: 515,
    width: 940,
    height: 460,
    xRange: [0, 4.4],
    yRange: [0, 4.4],
    xStep: 1,
    yStep: 1,
    showGrid: true,
    xLabel: 'x',
    yLabel: 'y = 1/x',
  });
  const graphStick = new Stickman({ x: 1230, y: 745, scale: 0.84, facing: -1, profile: 'white' });

  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;
      if (lt < 0 || lt > meta.duration) return;

      // 1. Hero Header / Hook Equation
      if (st.headerAlpha > 0.01) {
        ctx.save();
        ctx.translate(960, st.headerY);
        ctx.scale(st.headerScale, st.headerScale);
        ctx.globalAlpha *= st.headerAlpha;

        if (st.hookMode < 0.5) {
          drawTyped(ctx, heroText, 0, 0, {
            chars: st.typedCount,
            size: 96,
            weight: 700,
            align: 'center',
            centerFull: true,
            time: lt,
            showCursor: lt < 2.68,
            cursorColor: PALETTE.blue,
            color: PALETTE.ink,
          });
        } else if (st.resolved < 0.5) {
          glyph(ctx, "(1/x)' =", -34, 0, {
            size: 96,
            weight: 700,
            color: PALETTE.ink,
            align: 'right',
          });
          const smear = Math.abs(st.hammer) > 4 ? st.hammer * 0.65 : 0;
          drawHammer(ctx, '?', 16, 0, st.hammer, {
            size: 96,
            weight: 700,
            color: PALETTE.amber,
            smear,
            ghosts: 6,
            glow: Math.abs(st.hammer) > 10 ? PALETTE.amber : false,
          });
        } else {
          drawEquation(
            ctx,
            [
              { text: "(1/x)'", color: PALETTE.ink, math: false },
              { text: '=', color: PALETTE.inkDim, math: false },
              { text: '−1/x²', color: PALETTE.red, glow: PALETTE.red, glowBlur: 18, math: false },
            ],
            0,
            -24,
            { size: 96, weight: 700, gap: 22, align: 'center', math: false }
          );
        }
        ctx.restore();
      }

      // Struck misconception "+1/x²"
      if (st.wrongAlpha > 0.01) {
        const dim = st.strikeP > 0 ? 1 - 0.74 * st.strikeP : 1;
        ctx.save();
        ctx.globalAlpha *= st.wrongAlpha * dim;
        glyph(ctx, '+ 1/x²', 960, 598, {
          size: 56,
          weight: 600,
          color: PALETTE.blue,
          align: 'center',
          baseline: 'middle',
          math: true,
        });
        ctx.restore();
        if (st.strikeP > 0.01) {
          strikeThrough(ctx, 868, 608, 184, st.strikeP, {
            color: PALETTE.red,
            lineWidth: 4,
            tilt: -20,
            alpha: st.wrongAlpha,
            glow: true,
          });
        }
      }

      // Impact radial flash
      const dtImpact = lt - 3.25;
      if (dtImpact >= 0 && dtImpact < 0.26) {
        flash(ctx, dtImpact, 0.26, {
          maxAlpha: 0.24,
          radial: true,
          x: 1020,
          y: 455,
          radius: 560,
          color: PALETTE.amber,
        });
      }

      // Chapter Card
      if (st.chapterAlpha > 0.01) {
        drawChapterCard(ctx, 'HÌNH HỌC CỦA ĐẠO HÀM', 'Diện tích luôn bằng 1', st.chapterP, {
          alpha: st.chapterAlpha,
          watermark: '1/x',
          watermarkSize: 210,
        });
      }

      // =====================================================================
      // 2 & 3. Constant-Area Rectangle + Differential Strips
      // =====================================================================
      if (st.rectAlpha > 0.01) {
        const x0 = 340;
        const yBot = 710;
        const w = st.rectW;
        const h = AREA_K / w;
        const yTop = yBot - h;

        ctx.save();
        ctx.globalAlpha *= st.rectAlpha;

        drawSpotlight(ctx, x0 + w / 2, yTop + h / 2, 260, 200, PALETTE.blue, 0.08 * st.rectAlpha);

        // Main Area = 1 rectangle
        drawRect(ctx, x0, yTop, w, h, {
          fill: 'rgba(122, 162, 247, 0.11)',
          stroke: PALETTE.ink,
          lineWidth: 2.8,
          progress: st.rectProgress,
          fillProgress: clamp((st.rectProgress - 0.2) * 1.4, 0, 1),
        });

        // Centered "1" inside rectangle
        glyph(ctx, '1', x0 + w / 2, yTop + h / 2, {
          size: 74,
          weight: 700,
          color: PALETTE.ink,
          align: 'center',
          baseline: 'middle',
          alpha: clamp((st.rectProgress - 0.4) * 2, 0, 1),
        });

        // Dimension brackets: bottom "x" & left "h = 1/x"
        if (st.bracketP > 0.01) {
          const xNorm = (w / 360).toFixed(2);
          const hNorm = (360 / w).toFixed(2);
          const xLabel = st.pushing > 0.5 && Math.abs(w - 360) > 6 ? `x = ${xNorm}` : 'x';
          const hLabel = st.pushing > 0.5 && Math.abs(w - 360) > 6 ? `1/x = ${hNorm}` : 'h = 1/x';

          drawDimensionBracket(ctx, x0, yBot, x0 + w, yBot, xLabel, {
            offset: 34,
            progress: st.bracketP,
            color: PALETTE.inkDim,
            labelColor: PALETTE.blue,
            labelGap: st.pushing > 0.5 && Math.abs(w - 360) > 6 ? 56 : 24,
          });
          drawDimensionBracket(ctx, x0, yBot, x0, yTop, hLabel, {
            offset: -54,
            progress: st.bracketP,
            color: PALETTE.inkDim,
            labelColor: PALETTE.amber,
            labelGap: st.pushing > 0.5 && Math.abs(w - 360) > 6 ? 76 : 52,
          });
        }

        // Act 3: Green +Δx strip on right edge
        if (st.stripGreenP > 0.01) {
          const stripW = 68;
          drawStrip(ctx, x0 + w, yTop, stripW, h, {
            growAxis: 'x',
            progress: st.stripGreenP,
            fill: 'rgba(82, 183, 136, 0.22)',
            stroke: PALETTE.green,
            hatch: true,
            label: '+Δx/x',
            labelSize: 20,
            labelColor: PALETTE.green,
          });
          drawDimensionBracket(ctx, x0 + w, yBot, x0 + w + stripW, yBot, '+Δx', {
            offset: 34,
            progress: st.stripGreenP,
            color: PALETTE.green,
            labelColor: PALETTE.green,
            labelGap: 24,
          });
        }

        // Act 3: Red -Δh strip along top edge
        if (st.stripRedP > 0.01) {
          const stripH = 44;
          drawStrip(ctx, x0, yTop - stripH, w, stripH, {
            growAxis: 'y',
            progress: st.stripRedP,
            fill: 'rgba(224, 108, 117, 0.22)',
            stroke: PALETTE.red,
            hatch: true,
            label: '−x·Δh',
            labelSize: 20,
            labelColor: PALETTE.red,
          });
          drawDimensionBracket(ctx, x0, yTop - stripH, x0, yTop, '−Δh', {
            offset: 48,
            progress: st.stripRedP,
            color: PALETTE.red,
            labelColor: PALETTE.red,
            labelGap: 28,
          });
        }

        // Act 2 Right-hand live area equation
        if (st.eqAreaAlpha > 0.01) {
          drawSpotlight(ctx, 1320, 470, 270, 120, PALETTE.amber, 0.09 * st.eqAreaAlpha);
          drawEquation(
            ctx,
            [
              { text: 'x', color: PALETTE.blue },
              { text: '·', color: PALETTE.muted },
              { type: 'frac', num: '1', den: 'x', color: PALETTE.amber },
              { text: '=', color: PALETTE.inkDim },
              { text: '1', color: PALETTE.ink, glow: PALETTE.blue },
            ],
            1320,
            455,
            { size: 64, weight: 700, gap: 18, alpha: st.eqAreaAlpha }
          );
          if (st.pushing > 0.5) {
            glyph(
              ctx,
              `S = ${(w / 360).toFixed(2)} × ${(360 / w).toFixed(2)} = 1.00`,
              1320,
              565,
              {
                size: 24,
                weight: 600,
                family: FONT_MONO,
                color: PALETTE.green,
                align: 'center',
                alpha: st.eqAreaAlpha,
              }
            );
          }
        }

        // Act 2 Stickman walking & pushing rectangle
        if (st.walkerAlpha > 0.01) {
          pushWalker.x = st.walkerX;
          pushWalker.y = yBot;
          pushWalker.facing = -1;
          pushWalker.opacity = st.walkerAlpha * st.rectAlpha;
          if (lt < 8.70) {
            pushWalker.walk(lt - 7.45, 1.25);
          } else {
            pushWalker.push(lt - 8.70, 0.36);
          }
          pushWalker.draw(ctx);
        }

        // Act 3: Visual strip equality + 3-step algebraic balance
        if (st.stripPairAlpha > 0.01) {
          const cx = 1320;
          ctx.save();
          ctx.globalAlpha *= st.stripPairAlpha;

          // Mini visual strip balance: [red bar] = [green bar]
          drawRect(ctx, cx - 185, 295, 120, 32, {
            fill: 'rgba(224, 108, 117, 0.25)',
            stroke: PALETTE.red,
            lineWidth: 2,
          });
          glyph(ctx, '=', cx, 311, {
            size: 38,
            color: PALETTE.inkDim,
            align: 'center',
            baseline: 'middle',
          });
          drawRect(ctx, cx + 65, 250, 34, 110, {
            fill: 'rgba(82, 183, 136, 0.25)',
            stroke: PALETTE.green,
            lineWidth: 2,
          });
          ctx.restore();
        }

        if (st.line1Alpha > 0.01) {
          const dim1 = st.line2Alpha > 0.2 ? 0.45 : 1;
          drawEquation(
            ctx,
            [
              { text: 'x · Δh', color: PALETTE.red },
              { text: '=', color: PALETTE.inkDim },
              { text: '−', color: PALETTE.red },
              { type: 'frac', num: 'Δx', den: 'x', color: PALETTE.green },
            ],
            1320,
            435,
            { size: 52, weight: 600, gap: 16, alpha: st.line1Alpha * dim1 }
          );
        }

        if (st.line2Alpha > 0.01) {
          const dim2 = st.line3Alpha > 0.2 ? 0.45 : 1;
          drawEquation(
            ctx,
            [
              { type: 'frac', num: 'Δh', den: 'Δx', numColor: PALETTE.red, denColor: PALETTE.green },
              { text: '=', color: PALETTE.inkDim },
              { text: '−', color: PALETTE.red },
              { type: 'frac', num: '1', den: 'x²', color: PALETTE.ink },
            ],
            1320,
            548,
            { size: 54, weight: 600, gap: 16, alpha: st.line2Alpha * dim2 }
          );
        }

        if (st.line3Alpha > 0.01) {
          drawEquation(
            ctx,
            [
              { text: '⇒', color: PALETTE.blue },
              { text: "(1/x)'", color: PALETTE.ink },
              { text: '=', color: PALETTE.inkDim },
              { text: '−', color: PALETTE.red },
              { type: 'frac', num: '1', den: 'x²', color: PALETTE.red, glow: PALETTE.red },
            ],
            1320,
            675,
            {
              size: 54,
              weight: 700,
              gap: 14,
              alpha: st.line3Alpha,
              pill: 'rgba(224, 108, 117, 0.10)',
              pillBorder: 'rgba(224, 108, 117, 0.42)',
              pillPadX: 26,
              pillPadY: 14,
            }
          );
        }

        ctx.restore();
      }

      // =====================================================================
      // 4. Live Hyperbola y = 1/x & Negative Tangent Slope
      // =====================================================================
      if (st.graphAlpha > 0.01) {
        const invFn = (x) => 1 / x;
        const cx = st.curveX;
        const cy = invFn(cx);

        ctx.save();
        ctx.globalAlpha *= st.graphAlpha;

        // Translucent area-1 rectangle under (cx, 1/cx)
        if (st.tangentAlpha > 0.01) {
          const pOrigin = axes.toScreen(0, 0);
          const pPt = axes.toScreen(cx, cy);
          drawRect(ctx, pOrigin.x, pPt.y, pPt.x - pOrigin.x, pOrigin.y - pPt.y, {
            fill: 'rgba(122, 162, 247, 0.12)',
            stroke: 'rgba(122, 162, 247, 0.42)',
            lineWidth: 1.5,
            alpha: st.tangentAlpha,
          });
        }

        axes.draw(ctx, st.axesP);
        axes.drawFunction(ctx, invFn, 0.23, 4.25, st.curveP, {
          color: PALETTE.blue,
          lineWidth: 3.4,
          glow: PALETTE.blue,
          samples: 200,
        });

        if (st.tangentAlpha > 0.01) {
          axes.drawDropLine(ctx, cx, cy, {
            color: PALETTE.inkDim,
            dotColor: PALETTE.amber,
            dotRadius: 6,
            alpha: st.tangentAlpha,
          });
          axes.drawTangent(ctx, invFn, cx, {
            color: PALETTE.red,
            lineWidth: 3.2,
            span: 0.56,
            dotColor: PALETTE.amber,
            glow: PALETTE.red,
            alpha: st.tangentAlpha,
          });

          // Live slope readout pill
          const slope = -1 / (cx * cx);
          drawEquation(
            ctx,
            [
              { text: `x = ${cx.toFixed(2)}`, color: PALETTE.blue, math: false },
              { text: '·', color: PALETTE.muted, math: false },
              { text: `slope = ${slope.toFixed(2)}`, color: PALETTE.red, math: false },
            ],
            1225,
            310,
            {
              size: 28,
              weight: 600,
              gap: 14,
              alpha: st.tangentAlpha,
              pill: 'rgba(22, 22, 26, 0.88)',
              pillBorder: 'rgba(224, 108, 117, 0.35)',
              pillPadX: 20,
              pillPadY: 10,
              math: false,
            }
          );
        }

        // Stickman watching & pointing at tangent dot
        if (st.gStickAlpha > 0.01) {
          const dotScreen = axes.toScreen(cx, cy);
          graphStick.x = 1235;
          graphStick.y = axes.yToScreen(0);
          graphStick.opacity = st.gStickAlpha * st.graphAlpha;
          if (lt < 23.40) {
            graphStick.idle(lt);
          } else if (lt < 23.90) {
            graphStick.jump((lt - 23.40) / 0.50);
          } else {
            graphStick.pointAt(dotScreen.x, dotScreen.y);
          }
          graphStick.draw(ctx);
        }

        ctx.restore();
      }

      // =====================================================================
      // 5. Grand Synthesis & Clockwork × SoundForge Finale
      // =====================================================================
      if (st.pillsAlpha > 0.01) {
        const pills = [
          { x: 560, p: st.pill1, title: 'Diện tích = 1', color: PALETTE.ink },
          { x: 960, p: st.pill2, title: '+Δx bên phải', color: PALETTE.green },
          { x: 1360, p: st.pill3, title: '−Δh trên đỉnh', color: PALETTE.red },
        ];
        for (const item of pills) {
          if (item.p <= 0.01) continue;
          drawEquation(
            ctx,
            [{ text: item.title, color: item.color, math: false }],
            item.x,
            340,
            {
              size: 32,
              weight: 700,
              alpha: item.p * st.pillsAlpha,
              pill: 'rgba(18, 18, 22, 0.88)',
              pillBorder: 'rgba(255, 255, 255, 0.16)',
              pillPadX: 24,
              pillPadY: 12,
              math: false,
            }
          );
        }
      }

      if (st.finaleAlpha > 0.01) {
        drawSpotlight(ctx, 960, 520, 460, 140, PALETTE.blue, 0.16 * st.finaleAlpha);
        ctx.save();
        ctx.globalAlpha *= st.finaleAlpha;
        glyph(ctx, 'CLOCKWORK × SOUNDFORGE', 960, 495, {
          size: 56,
          weight: 700,
          family: FONT_SANS,
          color: PALETTE.ink,
          align: 'center',
          baseline: 'middle',
          glow: PALETTE.blue,
          glowBlur: 18,
        });
        glyph(ctx, '60 FPS DETERMINISTIC CANVAS · 48 KHZ PHYSICAL FOLEY', 960, 560, {
          size: 20,
          weight: 600,
          family: FONT_MONO,
          color: PALETTE.blue,
          align: 'center',
          baseline: 'middle',
        });
        ctx.restore();
      }
    },
  });
}

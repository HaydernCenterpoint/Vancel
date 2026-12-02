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
import { drawLine, drawSpotlight } from '../src/mobject/Shapes.js';
import { UnitCircleTrig } from '../src/mobject/Graph.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { clamp, lerp } from '../src/utils/math.js';

export const meta = {
  id: 'demo-10s',
  title: "10s Demo — (sin x)' = cos x",
  duration: 10.0,
  fps: 60,
};

export default function demo10s(player, { t0 = 0 } = {}) {
  const st = {
    // Beat 1: kinetic hook & misconception refutation
    typedCount: 0,
    hookMode: 0, // 0 = typing, 1 = hammer "?" -> "cos x"
    hammer: 0,
    resolved: 0,
    headerY: 470,
    headerScale: 1,
    headerAlpha: 1,
    wrongAlpha: 0,
    strikeP: 0,

    // Beat 2: unit circle proof
    circleProgress: 0,
    circleAlpha: 0,
    circleCx: 560,
    circleCy: 555,
    circleR: 220,
    angle: 0.22,
    dAngle: 0,
    insetAlpha: 0,
    proofAlpha: 0,
    fracProgress: 0,
    badgeAlpha: 0,

    // Beat 3: live sine projection + stickman + Clockwork lockup
    waveAlpha: 0,
    waveProgress: 0,
    stickAlpha: 0,
    stickX: 760,
    lockupAlpha: 0,
  };

  const tl = createTimeline({ t0 });
  const cam = player.camera;

  // --- BEAT 1 (0.00s - 2.45s): Type "(sin x)' = ?", refute "-sin x", hammer "?" -> "cos x" ---
  const heroText = "(sin x)' = ?";
  const keyBursts = [
    [1, 0.14],
    [4, 0.28],
    [6, 0.42],
    [8, 0.56],
    [10, 0.72],
    [12, 0.90],
  ];
  keyBursts.forEach(([chars, at], i) => {
    tl.set(st, { typedCount: chars }, at);
    sfx(tl, 'key-tap', at, { volume: 0.54, seed: i + 1 });
  });

  // Misconception "-sin x" pops in then gets slashed
  tl.to(st, { wrongAlpha: 1, duration: 0.22, ease: 'back.out(2)' }, 1.18);
  sfx(tl, 'pop-soft', 1.20, { volume: 0.58, seed: 4 });
  tl.to(st, { strikeP: 1, duration: 0.22, ease: 'power3.out' }, 1.56);
  sfx(tl, 'strike-slash', 1.56, { volume: 0.72 });
  sfx(tl, 'error-buzz', 1.62, { volume: 0.36 });

  // Wind up "?" and smash "=" into "cos x" at 2.30s
  tl.set(st, { hookMode: 1 }, 1.82);
  sfx(tl, 'whoosh', 2.30, { align: 'apex', dur: 0.42, volume: 0.75 });
  hammer(tl, st, { at: 2.30, back: -16, hit: 38, key: 'hammer' });
  tl.set(st, { resolved: 1 }, 2.30);
  sfx(tl, 'hammer-hit', 2.30, { volume: 0.92 });
  sfx(tl, 'pop', 2.34, { volume: 0.65, seed: 2 });
  cam.shake({ intensity: 12, duration: 0.22, freq: 42, at: t0 + 2.30 });

  // Lift resolved equation to top header & fade misconception
  tl.to(st, { headerY: 112, headerScale: 0.68, wrongAlpha: 0, duration: 0.55, ease: 'power3.out' }, 2.45);

  // --- BEAT 2 (2.45s - 6.75s): UnitCircleTrig geometric proof ---
  tl.to(st, { circleAlpha: 1, circleProgress: 1, duration: 0.85, ease: 'power2.out' }, 2.52);
  sfx(tl, 'draw-stroke', 2.56, { dur: 0.62, volume: 0.62 });
  tl.to(st, { angle: 0.58, duration: 0.85, ease: 'sine.inOut' }, 2.65);

  // Open Δx arc with 3 clockwork ticks & magnified inset
  tl.to(st, { dAngle: 0.34, insetAlpha: 1, duration: 0.85, ease: 'power2.out' }, 3.50);
  [3.55, 3.90, 4.25].forEach((tTick, idx) => {
    sfx(tl, 'clock-tick', tTick, { volume: 0.60, seed: idx + 1 });
  });
  sfx(tl, 'snap', 4.35, { volume: 0.68 });

  // Gentle camera push + derivative fraction proof on the right
  tl.to(cam, { zoom: 1.07, x: 1005, duration: 0.85, ease: 'power2.inOut' }, 4.55);
  tl.to(st, { proofAlpha: 1, fracProgress: 1, duration: 0.55, ease: 'power2.out' }, 4.60);
  sfx(tl, 'chime', 4.72, { note: 'D5', volume: 0.58 });

  tl.to(st, { badgeAlpha: 1, duration: 0.45, ease: 'back.out(1.8)' }, 5.40);
  sfx(tl, 'sub-drop', 5.42, { volume: 0.64 });
  sfx(tl, 'chime', 5.48, { note: 'A5', volume: 0.62 });

  // Sweep angle & tighten Δx -> differential limit
  tl.to(st, { angle: 1.05, dAngle: 0.14, duration: 0.75, ease: 'sine.inOut' }, 5.90);
  sfx(tl, 'swish', 5.95, { volume: 0.52 });

  // --- BEAT 3 (6.75s - 10.00s): Live sine projection + Stickman + Clockwork lockup ---
  tl.to(cam, { zoom: 1.0, x: 960, y: 540, duration: 0.55, ease: 'power3.out' }, 6.72);
  tl.to(st, { proofAlpha: 0, badgeAlpha: 0, insetAlpha: 0, duration: 0.32, ease: 'power2.out' }, 6.72);
  tl.to(st, { circleCx: 410, circleCy: 535, circleR: 155, dAngle: 0, angle: 0.78, duration: 0.6, ease: 'power3.inOut' }, 6.75);

  tl.to(st, { waveAlpha: 1, waveProgress: 1, duration: 1.15, ease: 'power2.out' }, 6.88);
  sfx(tl, 'draw-stroke', 6.90, { dur: 0.65, volume: 0.58 });
  tl.to(st, { angle: 2.35, duration: 1.85, ease: 'sine.inOut' }, 7.25);

  // Matte-white Stickman walks, jumps, points at sine peak
  const walker = new Stickman({ x: 760, y: 695, scale: 0.92, profile: 'white' });
  tl.to(st, { stickAlpha: 1, duration: 0.25, ease: 'power2.out' }, 6.95);
  tl.to(st, { stickX: 1120, duration: 1.05, ease: 'none' }, 7.00);
  for (const ev of walker.getFootContactEvents(0, 1.0, 1.25)) {
    sfx(tl, 'step', 7.00 + ev.t, { volume: 0.44 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 });
  }
  sfx(tl, 'jump', 8.10, { volume: 0.58 });
  sfx(tl, 'land', 8.55, { volume: 0.62 });
  sfx(tl, 'pop', 8.68, { volume: 0.56, seed: 3 });

  // Clean final lockup
  tl.to(st, { lockupAlpha: 1, duration: 0.55, ease: 'power3.out' }, 8.85);
  sfx(tl, 'chord-reveal', 8.90, { note: 'D3', volume: 0.76 });
  sfx(tl, 'chime', 9.15, { note: 'D6', volume: 0.54 });

  player.bindTimeline(tl, t0);

  player.add(
    new SubtitleLayer({
      segments: [
        { start: t0 + 0.15, end: t0 + 2.28, text: 'Tại sao đạo hàm của sin(x) lại bằng cos(x)?' },
        { start: t0 + 2.48, end: t0 + 4.52, text: 'Trên đường tròn đơn vị, tăng góc x thêm một lượng nhỏ Δx.' },
        { start: t0 + 4.60, end: t0 + 6.70, text: 'Độ tăng Δsin tỉ lệ đúng bằng cos(x) · Δx.' },
        { start: t0 + 6.82, end: t0 + 9.85, text: 'Clockwork + SoundForge — Toán học & âm thanh khớp từng khung hình.' },
      ],
    })
  );

  const unitCircle = new UnitCircleTrig();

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
            showCursor: lt < 1.80,
            cursorColor: PALETTE.blue,
            color: PALETTE.ink,
          });
        } else if (st.resolved < 0.5) {
          // Draw "(sin x)' =" fixed and "?" rotating around its bottom pivot
          glyph(ctx, "(sin x)' =", -34, 0, {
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
              { text: "(sin x)'", color: PALETTE.ink, math: false },
              { text: '=', color: PALETTE.inkDim, math: false },
              { text: 'cos x', color: PALETTE.amber, glow: PALETTE.amber, glowBlur: 18, math: false },
            ],
            0,
            -26,
            { size: 96, weight: 700, gap: 22, align: 'center', math: false }
          );
        }
        ctx.restore();
      }

      // Struck misconception "-sin x"
      if (st.wrongAlpha > 0.01) {
        const dim = st.strikeP > 0 ? 1 - 0.72 * st.strikeP : 1;
        ctx.save();
        ctx.globalAlpha *= st.wrongAlpha * dim;
        glyph(ctx, '−sin x', 960, 585, {
          size: 56,
          weight: 600,
          color: PALETTE.red,
          align: 'center',
          baseline: 'middle',
          math: true,
        });
        ctx.restore();
        if (st.strikeP > 0.01) {
          strikeThrough(ctx, 865, 594, 190, st.strikeP, {
            color: PALETTE.red,
            lineWidth: 4,
            tilt: -18,
            alpha: st.wrongAlpha,
            glow: true,
          });
        }
      }

      // Impact radial flash
      const dtImpact = lt - 2.30;
      if (dtImpact >= 0 && dtImpact < 0.24) {
        flash(ctx, dtImpact, 0.24, {
          maxAlpha: 0.22,
          radial: true,
          x: 1030,
          y: 440,
          radius: 540,
          color: PALETTE.amber,
        });
      }

      // 2. Unit Circle Proof (Beats 2 & 3)
      if (st.circleAlpha > 0.01) {
        unitCircle.cx = st.circleCx;
        unitCircle.cy = st.circleCy;
        unitCircle.radius = st.circleR;
        unitCircle.angle = st.angle;
        unitCircle.dAngle = st.dAngle;
        unitCircle.showDeltaTriangle = st.dAngle > 0.005;

        unitCircle.draw(ctx, {
          progress: st.circleProgress,
          alpha: st.circleAlpha,
          inset: st.insetAlpha > 0.05 ? { x: 930, y: 420, scale: 2.6 * st.insetAlpha } : null,
        });
      }

      // Right-hand derivative proof equations (Beat 2)
      if (st.proofAlpha > 0.01) {
        drawSpotlight(ctx, 1390, 515, 320, 175, PALETTE.blue, 0.11 * st.proofAlpha);
        drawEquation(
          ctx,
          [
            { type: 'frac', num: 'Δsin', den: 'Δx', numColor: PALETTE.green, denColor: PALETTE.purple },
            { text: '≈', color: PALETTE.inkDim },
            { text: 'cos x', color: PALETTE.amber },
          ],
          1390,
          455,
          { size: 58, weight: 600, gap: 18, alpha: st.proofAlpha * clamp(st.fracProgress * 1.4, 0, 1) }
        );

        if (st.badgeAlpha > 0.01) {
          drawEquation(
            ctx,
            [
              { text: '⇒', color: PALETTE.blue },
              { text: "(sin x)'", color: PALETTE.ink },
              { text: '=', color: PALETTE.inkDim },
              { text: 'cos x', color: PALETTE.green, glow: PALETTE.green },
            ],
            1390,
            600,
            {
              size: 48,
              weight: 700,
              gap: 14,
              alpha: st.badgeAlpha * st.proofAlpha,
              pill: 'rgba(82, 183, 136, 0.10)',
              pillBorder: 'rgba(82, 183, 136, 0.40)',
              pillPadX: 24,
              pillPadY: 12,
            }
          );
        }
      }

      // 3. Live Sine Wave Projection + Stickman + Clockwork Lockup (Beat 3)
      if (st.waveAlpha > 0.01) {
        const cx = st.circleCx;
        const cy = st.circleCy;
        const r = st.circleR;
        const rimX = cx + Math.cos(st.angle) * r;
        const rimY = cy - Math.sin(st.angle) * r;

        const wx0 = 670;
        const wx1 = 1580;
        const waveW = wx1 - wx0;
        const waveAmp = r;

        ctx.save();
        ctx.globalAlpha *= st.waveAlpha;

        // Baseline & wave axis
        drawLine(ctx, wx0, cy, wx1, cy, { stroke: PALETTE.muted, lineWidth: 1.5, progress: st.waveProgress });
        drawLine(ctx, wx0, 695, wx1, 695, { stroke: PALETTE.ghost, lineWidth: 1.5, progress: st.waveProgress });

        // Horizontal dashed projection from unit circle rim to sine curve head
        const headU = clamp((st.angle - 0.5) / 2.2, 0.05, 0.92);
        const headX = lerp(wx0, wx1, headU);
        drawLine(ctx, rimX, rimY, headX, rimY, {
          stroke: PALETTE.blue,
          lineWidth: 2,
          dash: [7, 6],
          progress: st.waveProgress,
        });

        // Progressive sine curve y = cy - sin(phase) * waveAmp
        const steps = 140;
        const maxI = Math.floor(steps * st.waveProgress);
        if (maxI > 1) {
          ctx.strokeStyle = PALETTE.green;
          ctx.lineWidth = 3.4;
          ctx.lineCap = 'round';
          ctx.shadowColor = PALETTE.green;
          ctx.shadowBlur = 12;
          ctx.beginPath();
          for (let i = 0; i <= maxI; i++) {
            const u = i / steps;
            const px = lerp(wx0, wx1, u);
            const theta = 0.5 + u * 2.2;
            const py = cy - Math.sin(theta) * waveAmp;
            if (i === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
        }

        // Glowing tracking dot at sine projection
        ctx.fillStyle = PALETTE.amber;
        ctx.beginPath();
        ctx.arc(headX, rimY, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      }

      // Matte-white Stickman interacting with the sine wave
      if (st.stickAlpha > 0.01) {
        walker.x = st.stickX;
        walker.y = 695;
        walker.facing = 1;
        walker.opacity = st.stickAlpha;

        if (lt < 8.05) {
          walker.walk(lt - 7.0, 1.25);
        } else if (lt < 8.58) {
          walker.jump((lt - 8.10) / 0.48);
        } else {
          // Point toward the glowing sine wave crest
          walker.pointAt(1060, st.circleCy - st.circleR * 0.95);
        }
        walker.draw(ctx);
      }

      // Final Clockwork × SoundForge lockup pill (upper right, clear of wave & subtitles)
      if (st.lockupAlpha > 0.01) {
        drawSpotlight(ctx, 1320, 250, 280, 90, PALETTE.blue, 0.14 * st.lockupAlpha);
        ctx.save();
        ctx.globalAlpha *= st.lockupAlpha;
        glyph(ctx, 'CLOCKWORK × SOUNDFORGE', 1320, 232, {
          size: 34,
          weight: 700,
          family: FONT_SANS,
          color: PALETTE.ink,
          align: 'center',
          baseline: 'middle',
          glow: PALETTE.blue,
          glowBlur: 14,
        });
        glyph(ctx, '60 FPS CANVAS · 48 KHZ PHYSICAL FOLEY', 1320, 272, {
          size: 16,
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

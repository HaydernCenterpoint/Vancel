import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { drawTyped, drawReelSlot, drawEquation, glyph, flash } from '../src/effects/text.js';
import { hammer, drawHammer } from '../src/effects/hammer.js';
import { drawSpotlight } from '../src/mobject/Shapes.js';

export const meta = {
  id: 'zero-factorial',
  title: '0! = 1 (Kinetic Intro)',
  duration: 12.0,
  fps: 60,
};

export default function zeroFactorial(player, { t0 = 0 } = {}) {
  const st = {
    // Phase 1: typing "0! ="
    typedCount: 0,
    typedAlpha: 1,
    introY: 520,
    // Phase 2: hammer "!" onto "="
    hammer: 0,
    hammerMode: 0,
    impactT: -1,
    // Phase 3: shoot out "3! = 3 x 2 x 1"
    cascadeAlpha: 0,
    tok0: 0, // 3!
    tok1: 0, // =
    tok2: 0, // 3
    tok3: 0, // x
    tok4: 0, // 2
    tok5: 0, // x
    tok6: 0, // 1
    eq6Alpha: 0,
    // Phase 4: reel-swap -> "0! = ? x ? = 1"
    reel0: 0, // 3! -> 0!
    reel1: 0, // 3 -> ?
    reel2: 0, // 2 -> ?
    reel3: 0, // 1 -> ?
    reel4: 0, // 6 -> 1
    finalGlow: 0,
    noteAlpha: 0,
  };

  const tl = createTimeline({ t0 });

  // 1. Type "0! =" with key-tap cues
  const keyTimes = [0.25, 0.55, 0.85, 1.15];
  keyTimes.forEach((kt, idx) => {
    tl.set(st, { typedCount: idx + 1 }, kt);
    sfx(tl, 'key-tap', kt, { volume: 0.55, seed: idx + 1 });
  });

  // 2. Wind up "!" & hammer "=" at 2.65s
  tl.set(st, { hammerMode: 1 }, 2.15);
  sfx(tl, 'whoosh', 2.65, { align: 'apex', dur: 0.42, volume: 0.72 });
  hammer(tl, st, { at: 2.65, back: -16, hit: 38, key: 'hammer' });
  sfx(tl, 'hammer-hit', 2.65, { volume: 0.9 });
  sfx(tl, 'pop', 2.69, { volume: 0.65 });
  player.camera.shake({ intensity: 14, duration: 0.25, freq: 42, at: t0 + 2.65 });

  // Lift "0! =" slightly as cascade spawns
  tl.to(st, { introY: 390, typedAlpha: 0.42, duration: 0.55, ease: 'power3.out' }, 2.7);

  // 3. Shoot out "3! = 3 × 2 × 1"
  tl.set(st, { cascadeAlpha: 1 }, 2.7);
  const cascade = [
    ['tok0', 2.72, 'pop-soft', 1],
    ['tok1', 2.98, 'tick', 2],
    ['tok2', 3.24, 'pop-soft', 3],
    ['tok3', 3.48, 'tick', 4],
    ['tok4', 3.72, 'pop-soft', 5],
    ['tok5', 3.96, 'tick', 6],
    ['tok6', 4.2, 'pop-soft', 7],
  ];
  for (const [k, at, sound, seed] of cascade) {
    tl.to(st, { [k]: 1, duration: 0.3, ease: 'back.out(2)' }, at);
    sfx(tl, sound, at, { volume: 0.65, seed });
  }
  tl.to(st, { eq6Alpha: 1, duration: 0.35, ease: 'power2.out' }, 4.55);
  sfx(tl, 'chime', 4.58, { note: 'D5', volume: 0.55 });

  // 4. Vertical reel-swap -> "0! = ? × ? = 1"
  tl.to(st, { typedAlpha: 0, duration: 0.35, ease: 'power2.out' }, 5.4);
  sfx(tl, 'swish', 5.65, { volume: 0.55 });
  tl.to(st, { reel0: 1, duration: 0.62, ease: 'power3.inOut' }, 5.7);
  sfx(tl, 'reel-click', 5.95, { volume: 0.65, seed: 11 });

  tl.to(st, { reel1: 1, duration: 0.58, ease: 'power3.inOut' }, 6.35);
  sfx(tl, 'reel-click', 6.58, { volume: 0.6, seed: 12 });

  tl.to(st, { reel2: 1, duration: 0.58, ease: 'power3.inOut' }, 6.75);
  sfx(tl, 'reel-click', 6.98, { volume: 0.6, seed: 13 });

  tl.to(st, { reel3: 1, duration: 0.58, ease: 'power3.inOut' }, 7.15);
  sfx(tl, 'reel-click', 7.38, { volume: 0.6, seed: 14 });

  tl.to(st, { reel4: 1, duration: 0.65, ease: 'power3.inOut' }, 7.85);
  sfx(tl, 'chime', 8.35, { note: 'A5', volume: 0.68 });
  sfx(tl, 'chord-reveal', 8.7, { note: 'D3', volume: 0.72 });

  tl.to(st, { finalGlow: 1, noteAlpha: 1, duration: 0.7, ease: 'power2.out' }, 8.65);

  player.bindTimeline(tl, t0);

  const subLayer = new SubtitleLayer({
    segments: [
      { start: t0 + 0.1, end: t0 + 2.4, text: 'Why does zero factorial equal one?' },
      { start: t0 + 2.55, end: t0 + 5.3, text: 'Three factorial multiplies three, two, and one.' },
      { start: t0 + 5.5, end: t0 + 8.6, text: 'With zero factors left, what stays behind?' },
      { start: t0 + 8.65, end: t0 + 11.8, text: 'The empty product leaves the multiplicative identity: one.' },
    ],
  });
  player.add(subLayer);

  player.add({
    zIndex: 10,
    render(ctx, t) {
      if (!ctx) return;
      const lt = t - t0;
      if (lt < 0 || lt > meta.duration) return;

      // Typed / Hammer hero line
      if (st.typedAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha *= st.typedAlpha;
        if (st.hammerMode < 0.5) {
          drawTyped(ctx, '0! =', 960, st.introY, {
            chars: st.typedCount,
            size: 112,
            weight: 700,
            align: 'center',
            centerFull: true,
            time: lt,
            showCursor: lt < 2.15,
            cursorColor: PALETTE.blue,
            color: PALETTE.ink,
          });
        } else {
          // Separate "0", "!", " =" so "!" rotates smoothly around bottom pivot
          const y = st.introY;
          glyph(ctx, '0', 845, y, { size: 112, weight: 700, color: PALETTE.ink, align: 'left' });
          const smear = Math.abs(st.hammer) > 4 ? st.hammer * 0.65 : 0;
          drawHammer(ctx, '!', 916, y, st.hammer, {
            size: 112,
            weight: 700,
            color: PALETTE.amber,
            smear,
            ghosts: 6,
            glow: Math.abs(st.hammer) > 10 ? PALETTE.amber : false,
          });
          glyph(ctx, ' =', 958, y, { size: 112, weight: 700, color: PALETTE.ink, align: 'left' });
        }
        ctx.restore();
      }

      // Impact radial flash
      const dtImpact = lt - 2.65;
      if (dtImpact >= 0 && dtImpact < 0.24) {
        flash(ctx, dtImpact, 0.24, {
          maxAlpha: 0.22,
          radial: true,
          x: 960,
          y: st.introY - 25,
          radius: 560,
          color: PALETTE.amber,
        });
      }

      // Cascade + Reel-Swap equation row
      if (st.cascadeAlpha > 0.01) {
        const cy = 540;
        if (st.finalGlow > 0.01) {
          drawSpotlight(ctx, 960, cy, 420, 110, PALETTE.blue, 0.16 * st.finalGlow);
        }

        const slotOpts = { size: 84, weight: 700, color: PALETTE.ink, align: 'center', baseline: 'middle' };

        // Slot 0: 3! -> 0!
        if (st.tok0 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.tok0;
          if (st.reel0 > 0) {
            drawReelSlot(ctx, '3!', '0!', st.reel0, 565, cy, 1, {
              ...slotOpts,
              toColor: PALETTE.blue,
            });
          } else {
            glyph(ctx, '3!', 565, cy, { ...slotOpts, scale: 0.75 + 0.25 * st.tok0 });
          }
          ctx.restore();
        }

        // "="
        if (st.tok1 > 0.01) {
          glyph(ctx, '=', 665, cy, { ...slotOpts, color: PALETTE.inkDim, alpha: st.tok1 });
        }

        // Slot 1: 3 -> ?
        if (st.tok2 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.tok2;
          if (st.reel1 > 0) {
            drawReelSlot(ctx, '3', '?', st.reel1, 760, cy, 1, {
              ...slotOpts,
              toColor: PALETTE.muted,
            });
          } else {
            glyph(ctx, '3', 760, cy, { ...slotOpts, scale: 0.75 + 0.25 * st.tok2 });
          }
          ctx.restore();
        }

        if (st.tok3 > 0.01) {
          glyph(ctx, '×', 845, cy, { ...slotOpts, color: PALETTE.muted, alpha: st.tok3 * (1 - 0.55 * st.finalGlow) });
        }

        // Slot 2: 2 -> ?
        if (st.tok4 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.tok4;
          if (st.reel2 > 0) {
            drawReelSlot(ctx, '2', '?', st.reel2, 930, cy, 1, {
              ...slotOpts,
              toColor: PALETTE.muted,
            });
          } else {
            glyph(ctx, '2', 930, cy, { ...slotOpts, scale: 0.75 + 0.25 * st.tok4 });
          }
          ctx.restore();
        }

        if (st.tok5 > 0.01) {
          glyph(ctx, '×', 1015, cy, { ...slotOpts, color: PALETTE.muted, alpha: st.tok5 * (1 - 0.55 * st.finalGlow) });
        }

        // Slot 3: 1 -> ?
        if (st.tok6 > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.tok6;
          if (st.reel3 > 0) {
            drawReelSlot(ctx, '1', '?', st.reel3, 1100, cy, 1, {
              ...slotOpts,
              toColor: PALETTE.muted,
            });
          } else {
            glyph(ctx, '1', 1100, cy, { ...slotOpts, scale: 0.75 + 0.25 * st.tok6 });
          }
          ctx.restore();
        }

        // "= 6 -> 1"
        if (st.eq6Alpha > 0.01) {
          glyph(ctx, '=', 1200, cy, { ...slotOpts, color: PALETTE.inkDim, alpha: st.eq6Alpha });
          ctx.save();
          ctx.globalAlpha *= st.eq6Alpha;
          if (st.reel4 > 0) {
            drawReelSlot(ctx, '6', '1', st.reel4, 1295, cy, -1, {
              ...slotOpts,
              toColor: PALETTE.green,
              glow: st.finalGlow > 0.4 ? PALETTE.green : false,
            });
          } else {
            glyph(ctx, '6', 1295, cy, { ...slotOpts, color: PALETTE.inkDim });
          }
          ctx.restore();
        }
      }

      // Culminating clean lockup badge
      if (st.noteAlpha > 0.01) {
        drawEquation(
          ctx,
          [
            { text: '0!', color: PALETTE.blue },
            { text: '=', color: PALETTE.inkDim },
            { text: '1', color: PALETTE.green },
          ],
          960,
          685,
          {
            size: 56,
            weight: 700,
            gap: 16,
            pillPadX: 28,
            pillPadY: 14,
            alpha: st.noteAlpha,
            pill: 'rgba(122, 162, 247, 0.10)',
            pillBorder: 'rgba(122, 162, 247, 0.35)',
          }
        );
      }
    },
  });
}

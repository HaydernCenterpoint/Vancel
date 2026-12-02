import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { createBeatGrid } from '../src/sfx/BeatGrid.js';
import { createStickmanTrack } from '../src/stickman/animator.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { drawSpeedLines } from '../src/stickman/vfx.js';
import { FONT_MONO, FONT_SANS, flash, glyph } from '../src/effects/text.js';
import { drawCircle, drawLine, drawRect, drawSpotlight } from '../src/mobject/Shapes.js';
import { clamp } from '../src/utils/math.js';

export const meta = {
  id: 'stickman-showcase-20s',
  title: '20s Showcase — Clockwork Stickman Suite v2',
  duration: 20.0,
  fps: 60,
  music: {
    bpm: 120,
    style: 'pi-groove',
    key: 'D',
  },
};

export default function stickmanShowcase20s(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const cam = player.camera;
  const grid = createBeatGrid({ bpm: 120, beatsPerBar: 4, offset: 0 });
  const floorY = 740;

  const hitStops = [
    { at: 5.50, dur: 0.055 },
    { at: 9.00, dur: 0.055 },
  ];

  const orange = new Stickman({
    x: 320,
    y: floorY,
    scale: 1.15,
    facing: 1,
    profile: 'orange',
    backLimbDim: 0.64,
    groundShadow: true,
    taper: true,
    scarf: { color: '#ef4444', length: 62, width: 7 },
  });

  const blue = new Stickman({
    x: 1680,
    y: floorY,
    scale: 1.15,
    facing: -1,
    profile: 'blue',
    backLimbDim: 0.64,
    groundShadow: true,
    taper: true,
  });

  const swordProp = { type: 'sword', color: '#22d3ee', length: 92, socket: 'handR' };
  const staffProp = { type: 'staff', color: '#e5c07b', accent: '#fc6c00', length: 136, socket: 'twoHand' };

  const orangeTrack = createStickmanTrack(
    orange,
    [
      { action: 'walk', start: 0.0, end: 1.5, fromX: 320, toX: 680, facing: 1, groundMaterial: 'wood' },
      { action: 'wave', start: 1.5, end: 2.7, x: 680, facing: 1, blendIn: 0.16, lookAt: { x: 1200, y: 600 } },
      { action: 'think', start: 2.7, end: 4.0, x: 680, facing: 1, blendIn: 0.14 },
      { action: 'dodge', start: 4.0, end: 4.9, fromX: 680, toX: 630, facing: 1, blendIn: 0.10 },
      {
        action: 'kick',
        start: 4.9,
        end: 6.1,
        fromX: 630,
        toX: 805,
        facing: 1,
        blendIn: 0.10,
        smear: { socket: 'footR', color: '#fc6c00', width: 16 },
        hit: { at: 5.50, x: 870, y: 615, color: '#fbbf24', radius: 105, material: 'metal', force: 0.86 },
      },
      {
        action: 'holdTwoHand',
        start: 6.1,
        end: 7.5,
        fromX: 805,
        toX: 780,
        facing: 1,
        blendIn: 0.14,
        opts: { tx: 825, ty: 615, spread: 26 },
        prop: staffProp,
      },
      {
        action: 'flip',
        start: 7.5,
        end: 8.7,
        fromX: 780,
        toX: 935,
        facing: 1,
        blendIn: 0.10,
        opts: { spins: 1, height: 150 },
        prop: staffProp,
        smear: { socket: 'handR', color: '#e5c07b', width: 14 },
        groundMaterial: 'wood',
      },
      {
        action: 'punch',
        start: 8.7,
        end: 10.1,
        fromX: 935,
        toX: 960,
        facing: 1,
        blendIn: 0.08,
        prop: { ...staffProp, socket: 'handR' },
        smear: { socket: 'propTip', propSocket: 'handR', length: 76, color: '#fc6c00', width: 15 },
        hit: { at: 9.00, x: 1005, y: 600, color: '#22d3ee', radius: 115, material: 'metal', force: 0.90 },
      },
      { action: 'shrug', start: 10.1, end: 11.5, fromX: 960, toX: 760, facing: 1, blendIn: 0.16 },
      { action: 'dance', start: 11.5, end: 13.5, x: 760, facing: 1, blendIn: 0.18, opts: { bpm: 120 } },
      { action: 'jump', start: 13.5, end: 14.3, x: 760, facing: 1, blendIn: 0.08, groundMaterial: 'wood' },
      { action: 'dance', start: 14.3, end: 16.5, x: 760, facing: 1, blendIn: 0.14, opts: { bpm: 120 } },
      { action: 'celebrate', start: 16.5, end: 20.0, fromX: 760, toX: 710, facing: 1, blendIn: 0.20 },
    ],
    { hitStops, groundMaterial: 'wood' }
  );

  const blueTrack = createStickmanTrack(
    blue,
    [
      { action: 'idle', start: 0.0, end: 1.2, x: 1680, facing: -1 },
      { action: 'run', start: 1.2, end: 2.5, fromX: 1680, toX: 1240, facing: -1, blendIn: 0.10, ease: 'power1.out', opts: { speed: 1.2 }, groundMaterial: 'stone' },
      { action: 'slide', start: 2.5, end: 3.2, fromX: 1240, toX: 1140, facing: -1, blendIn: 0.08, groundMaterial: 'stone' },
      { action: 'shrug', start: 3.2, end: 4.0, x: 1140, facing: -1, blendIn: 0.14, lookAt: { x: 680, y: 600 } },
      {
        action: 'uppercut',
        start: 4.0,
        end: 5.2,
        fromX: 1140,
        toX: 890,
        facing: -1,
        blendIn: 0.10,
        prop: swordProp,
        smear: { socket: 'propTip', propSocket: 'handR', length: 88, color: '#22d3ee', width: 16 },
      },
      { action: 'hitReact', start: 5.2, end: 6.2, fromX: 890, toX: 1085, facing: -1, blendIn: 0.06, prop: swordProp },
      {
        action: 'flip',
        start: 6.2,
        end: 7.5,
        fromX: 1085,
        toX: 1245,
        facing: -1,
        blendIn: 0.10,
        opts: { spins: 1, height: 135 },
        prop: swordProp,
        groundMaterial: 'stone',
      },
      { action: 'block', start: 7.5, end: 8.7, fromX: 1245, toX: 1190, facing: -1, blendIn: 0.10, prop: swordProp },
      {
        action: 'punch',
        start: 8.7,
        end: 10.1,
        fromX: 1190,
        toX: 1045,
        facing: -1,
        blendIn: 0.08,
        prop: swordProp,
        smear: { socket: 'propTip', propSocket: 'handR', length: 88, color: '#22d3ee', width: 16 },
      },
      { action: 'facepalm', start: 10.1, end: 11.5, fromX: 1045, toX: 1160, facing: -1, blendIn: 0.18 },
      { action: 'dance', start: 11.5, end: 14.5, x: 1160, facing: -1, blendIn: 0.18, opts: { bpm: 120 } },
      { action: 'jump', start: 14.5, end: 15.3, x: 1160, facing: -1, blendIn: 0.08, groundMaterial: 'stone' },
      { action: 'dance', start: 15.3, end: 16.5, x: 1160, facing: -1, blendIn: 0.14, opts: { bpm: 120 } },
      { action: 'celebrate', start: 16.5, end: 20.0, fromX: 1160, toX: 1210, facing: -1, blendIn: 0.20 },
    ],
    { hitStops, groundMaterial: 'stone' }
  );

  // Automatically extract footsteps, weapon whooshes, slides, landings, & collisions!
  orangeTrack.bindAudio(tl);
  blueTrack.bindAudio(tl);

  // Add musical pentatonic highlights & camera shakes synced to big impacts and finale
  cam.shake({ intensity: 14, duration: 0.26, freq: 44, at: t0 + 5.50 });
  cam.shake({ intensity: 16, duration: 0.28, freq: 46, at: t0 + 9.00 });

  sfx(tl, 'chord-reveal', 11.50, { note: 'D3', volume: 0.66 });
  [12.0, 12.5, 13.0, 13.5, 14.0, 14.5, 15.0, 15.5, 16.0].forEach((bT, i) => {
    geoCue(
      tl,
      {
        interaction: 'bounce',
        material: i % 2 === 0 ? 'glass' : 'metal',
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        quantize: true,
        force: 0.44 + (i % 2) * 0.08,
        size: 0.28 + (i % 4) * 0.12,
        position: { x: i % 2 === 0 ? -1.4 : 1.4, y: 0.2, z: 0 },
      },
      bT
    );
  });

  sfx(tl, 'chord-reveal', 16.50, { note: 'D3', volume: 0.72 });
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'glass',
      preset: 'minimalist',
      reverbWet: 0.36,
      force: 0.64,
      size: 0.30,
      position: { x: 0, y: 0.3, z: 0 },
    },
    16.55
  );

  const st = {
    cardAlpha: 0,
    pill1: 0,
    pill2: 0,
    pill3: 0,
  };
  tl.to(st, { cardAlpha: 1, duration: 0.50, ease: 'power2.out' }, 16.55);
  tl.to(st, { pill1: 1, duration: 0.30, ease: 'back.out(1.7)' }, 16.90);
  sfx(tl, 'pop-soft', 16.90, { volume: 0.56, seed: 1 });
  tl.to(st, { pill2: 1, duration: 0.30, ease: 'back.out(1.7)' }, 17.30);
  sfx(tl, 'pop-soft', 17.30, { volume: 0.56, seed: 2 });
  tl.to(st, { pill3: 1, duration: 0.30, ease: 'back.out(1.7)' }, 17.70);
  sfx(tl, 'pop-soft', 17.70, { volume: 0.56, seed: 3 });

  player.add({
    zIndex: 10,
    render(ctx, t) {
      const info = grid.beatInfo(t);
      const qPulse = grid.pulse(t, 8.0);
      const bars = grid.eqBars(t, 16, t >= 19.0 ? clamp((20 - t) / 1.0, 0, 1) : 1.0);

      // Arena spotlight
      drawSpotlight(ctx, 960, 560, 760 + qPulse * 45, 360, t >= 4 && t < 11.5 ? '#ef4444' : PALETTE.blue, 0.05 + qPulse * 0.025);

      // Top HUD (y = 24..72)
      const actLabel =
        t < 4.0
          ? '01 · CHÀO SÂN & BLEND DÁNG'
          : t < 11.5
            ? '02 · VŨ KHÍ, SMEAR & HIT-STOP'
            : t < 16.5
              ? '03 · ĐỒNG BỘ BEAT 120 BPM'
              : '04 · CLOCKWORK STICKMAN v2';

      glyph(ctx, actLabel, 64, 46, {
        size: 16,
        weight: 700,
        family: FONT_MONO,
        color: PALETTE.amber,
        pill: 'rgba(229, 192, 123, 0.12)',
        pillBorder: 'rgba(229, 192, 123, 0.36)',
        pillPadX: 14,
        pillPadY: 6,
      });

      drawRect(ctx, 510, 36, 560, 6, { fill: '#1a1d24', stroke: false, radius: 3 });
      drawRect(ctx, 510, 36, 560 * clamp(t / 20, 0, 1), 6, { fill: PALETTE.amber, stroke: false, radius: 3 });
      glyph(ctx, `00:${String(Math.floor(t)).padStart(2, '0')} / 00:20  ·  120 BPM`, 790, 64, {
        size: 13,
        family: FONT_MONO,
        weight: 600,
        color: PALETTE.inkDim,
        align: 'center',
      });

      for (let b = 0; b < 4; b++) {
        const isOn = info.beatInBar === b;
        drawCircle(ctx, 1120 + b * 24, 43, isOn ? 6 + qPulse * 3 : 4, {
          fill: isOn ? (b === 0 ? PALETTE.amber : PALETTE.blue) : '#2a303d',
          stroke: false,
        });
      }

      for (let i = 0; i < bars.length; i++) {
        const bh = 4 + bars[i] * 28;
        drawRect(ctx, 1236 + i * 10, 54 - bh, 6, bh, {
          fill: i < 5 ? PALETTE.amber : i < 11 ? PALETTE.blue : PALETTE.green,
          stroke: false,
          radius: 2,
        });
      }

      glyph(ctx, 'STICKMAN SUITE v2', 1856, 46, {
        size: 14,
        weight: 700,
        family: FONT_MONO,
        color: PALETTE.inkDim,
        align: 'right',
        pill: 'rgba(255,255,255,0.04)',
        pillBorder: 'rgba(255,255,255,0.14)',
        pillPadX: 12,
        pillPadY: 5,
      });

      // Stage floor line
      drawLine(ctx, 160, floorY + 2, 1760, floorY + 2, {
        stroke: '#2b3242',
        lineWidth: 2.5,
      });

      // Speed rush lines when Blue sprints in (1.2s..2.5s)
      if (t >= 1.2 && t < 2.5) {
        drawSpeedLines(ctx, blue.x + 70, floorY - 88, Math.PI, (t - 1.2) / 1.3, {
          color: 'rgba(96, 165, 250, 0.42)',
        });
      }

      // Draw both stickmen tracks cleanly
      orangeTrack.draw(ctx, t);
      blueTrack.draw(ctx, t);

      // Impact flashes right on hit-stops
      flash(ctx, t - 5.50, 0.16, { x: 870, y: 615, radius: 340, color: '#fbbf24', maxAlpha: 0.22 });
      flash(ctx, t - 9.00, 0.18, { x: 1005, y: 600, radius: 380, color: '#22d3ee', maxAlpha: 0.24 });

      // Upper Showcase Card (16.5s - 20s) well above stickmen heads (y = 185..430)
      if (st.cardAlpha > 0.01) {
        glyph(ctx, 'CLOCKWORK STICKMAN SUITE v2', 960, 240, {
          size: 56,
          weight: 700,
          family: FONT_SANS,
          color: PALETTE.ink,
          align: 'center',
          alpha: st.cardAlpha,
          glow: PALETTE.blue,
        });
        const pills = [
          { text: '22+ DÁNG · POSE BLEND', val: st.pill1, x: 470, color: PALETTE.blue },
          { text: 'PROPS · SMEAR · HIT-STOP', val: st.pill2, x: 960, color: PALETTE.amber },
          { text: 'AUTO SFX × GEO-SOUND', val: st.pill3, x: 1450, color: PALETTE.green },
        ];
        pills.forEach((p) => {
          if (p.val > 0.01) {
            glyph(ctx, p.text, p.x, 345, {
              size: 24,
              weight: 700,
              family: FONT_MONO,
              color: p.color,
              align: 'center',
              alpha: p.val,
              pill: 'rgba(18, 21, 28, 0.9)',
              pillBorder: p.color,
              pillPadX: 22,
              pillPadY: 12,
            });
          }
        });
      }
    },
  });

  player.add(
    new SubtitleLayer({
      fontSize: 33,
      bottomOffset: 58,
      color: PALETTE.ink,
      highlightColor: PALETTE.amber,
      wordHighlight: true,
      segments: [
        { start: 0.1, end: 3.9, text: 'Stickman Suite v2: tự động chuyển dáng mượt, chạy lướt, tạo bụi và tự gắn đạo cụ.' },
        { start: 4.1, end: 8.6, text: 'Kiếm & gậy bám khớp IK 2 tay kèm vệt smear, tia va chạm và hiệu ứng hit-stop.' },
        { start: 8.7, end: 11.4, text: 'Mọi bước chân, cú vung và va chạm đều tự trích xuất âm thanh sang Geo-Sound.' },
        { start: 11.6, end: 16.4, text: 'Hai nhân vật đồng bộ điệu nhảy theo BeatGrid 120 BPM một cách hoàn toàn tất định.' },
        { start: 16.6, end: 19.9, text: 'Clockwork Stickman v2: sẵn sàng cho hoạt hình kể chuyện lẫn hành động mượt mà.' },
      ],
    })
  );

  player.bindTimeline(tl, t0);
  return tl;
}

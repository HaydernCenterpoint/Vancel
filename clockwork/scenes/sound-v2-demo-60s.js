import { createTimeline } from '../src/Timeline.js';
import { PALETTE } from '../src/palette.js';
import { geoCue, sfx } from '../src/layers/AudioLayer.js';
import { SubtitleLayer } from '../src/layers/SubtitleLayer.js';
import { createBeatGrid } from '../src/sfx/BeatGrid.js';
import { createStickmanTrack } from '../src/stickman/animator.js';
import { Stickman } from '../src/stickman/Stickman.js';
import { drawSpeedLines } from '../src/stickman/vfx.js';
import { FONT_MONO, FONT_SANS, drawTyped, flash, glyph } from '../src/effects/text.js';
import {
  drawCircle,
  drawLine,
  drawPolygon,
  drawRect,
  drawSpotlight,
} from '../src/mobject/Shapes.js';
import { clamp, lerp, mulberry32, smoothstep } from '../src/utils/math.js';

export const meta = {
  id: 'sound-v2-demo-60s',
  title: '60s Showcase — Physical Sound Engine v2',
  duration: 60.0,
  fps: 60,
  music: {
    bpm: 120,
    style: 'pi-groove',
    key: 'D',
    startAt: 44.0,
    gain: 0.44,
  },
};

const MAT_CARDS = [
  { id: 'wood', label: 'GỖ', en: 'WOOD', x: 240, color: '#d99b66', tAt: 10.40, bounce: false, size: 0.56, note: 'D4' },
  { id: 'metal', label: 'KIM LOẠI', en: 'METAL', x: 480, color: '#94a3b8', tAt: 11.95, bounce: false, size: 0.42, note: 'A4' },
  { id: 'glass', label: 'THỦY TINH', en: 'GLASS', x: 720, color: '#7dd3fc', tAt: 13.50, bounce: false, size: 0.30, note: 'D5' },
  { id: 'stone', label: 'ĐÁ', en: 'STONE', x: 960, color: '#a8a29e', tAt: 15.05, bounce: false, size: 0.72, note: 'G3' },
  { id: 'plastic', label: 'NHỰA', en: 'PLASTIC', x: 1200, color: '#f472b6', tAt: 16.60, bounce: true, size: 0.46, note: 'E4' },
  { id: 'rubber', label: 'CAO SU', en: 'RUBBER', x: 1440, color: '#fb923c', tAt: 18.15, bounce: true, size: 0.64, note: 'B3' },
  { id: 'cartoon', label: 'CARTOON', en: 'CARTOON', x: 1680, color: '#a78bfa', tAt: 19.70, bounce: true, size: 0.38, note: 'F#4' },
];

export default function soundV2Demo60s(player, { t0 = 0 } = {}) {
  const tl = createTimeline({ t0 });
  const cam = player.camera;
  const grid = createBeatGrid({ bpm: 120, beatsPerBar: 4, offset: 44.0 });

  const st = {
    // Act 1: Dry Studio Foley (0 - 10s)
    act1Alpha: 1,
    typedChars: 0,
    lineP: 0,
    badge1: 0,
    badge2: 0,
    badge3: 0,
    reelCount: 0,
    snapFlash: 0,

    // Act 2: 7 Physical Materials (10 - 22s)
    act2Alpha: 0,

    // Act 3: Continuous Contacts & Fracture (22 - 33s)
    act3Alpha: 0,
    rollProg: 0,
    fricProg: 0,
    stretchProg: 0,
    snapDone: 0,
    mergeProg: 0,
    breakProg: 0,

    // Act 4: Stickman Foley + Aeroacoustic Pass-Bys (33 - 44s)
    act4Alpha: 0,

    // Act 5: Beat-Locked Groove + Chime Pendulums (44 - 54s)
    act5Alpha: 0,

    // Act 6: Vibraphone Finale (54 - 60s)
    act6Alpha: 0,
    endCardAlpha: 0,
    pill1: 0,
    pill2: 0,
    pill3: 0,
  };

  // =========================================================================
  // ACT 1 (0.00s - 10.00s): Dry Studio Foley & UI (Zero BGM)
  // =========================================================================
  const heroStr = 'ÂM THANH VẬT LÝ';
  const typeTimes = [0.42, 0.58, 0.71, 0.92, 1.06, 1.24, 1.48, 1.62, 1.79, 2.02, 2.18, 2.36, 2.55, 2.74, 2.94];
  typeTimes.forEach((at, i) => {
    tl.set(st, { typedChars: i + 1 }, at);
    sfx(tl, 'key-tap', at, { volume: 0.52 + (i % 3) * 0.06, seed: i + 1, pan: lerp(-0.22, 0.22, i / typeTimes.length) });
  });

  // Pen stroke + tick/tock watch escapement
  tl.to(st, { lineP: 1, duration: 1.05, ease: 'power2.out' }, 3.45);
  sfx(tl, 'draw-stroke', 3.45, { dur: 0.95, volume: 0.58 });
  [3.6, 4.25, 4.9, 5.55].forEach((at, i) => {
    sfx(tl, 'clock-tick', at, { volume: 0.50, seed: i + 1, pan: -0.3 });
  });

  // 3 Minnaert bubble badges
  tl.to(st, { badge1: 1, duration: 0.30, ease: 'back.out(1.7)' }, 5.85);
  sfx(tl, 'pop', 5.85, { volume: 0.62, seed: 2, pan: -0.38 });
  tl.to(st, { badge2: 1, duration: 0.30, ease: 'back.out(1.7)' }, 6.60);
  sfx(tl, 'pop-soft', 6.60, { volume: 0.60, seed: 5, pan: 0 });
  tl.to(st, { badge3: 1, duration: 0.30, ease: 'back.out(1.7)' }, 7.35);
  sfx(tl, 'pop', 7.35, { volume: 0.62, seed: 8, pan: 0.38 });

  // Ratchet counter + finger snap transition
  tl.to(st, { reelCount: 44, duration: 0.65, ease: 'power2.out' }, 8.15);
  sfx(tl, 'reel-click', 8.15, { volume: 0.58, seed: 4 });
  sfx(tl, 'snap', 9.15, { volume: 0.72, seed: 9 });
  tl.to(st, { act1Alpha: 0, duration: 0.45, ease: 'power2.out' }, 9.45);

  // =========================================================================
  // ACT 2 (10.00s - 22.00s): 7 Physical Materials Drop & Restitution Bounce
  // =========================================================================
  tl.to(st, { act2Alpha: 1, duration: 0.40, ease: 'power2.out' }, 10.00);
  MAT_CARDS.forEach((m, idx) => {
    const panX = lerp(-3.8, 3.8, idx / (MAT_CARDS.length - 1));
    geoCue(
      tl,
      {
        interaction: m.bounce ? 'bounce' : 'collision',
        material: m.id,
        secondaryMaterial: 'wood',
        preset: 'realistic',
        quantize: false,
        reverbWet: 0.16,
        force: m.id === 'rubber' ? 0.78 : 0.74,
        size: m.size,
        position: { x: panX, y: -0.4, z: 0 },
      },
      m.tAt
    );
  });
  tl.to(st, { act2Alpha: 0, duration: 0.40, ease: 'power2.out' }, 21.50);

  // =========================================================================
  // ACT 3 (22.00s - 33.00s): Continuous Contacts & Shatter Fracture
  // =========================================================================
  tl.to(st, { act3Alpha: 1, duration: 0.40, ease: 'power2.out' }, 22.00);

  // 3A. Rolling sphere on plank (22.2s -> 24.8s)
  tl.to(st, { rollProg: 1, duration: 2.3, ease: 'power1.inOut' }, 22.3);
  geoCue(
    tl,
    {
      interaction: 'rolling',
      material: 'metal',
      secondaryMaterial: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.55,
      size: 0.35,
      velocity: 2.6,
      duration: 1.0,
      position: { x: -2.4, y: 0, z: 0 },
    },
    22.35
  );
  geoCue(
    tl,
    {
      interaction: 'rolling',
      material: 'metal',
      secondaryMaterial: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.55,
      size: 0.35,
      velocity: 2.2,
      duration: 1.0,
      position: { x: 2.2, y: 0, z: 0 },
    },
    23.45
  );

  // 3B. Stick-slip friction block on stone (25.0s -> 27.2s)
  tl.to(st, { fricProg: 1, duration: 1.8, ease: 'power2.inOut' }, 25.05);
  geoCue(
    tl,
    {
      interaction: 'friction',
      material: 'metal',
      secondaryMaterial: 'stone',
      preset: 'realistic',
      quantize: false,
      force: 0.65,
      size: 0.45,
      slipSpeed: 2.2,
      duration: 1.45,
      position: { x: -1.8, y: 0, z: 0 },
    },
    25.15
  );

  // 3C. Rubber stretch -> Plastic latch snap (27.4s -> 29.4s)
  tl.to(st, { stretchProg: 1, duration: 1.15, ease: 'power2.in' }, 27.45);
  geoCue(
    tl,
    {
      interaction: 'stretching',
      material: 'rubber',
      preset: 'satisfying',
      quantize: false,
      force: 0.68,
      size: 0.48,
      strain: 1.8,
      duration: 0.95,
      position: { x: 1.8, y: 0, z: 0 },
    },
    27.50
  );
  tl.set(st, { snapDone: 1 }, 28.75);
  geoCue(
    tl,
    {
      interaction: 'snapping',
      material: 'plastic',
      preset: 'satisfying',
      quantize: false,
      force: 0.72,
      size: 0.38,
      position: { x: 1.8, y: 0, z: 0 },
    },
    28.75
  );

  // 3D. Wood settle merge -> Glass prism shatter (29.6s -> 32.8s)
  tl.to(st, { mergeProg: 1, duration: 0.95, ease: 'power2.out' }, 29.60);
  geoCue(
    tl,
    {
      interaction: 'merging',
      material: 'wood',
      preset: 'realistic',
      quantize: false,
      force: 0.66,
      size: 0.46,
      position: { x: -2.2, y: 0, z: 0 },
    },
    29.75
  );
  tl.to(st, { breakProg: 1, duration: 1.5, ease: 'power2.out' }, 30.85);
  geoCue(
    tl,
    {
      interaction: 'breaking',
      material: 'glass',
      preset: 'realistic',
      quantize: false,
      reverbWet: 0.24,
      force: 0.88,
      size: 0.36,
      position: { x: 2.0, y: 0.2, z: 0 },
    },
    30.85
  );

  tl.to(st, { act3Alpha: 0, duration: 0.40, ease: 'power2.out' }, 32.55);

  // =========================================================================
  // ACT 4 (33.00s - 44.00s): Stickman Suite v2 + Floor Foley & Aero Pass-Bys
  // =========================================================================
  tl.to(st, { act4Alpha: 1, duration: 0.35, ease: 'power2.out' }, 33.00);

  const floorY = 740;
  const hitStops = [{ at: 41.35, dur: 0.055 }];

  const orange = new Stickman({
    x: 280,
    y: floorY,
    scale: 1.12,
    facing: 1,
    profile: 'orange',
    backLimbDim: 0.64,
    groundShadow: true,
    taper: true,
    scarf: { color: '#ef4444', length: 58, width: 6.5 },
  });
  const blue = new Stickman({
    x: 1660,
    y: floorY,
    scale: 1.12,
    facing: -1,
    profile: 'blue',
    backLimbDim: 0.64,
    groundShadow: true,
    taper: true,
  });

  const staff = { type: 'staff', color: '#e5c07b', accent: '#fc6c00', length: 132, socket: 'twoHand' };
  const sword = { type: 'sword', color: '#22d3ee', length: 90, socket: 'handR' };

  const orangeTrack = createStickmanTrack(
    orange,
    [
      { action: 'walk', start: 33.1, end: 35.1, fromX: 280, toX: 660, facing: 1, groundMaterial: 'wood' },
      { action: 'jump', start: 35.1, end: 36.0, x: 660, facing: 1, blendIn: 0.08, groundMaterial: 'wood' },
      { action: 'holdTwoHand', start: 36.0, end: 37.3, x: 660, facing: 1, blendIn: 0.14, prop: staff, opts: { tx: 710, ty: 615 } },
      { action: 'flip', start: 37.3, end: 38.6, fromX: 660, toX: 835, facing: 1, prop: staff, opts: { spins: 1, height: 145 }, smear: { socket: 'handR', color: '#e5c07b', width: 14 }, groundMaterial: 'wood' },
      { action: 'dodge', start: 38.6, end: 40.3, fromX: 835, toX: 785, facing: 1, blendIn: 0.10, prop: staff },
      { action: 'punch', start: 40.3, end: 42.1, fromX: 785, toX: 880, facing: 1, blendIn: 0.08, prop: { ...staff, socket: 'handR' }, smear: { socket: 'propTip', propSocket: 'handR', length: 74, color: '#fc6c00' }, hit: { at: 41.35, x: 960, y: 610, color: '#fbbf24', radius: 110, material: 'metal', force: 0.88 } },
      { action: 'shrug', start: 42.1, end: 44.0, fromX: 880, toX: 720, facing: 1, blendIn: 0.16 },
      { action: 'dance', start: 44.0, end: 54.0, x: 720, facing: 1, blendIn: 0.18, opts: { bpm: 120 } },
      { action: 'celebrate', start: 54.0, end: 60.0, fromX: 720, toX: 620, facing: 1, blendIn: 0.20 },
    ],
    { hitStops, groundMaterial: 'wood' }
  );

  const blueTrack = createStickmanTrack(
    blue,
    [
      { action: 'idle', start: 33.1, end: 35.5, x: 1660, facing: -1 },
      { action: 'run', start: 35.5, end: 37.0, fromX: 1660, toX: 1260, facing: -1, ease: 'power1.out', opts: { speed: 1.2 }, groundMaterial: 'stone' },
      { action: 'slide', start: 37.0, end: 37.9, fromX: 1260, toX: 1140, facing: -1, blendIn: 0.08, groundMaterial: 'stone' },
      { action: 'uppercut', start: 37.9, end: 39.7, fromX: 1140, toX: 985, facing: -1, blendIn: 0.10, prop: sword, smear: { socket: 'propTip', propSocket: 'handR', length: 86, color: '#22d3ee' } },
      { action: 'block', start: 39.7, end: 41.2, fromX: 985, toX: 1030, facing: -1, blendIn: 0.10, prop: sword },
      { action: 'hitReact', start: 41.2, end: 42.4, fromX: 1030, toX: 1200, facing: -1, blendIn: 0.06, prop: sword },
      { action: 'idle', start: 42.4, end: 44.0, x: 1200, facing: -1, blendIn: 0.16 },
      { action: 'dance', start: 44.0, end: 54.0, x: 1200, facing: -1, blendIn: 0.18, opts: { bpm: 120 } },
      { action: 'celebrate', start: 54.0, end: 60.0, fromX: 1200, toX: 1300, facing: -1, blendIn: 0.20 },
    ],
    { hitStops, groundMaterial: 'stone' }
  );

  orangeTrack.bindAudio(tl);
  blueTrack.bindAudio(tl);

  // Showcase explicit aeroacoustic pass-bys during combat swings
  sfx(tl, 'swish', 38.65, { align: 'apex', dur: 0.22, volume: 0.62, pan: 0.1 });
  sfx(tl, 'whoosh-big', 41.35, { align: 'apex', dur: 0.56, volume: 0.64, pan: 0 });
  cam.shake({ intensity: 14, duration: 0.26, freq: 44, at: t0 + 41.35 });

  // =========================================================================
  // ACT 5 (44.00s - 54.00s): Physical 120 BPM Groove + Pentatonic Chime Pendulum
  // =========================================================================
  tl.to(st, { act4Alpha: 0.18, act5Alpha: 1, duration: 0.45, ease: 'power2.out' }, 44.00);

  const pendulumSpecs = [
    { note: 'D4', mat: 'wood', size: 0.62 },
    { note: 'E4', mat: 'metal', size: 0.52 },
    { note: 'F#4', mat: 'glass', size: 0.42 },
    { note: 'A4', mat: 'metal', size: 0.34 },
    { note: 'B4', mat: 'glass', size: 0.28 },
    { note: 'D5', mat: 'metal', size: 0.22 },
  ];

  // Strike pendulums on rhythmic beats 45.0s -> 53.0s
  for (let b = 0; b < 16; b++) {
    const at = 45.0 + b * 0.5;
    const pIdx = b < 6 ? b : (b * 3 + 1) % pendulumSpecs.length;
    const spec = pendulumSpecs[pIdx];
    const panX = lerp(-3.2, 3.2, pIdx / (pendulumSpecs.length - 1));
    geoCue(
      tl,
      {
        interaction: 'collision',
        material: spec.mat,
        preset: 'musical',
        scale: 'majorPentatonic',
        rootNote: 'D4',
        note: spec.note,
        quantize: true,
        reverbWet: 0.28,
        force: b % 2 === 0 ? 0.62 : 0.46,
        size: spec.size,
        position: { x: panX, y: 0.2, z: 0 },
      },
      at
    );
  }

  // =========================================================================
  // ACT 6 (54.00s - 60.00s): Vibraphone Chord Reveal & Summary
  // =========================================================================
  tl.to(st, { act5Alpha: 0, act6Alpha: 1, endCardAlpha: 1, duration: 0.55, ease: 'power2.out' }, 54.00);
  sfx(tl, 'chord-reveal', 54.25, { note: 'D3', volume: 0.76, dur: 2.4 });
  sfx(tl, 'chime', 55.90, { note: 'A5', volume: 0.62, dur: 1.8 });

  tl.to(st, { pill1: 1, duration: 0.32, ease: 'back.out(1.7)' }, 55.20);
  sfx(tl, 'pop-soft', 55.20, { volume: 0.52, seed: 3 });
  tl.to(st, { pill2: 1, duration: 0.32, ease: 'back.out(1.7)' }, 55.65);
  sfx(tl, 'pop-soft', 55.65, { volume: 0.52, seed: 4 });
  tl.to(st, { pill3: 1, duration: 0.32, ease: 'back.out(1.7)' }, 56.10);
  sfx(tl, 'pop-soft', 56.10, { volume: 0.52, seed: 5 });

  // =========================================================================
  // RENDER STAGE
  // =========================================================================
  player.add({
    zIndex: 10,
    render(ctx, t) {
      const musicOn = t >= 44.0 && t < 59.2;
      const qPulse = musicOn ? grid.pulse(t, 8.0) : 0;
      const bars = musicOn ? grid.eqBars(t, 16, t >= 58.0 ? clamp((60 - t) / 2.0, 0, 1) : 1.0) : new Float32Array(16);

      drawSpotlight(ctx, 960, 500, 760 + qPulse * 50, 420, t >= 44.0 ? PALETTE.amber : PALETTE.blue, 0.045 + qPulse * 0.025);

      // Top HUD bar (y = 24..72)
      const acts = [
        { start: 0, end: 10, label: '01 · FOLEY & UI (DRY)' },
        { start: 10, end: 22, label: '02 · 7 VẬT LIỆU MODAL' },
        { start: 22, end: 33, label: '03 · LĂN · MA SÁT · VỠ KÍNH' },
        { start: 33, end: 44, label: '04 · STICKMAN v2 & VÚT GIÓ' },
        { start: 44, end: 54, label: '05 · GROOVE VẬT LÝ 120 BPM' },
        { start: 54, end: 60, label: '06 · SOUND ENGINE v2' },
      ];
      const curAct = acts.find((a) => t >= a.start && t < a.end) || acts[acts.length - 1];

      glyph(ctx, curAct.label, 64, 46, {
        size: 16,
        weight: 700,
        family: FONT_MONO,
        color: PALETTE.blue,
        pill: 'rgba(122, 162, 247, 0.12)',
        pillBorder: 'rgba(122, 162, 247, 0.36)',
        pillPadX: 14,
        pillPadY: 6,
      });

      drawRect(ctx, 510, 36, 560, 6, { fill: '#1a1d24', stroke: false, radius: 3 });
      drawRect(ctx, 510, 36, 560 * clamp(t / 60, 0, 1), 6, { fill: PALETTE.amber, stroke: false, radius: 3 });
      glyph(ctx, `00:${String(Math.floor(t)).padStart(2, '0')} / 01:00  ·  ${t < 44 ? 'FOLEY KHÔNG NHẠC NỀN' : 'GROOVE VẬT LÝ 120 BPM'}`, 790, 64, {
        size: 13,
        family: FONT_MONO,
        weight: 600,
        color: PALETTE.inkDim,
        align: 'center',
      });

      if (musicOn) {
        const info = grid.beatInfo(t);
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
      }

      glyph(ctx, 'PHYSICAL SOUND ENGINE v2', 1856, 46, {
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

      // ---------------------------------------------------------------------
      // ACT 1: Dry Foley & UI (0 - 10s)
      // ---------------------------------------------------------------------
      if (st.act1Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act1Alpha;

        drawTyped(ctx, heroStr, 960, 320, {
          chars: st.typedChars,
          size: 86,
          weight: 700,
          family: FONT_SANS,
          align: 'center',
          centerFull: true,
          time: t,
          color: PALETTE.ink,
        });

        if (st.lineP > 0.01) {
          drawLine(ctx, 560, 360, 560 + 800 * st.lineP, 360, {
            stroke: PALETTE.amber,
            lineWidth: 4,
            glow: PALETTE.amber,
          });
        }

        const badges = [
          { text: 'HERTZ CONTACT', sub: 'Xung lực đàn hồi thực', val: st.badge1, x: 470, col: PALETTE.blue },
          { text: 'MODAL RESONATORS', sub: '30–120 mode phân rã theo tần số', val: st.badge2, x: 960, col: PALETTE.amber },
          { text: 'FFT STUDIO ROOM', sub: 'Phản xạ sớm + phòng âm thực', val: st.badge3, x: 1450, col: PALETTE.green },
        ];
        badges.forEach((b) => {
          if (b.val > 0.01) {
            drawRect(ctx, b.x - 190, 440, 380, 120, {
              fill: 'rgba(18, 22, 30, 0.9)',
              stroke: b.col,
              lineWidth: 2,
              radius: 14,
              alpha: b.val,
            });
            glyph(ctx, b.text, b.x, 488, { size: 24, weight: 700, family: FONT_MONO, color: b.col, align: 'center', alpha: b.val });
            glyph(ctx, b.sub, b.x, 526, { size: 18, color: PALETTE.inkDim, align: 'center', alpha: b.val });
          }
        });

        if (st.reelCount > 0.5) {
          glyph(ctx, `SỐ PARTIAL KIM LOẠI: ${Math.round(st.reelCount)} MODES`, 960, 675, {
            size: 28,
            weight: 700,
            family: FONT_MONO,
            color: PALETTE.ink,
            align: 'center',
          });
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 2: 7 Physical Materials Bench (10 - 22s)
      // ---------------------------------------------------------------------
      if (st.act2Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act2Alpha;

        const benchY = 695;
        drawLine(ctx, 130, benchY, 1790, benchY, { stroke: '#334155', lineWidth: 3 });

        MAT_CARDS.forEach((m, idx) => {
          const hitAge = t - m.tAt;
          let objY = benchY - 290;
          if (hitAge >= -0.35 && hitAge < 0) {
            const u = (hitAge + 0.35) / 0.35;
            objY = lerp(benchY - 290, benchY - 40, u * u);
          } else if (hitAge >= 0) {
            const bounceAmp = m.id === 'rubber' ? 120 : m.id === 'cartoon' ? 105 : m.id === 'plastic' ? 68 : 26;
            const bounceFreq = m.id === 'rubber' ? 4.2 : 6.0;
            const decay = Math.exp(-hitAge * (m.bounce ? 1.8 : 4.5));
            objY = benchY - 40 - Math.abs(Math.sin(hitAge * Math.PI * bounceFreq)) * bounceAmp * decay;
          }

          // Expanding sound ripple on bench impact
          if (hitAge >= 0 && hitAge < 1.1) {
            const u = hitAge / 1.1;
            drawCircle(ctx, m.x, benchY, 20 + u * 95, {
              stroke: m.color,
              lineWidth: (1 - u) * 3.5,
              alpha: 1 - u,
            });
          }

          // Draw geometric shape per material
          if (idx % 2 === 0) {
            drawCircle(ctx, m.x, objY, 34, {
              fill: `${m.color}33`,
              stroke: m.color,
              lineWidth: 3,
              glow: hitAge >= 0 && hitAge < 0.4 ? m.color : false,
            });
          } else {
            drawRect(ctx, m.x - 32, objY - 32, 64, 64, {
              fill: `${m.color}33`,
              stroke: m.color,
              lineWidth: 3,
              radius: 8,
            });
          }

          // Ringing modal bar indicator beneath bench
          const ringAmp = hitAge >= 0 ? Math.exp(-hitAge * (m.id === 'metal' ? 0.9 : m.id === 'glass' ? 1.2 : 2.8)) : 0;
          for (let bar = 0; bar < 5; bar++) {
            const bh = 8 + ringAmp * (78 - bar * 12) * (0.65 + 0.35 * Math.sin(hitAge * (16 + bar * 9)));
            drawRect(ctx, m.x - 30 + bar * 13, benchY + 26, 8, Math.max(4, bh), {
              fill: m.color,
              stroke: false,
              radius: 2,
              alpha: 0.35 + ringAmp * 0.65,
            });
          }

          glyph(ctx, m.label, m.x, benchY + 142, { size: 22, weight: 700, color: m.color, align: 'center' });
          glyph(ctx, m.en, m.x, benchY + 172, { size: 14, weight: 600, family: FONT_MONO, color: PALETTE.inkDim, align: 'center' });
        });

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 3: Rolling, Friction, Stretching/Snapping, Merging/Breaking (22 - 33s)
      // ---------------------------------------------------------------------
      if (st.act3Alpha > 0.005) {
        ctx.save();
        ctx.globalAlpha *= st.act3Alpha;

        // 4 clean quadrants on the studio bench
        // Top-Left: Rolling Steel on Wood
        drawRect(ctx, 180, 175, 730, 290, { fill: 'rgba(18,22,30,0.85)', stroke: '#2c3548', radius: 16 });
        glyph(ctx, '01 · ROLLING (Cầu thép lăn trên gỗ)', 215, 222, { size: 22, weight: 700, font: null, family: FONT_MONO, color: PALETTE.blue });
        drawLine(ctx, 240, 395, 850, 395, { stroke: '#d99b66', lineWidth: 6 });
        const rollX = lerp(280, 810, st.rollProg);
        drawCircle(ctx, rollX, 365, 27, { fill: 'rgba(148,163,184,0.35)', stroke: '#e2e8f0', lineWidth: 3 });

        // Top-Right: Friction Metal on Stone
        drawRect(ctx, 1010, 175, 730, 290, { fill: 'rgba(18,22,30,0.85)', stroke: '#2c3548', radius: 16 });
        glyph(ctx, '02 · FRICTION (Stick-Slip trên đá)', 1045, 222, { size: 22, weight: 700, family: FONT_MONO, color: PALETTE.amber });
        drawLine(ctx, 1070, 395, 1680, 395, { stroke: '#a8a29e', lineWidth: 8 });
        const fricX = lerp(1110, 1590, st.fricProg);
        drawRect(ctx, fricX, 340, 68, 50, { fill: 'rgba(229,192,123,0.28)', stroke: PALETTE.amber, lineWidth: 3, radius: 6 });

        // Bottom-Left: Elastic Stretch -> Snap
        drawRect(ctx, 180, 505, 730, 290, { fill: 'rgba(18,22,30,0.85)', stroke: '#2c3548', radius: 16 });
        glyph(ctx, '03 · STRETCHING → SNAPPING', 215, 552, { size: 22, weight: 700, family: FONT_MONO, color: '#fb923c' });
        const pullW = lerp(120, 440, st.stretchProg);
        drawRect(ctx, 300, 650, pullW, 34, {
          fill: st.snapDone ? 'rgba(82,183,136,0.35)' : 'rgba(251,146,60,0.35)',
          stroke: st.snapDone ? PALETTE.green : '#fb923c',
          lineWidth: 3,
          radius: 17,
        });

        // Bottom-Right: Wood Merge -> Glass Shatter
        drawRect(ctx, 1010, 505, 730, 290, { fill: 'rgba(18,22,30,0.85)', stroke: '#2c3548', radius: 16 });
        glyph(ctx, '04 · MERGING → BREAKING (Vỡ mảnh kính)', 1045, 552, { size: 22, weight: 700, family: FONT_MONO, color: '#7dd3fc' });
        const mGap = lerp(90, 0, st.mergeProg);
        drawRect(ctx, 1140 - mGap, 665, 58, 58, { fill: 'rgba(217,155,102,0.35)', stroke: '#d99b66', lineWidth: 2.5, radius: 6 });
        drawRect(ctx, 1198 + mGap, 665, 58, 58, { fill: 'rgba(217,155,102,0.35)', stroke: '#d99b66', lineWidth: 2.5, radius: 6 });

        if (st.breakProg <= 0.01) {
          drawPolygon(ctx, [{ x: 1520, y: 635 }, { x: 1560, y: 715 }, { x: 1480, y: 715 }], {
            fill: 'rgba(125,211,252,0.32)',
            stroke: '#7dd3fc',
            lineWidth: 3,
          });
        } else {
          const rng = mulberry32(77);
          for (let s = 0; s < 10; s++) {
            const ang = (s / 10) * Math.PI * 2 + rng() * 0.4;
            const dist = st.breakProg * (65 + rng() * 65);
            const sx = 1520 + Math.cos(ang) * dist;
            const sy = 675 + Math.sin(ang) * dist * 0.65 + st.breakProg * st.breakProg * 45;
            drawPolygon(
              ctx,
              [{ x: sx, y: sy - 10 }, { x: sx + 10, y: sy + 9 }, { x: sx - 9, y: sy + 7 }],
              { fill: 'rgba(125,211,252,0.55)', stroke: '#bae6fd', lineWidth: 1.5, alpha: 1 - st.breakProg * 0.7 }
            );
          }
        }

        ctx.restore();
      }

      // ---------------------------------------------------------------------
      // ACT 4 & 5: Split Floor Stickman Foley + 120 BPM Dance & Pendulums (33 - 60s)
      // ---------------------------------------------------------------------
      if (t >= 33.0) {
        // Split floor: Wood left, Stone right
        drawLine(ctx, 160, floorY + 2, 950, floorY + 2, { stroke: '#d99b66', lineWidth: 4 });
        drawLine(ctx, 970, floorY + 2, 1760, floorY + 2, { stroke: '#94a3b8', lineWidth: 4 });

        if (st.act4Alpha > 0.05) {
          glyph(ctx, 'SÀN GỖ (WOOD FLOOR)', 400, floorY + 40, { size: 17, weight: 700, family: FONT_MONO, color: '#d99b66', align: 'center', alpha: st.act4Alpha });
          glyph(ctx, 'SÀN ĐÁ (STONE FLOOR)', 1520, floorY + 40, { size: 17, weight: 700, family: FONT_MONO, color: '#94a3b8', align: 'center', alpha: st.act4Alpha });
        }

        if (t >= 35.5 && t < 37.0) {
          drawSpeedLines(ctx, blue.x + 65, floorY - 88, Math.PI, (t - 35.5) / 1.5, { color: 'rgba(96,165,250,0.4)' });
        }

        orangeTrack.draw(ctx, t);
        blueTrack.draw(ctx, t);
        flash(ctx, t - 41.35, 0.18, { x: 960, y: 610, radius: 360, color: '#fbbf24', maxAlpha: 0.24 });

        // Act 5 Pentatonic Pendulums (44 - 54s)
        if (st.act5Alpha > 0.01) {
          ctx.save();
          ctx.globalAlpha *= st.act5Alpha;
          pendulumSpecs.forEach((p, idx) => {
            const px = 460 + idx * 200;
            const py = 250;
            const swing = Math.sin(t * Math.PI * 2 + idx * 0.7) * 32;
            drawLine(ctx, px, 140, px + swing * 0.5, py, { stroke: '#334155', lineWidth: 2 });
            drawCircle(ctx, px + swing * 0.5, py, 24 + qPulse * 4, {
              fill: idx % 2 === 0 ? 'rgba(229,192,123,0.22)' : 'rgba(122,162,247,0.22)',
              stroke: idx % 2 === 0 ? PALETTE.amber : PALETTE.blue,
              lineWidth: 3,
              glow: qPulse > 0.5 ? (idx % 2 === 0 ? PALETTE.amber : PALETTE.blue) : false,
            });
            glyph(ctx, p.note, px + swing * 0.5, py + 48, { size: 18, weight: 700, family: FONT_MONO, color: PALETTE.ink, align: 'center' });
          });
          ctx.restore();
        }

        // Act 6 Summary Card (54 - 60s)
        if (st.endCardAlpha > 0.01) {
          glyph(ctx, 'PHYSICAL SOUND ENGINE v2', 960, 235, {
            size: 58,
            weight: 700,
            family: FONT_SANS,
            color: PALETTE.ink,
            align: 'center',
            alpha: st.endCardAlpha,
            glow: PALETTE.amber,
          });
          glyph(ctx, '100% Mô Hình Vật Lý Thủ Tục — Không Dùng Audio Ngoài', 960, 295, {
            size: 24,
            weight: 500,
            color: PALETTE.inkDim,
            align: 'center',
            alpha: st.endCardAlpha,
          });

          const pills = [
            { text: 'HERTZ + MODAL', val: st.pill1, x: 520, color: PALETTE.blue },
            { text: 'STICK-SLIP + AERO', val: st.pill2, x: 960, color: PALETTE.amber },
            { text: 'FFT ROOM + ITD', val: st.pill3, x: 1400, color: PALETTE.green },
          ];
          pills.forEach((p) => {
            if (p.val > 0.01) {
              glyph(ctx, p.text, p.x, 380, {
                size: 24,
                weight: 700,
                family: FONT_MONO,
                color: p.color,
                align: 'center',
                alpha: p.val,
                pill: 'rgba(18,22,30,0.9)',
                pillBorder: p.color,
                pillPadX: 22,
                pillPadY: 12,
              });
            }
          });
        }
      }
    },
  });

  // Vietnamese Subtitles
  player.add(
    new SubtitleLayer({
      fontSize: 33,
      bottomOffset: 58,
      color: PALETTE.ink,
      highlightColor: PALETTE.amber,
      wordHighlight: true,
      segments: [
        { start: 0.2, end: 5.5, text: 'Phím gõ, đồng hồ cơ và tiếng bật bọt khí Minnaert — sạch sẽ không lẫn nhạc nền.' },
        { start: 5.7, end: 9.8, text: 'Mỗi phát âm là một xung lực Hertz đi qua hàng chục mode rung của vật liệu thực.' },
        { start: 10.1, end: 15.8, text: 'Cùng một lực thả, nhưng gỗ, kim loại, thủy tinh và đá có thời gian vang khác hẳn nhau.' },
        { start: 16.0, end: 21.6, text: 'Nhựa, cao su và cartoon đàn hồi bật nảy theo đúng định luật gia tốc rơi tự do.' },
        { start: 22.1, end: 27.2, text: 'Cầu thép lăn trên bề mặt gồ ghề tạo tiếng rền, còn kim loại trượt trên đá tạo rít stick-slip.' },
        { start: 27.4, end: 32.6, text: 'Dây cao su căng tăng tần số theo lực kéo, rồi mảnh kính vỡ văng rải rác trong phòng âm FFT.' },
        { start: 33.1, end: 38.4, text: 'Bước chân Stickman tự đổi âm sắc khi đi trên sàn gỗ sang chạy trượt trên sàn đá.' },
        { start: 38.6, end: 43.8, text: 'Cú vung gậy và kiếm sinh xoáy khí Strouhal kèm dịch Doppler hoàn toàn theo vật lý.' },
        { start: 44.1, end: 53.8, text: 'Khi ghép với trống màng thật và thanh vibraphone ở 120 BPM, âm thanh hòa quyện tự nhiên.' },
        { start: 54.0, end: 59.8, text: 'Clockwork × Geo-Sound v2: hoàn toàn thủ tục, không sample thu sẵn, sẵn sàng cho kiểm tra thực tế.' },
      ],
    })
  );

  player.bindTimeline(tl, t0);
  return tl;
}

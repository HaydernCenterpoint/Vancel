/**
 * SoundForge — 21 physically modelled SFX recipes (48 kHz stereo, pure JS).
 *
 * Every recipe is a small "scene" built from the shared physical core in @clockwork/geo-sound:
 * modal resonators driven by Hertzian contacts, stick-slip friction, aeroacoustic pass-bys,
 * Minnaert bubbles, then placed in stereo (ITD/ILD/head shadow) and in a procedural room.
 * Sounds ring for as long as physics says (no fixed truncation) unless `opts.dur` is given,
 * and every seed is a slightly different take (strike point, detune, contact time, timing).
 */

import { DEFAULT_SR, clamp, noteToHz } from './dsp.js';
import * as P from '../../../geo-sound/dist/physical/index.js';

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function ctx(opts, salt) {
  const sr = opts.sr || DEFAULT_SR;
  return { sr, rng: P.createRng((opts.seed ?? 1) * 7919 + salt * 104729) };
}

/** Pitch multiplier from opts.pitch / opts.note relative to a reference frequency. */
function pitchMul(opts, refHz, lo = 0.4, hi = 2.5) {
  if (opts.pitch != null) return clamp(noteToHz(opts.pitch, refHz) / refHz, lo, hi);
  if (opts.note != null) return clamp(noteToHz(opts.note, refHz) / refHz, lo, hi);
  return 1;
}

function resolveHz(opts, fallback) {
  if (opts.pitch != null) return noteToHz(opts.pitch, noteToHz(fallback));
  if (opts.note != null) return noteToHz(opts.note, noteToHz(fallback));
  return noteToHz(fallback);
}

/** Mono -> stereo + room. */
function place(mono, opts, { sr, room = 'studio', wet = 0.12, pan = 0, seed = 1 }) {
  return P.finish(mono, { sr, pan: clamp((opts.pan ?? 0) + pan, -1, 1), room, wet, seed });
}

/** Add a mono source into a stereo bus at time `at` (s). */
function layer(bus, mono, at = 0, gain = 1, pan = 0) {
  P.placeMono(bus, mono, { at, gain, pan });
}

function balance(st, pan) {
  const p = clamp(pan ?? 0, -1, 1);
  if (Math.abs(p) < 1e-3) return st;
  const th = ((p + 1) * Math.PI) / 4;
  const gL = Math.cos(th) * Math.SQRT2;
  const gR = Math.sin(th) * Math.SQRT2;
  for (let i = 0; i < st.left.length; i++) {
    st.left[i] *= gL;
    st.right[i] *= gR;
  }
  return st;
}

/** Respect an explicit duration: crop with a natural-length fade, or pad. Otherwise trim silence. */
function fitDuration(st, dur) {
  if (dur == null) return P.trimTail(st, -66);
  const n = Math.max(32, Math.round(dur * st.sr));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  left.set(st.left.subarray(0, Math.min(n, st.left.length)));
  right.set(st.right.subarray(0, Math.min(n, st.right.length)));
  const out = { left, right, sr: st.sr };
  if (st.left.length > n) P.fadeOutTail(out, Math.min(120, dur * 1000 * 0.18));
  return out;
}

function speedProfile(peak, dur, { accel = 0.25, wobble = 0.12, rng } = {}) {
  const ph = rng ? rng() * 6.28 : 0;
  return (t) => {
    const u = clamp(t / dur, 0, 1);
    const env = Math.sin(Math.PI * Math.pow(u, accel * 2 + 0.5));
    return Math.max(0, peak * env * (1 + wobble * Math.sin(ph + u * 23)));
  };
}

// ---------------------------------------------------------------------------
// metadata
// ---------------------------------------------------------------------------

const meta = (name, family, description, defaultDur, extra = {}) => ({
  name,
  family,
  description,
  defaultDur,
  supportsPitch: true,
  supportsApex: false,
  fadeInMs: 0.3,
  fadeOutMs: 6.0,
  ...extra,
});

export const RECIPE_META = {
  'key-tap': meta('key-tap', 'typing', 'Mechanical key: fingertip touch, keycap bottom-out, case thock, spring ping', 0.12),
  whoosh: meta('whoosh', 'transition', 'Aeroacoustic pass-by of a swung stick: Strouhal tone, v^3 loudness, Doppler, moving stereo', 0.24, { supportsApex: true, fadeInMs: 2, fadeOutMs: 8 }),
  'whoosh-big': meta('whoosh-big', 'transition', 'Large surface (cloth/board) sweeping past: broadband air push with low body', 0.56, { supportsApex: true, fadeInMs: 3, fadeOutMs: 12 }),
  swish: meta('swish', 'transition', 'Thin rod / blade flick: tonal vortex whistle with Doppler', 0.16, { supportsApex: true, fadeInMs: 1.5, fadeOutMs: 6 }),
  'hammer-hit': meta('hammer-hit', 'impact', 'Steel hammer on a wooden workbench: Hertz contact, wood modes, damped head ring, room', 0.6),
  pop: meta('pop', 'ui', 'Mouth pop modelled as a Minnaert cavity bubble with rising pitch and lip release', 0.1),
  'pop-soft': meta('pop-soft', 'ui', 'Softer, rounder bubble pop for subtle badges and labels', 0.1),
  tick: meta('tick', 'ui', 'Small hard-plastic click: tiny shell modes struck by metal', 0.06),
  'clock-tick': meta('clock-tick', 'foley', 'Watch escapement: brass pallet click, case resonance, exit click (tick/tock alternates by seed)', 0.1),
  snap: meta('snap', 'ui', 'Finger snap: skin slide, palm-cavity compression pop, thenar thump', 0.16),
  'draw-stroke': meta('draw-stroke', 'foley', 'Pen on paper: stick-slip friction through paper + desk modes with fibre grit', 0.26, { fadeInMs: 2, fadeOutMs: 10 }),
  'strike-slash': meta('strike-slash', 'transition', 'Fast strike-through pen stroke with hand air flick', 0.2, { supportsApex: true, fadeInMs: 1, fadeOutMs: 8 }),
  'reel-click': meta('reel-click', 'ui', 'Detent ratchet: metal pawl over gear teeth in a plastic housing, decelerating', 0.12),
  chime: meta('chime', 'tonal', 'Vibraphone-style tuned steel bar (1:4:10) struck with a felt mallet, damped', 1.8, { fadeInMs: 1.5, fadeOutMs: 20 }),
  'chord-reveal': meta('chord-reveal', 'tonal', 'Strummed add9 voicing on tuned bars with human timing and velocity', 2.0, { fadeInMs: 3, fadeOutMs: 30 }),
  'sub-drop': meta('sub-drop', 'impact', 'Large drum: felt beater, tension-modulated pitch fall, shell resonance', 0.9, { fadeInMs: 1, fadeOutMs: 25 }),
  riser: meta('riser', 'transition', 'Reversed metal-plate crash with an accelerating air rush', 0.65, { supportsApex: true, fadeInMs: 3, fadeOutMs: 4 }),
  step: meta('step', 'foley', 'Footstep: heel strike, toe roll-down and sole scuff on a resonant floor', 0.3),
  jump: meta('jump', 'foley', 'Take-off: sole push/scuff, clothing rustle, body air movement', 0.3),
  land: meta('land', 'foley', 'Two-foot landing: staggered heel impacts, body thump into floor, cloth', 0.4),
  'error-buzz': meta('error-buzz', 'ui', 'Electromechanical buzzer: armature hammering a brass plate at mains rate', 0.24, { fadeInMs: 1.5, fadeOutMs: 10 }),
  'chalk-write': meta('chalk-write', 'foley', 'Chalk stick writing on a slate board: brittle stick-slip with board resonance and occasional squeak', 0.5, { fadeInMs: 2, fadeOutMs: 12 }),
  'erase-rub': meta('erase-rub', 'foley', 'Felt eraser rubbing a board: broad soft friction with cloth body, strongly damped highs', 0.6, { fadeInMs: 3, fadeOutMs: 14 }),
  'paper-slide': meta('paper-slide', 'foley', 'Paper sheet sliding across a desk: light fibre grit with airy top-end', 0.35, { fadeInMs: 2, fadeOutMs: 10 }),
  'place-soft': meta('place-soft', 'impact', 'Object gently set down: seating slide, low body thump, tiny settle rattle, cloth touch', 0.35),
  'swell-emphasis': meta('swell-emphasis', 'tonal', 'Warm tonal emphasis swell: reversed felt-bell bloom rising into a soft tuned-bar accent at apex', 1.2, { supportsApex: true, fadeInMs: 4, fadeOutMs: 24 }),
  'bubble-rise': meta('bubble-rise', 'ui', 'Ascending Minnaert bubble cluster for group/list appearances (3-5 rising pops)', 0.5, { fadeInMs: 1, fadeOutMs: 8 }),
};

// ---------------------------------------------------------------------------
// recipes
// ---------------------------------------------------------------------------

function passBy(opts, salt, cfg) {
  const c = ctx(opts, salt);
  const dur = Math.max(0.06, opts.dur ?? (opts.apex != null ? Math.max(cfg.defaultDur, opts.apex + 0.16) : cfg.defaultDur));
  const apex = opts.apex != null ? clamp(Number(opts.apex), 0.015, dur - 0.015) : dur * cfg.apexFrac;
  const st = P.renderPassBy({
    ...c,
    dur,
    apex,
    speed: cfg.speed * c.rng.range(0.92, 1.08),
    swing: Math.max(0.03, dur * cfg.swingFrac),
    diameter: cfg.diameter * c.rng.range(0.85, 1.15),
    distance: cfg.distance,
    tonal: cfg.tonal,
    body: cfg.body,
    direction: (opts.pan ?? 0) < 0 ? -1 : c.rng() < 0.5 ? 1 : -1,
    width: cfg.width ?? 0.8,
    pitch: pitchMul(opts, 440, 0.4, 2.5),
  });
  return balance(P.applyRoom(st, { preset: cfg.room, wet: cfg.wet, seed: opts.seed ?? 1 }), opts.pan);
}

export const RECIPES = {
  'key-tap': (opts = {}) => {
    const c = ctx(opts, 1);
    const mono = P.keyPress({ ...c, pitch: pitchMul(opts, 440), force: c.rng.range(0.6, 0.85) });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.07, seed: opts.seed }), opts.dur);
  },

  whoosh: (opts = {}) => passBy(opts, 2, {
    defaultDur: RECIPE_META.whoosh.defaultDur, apexFrac: 0.5, speed: 15, swingFrac: 0.3,
    diameter: 0.02, distance: 0.55, tonal: 0.3, body: 0.15, room: 'studio', wet: 0.09,
  }),

  'whoosh-big': (opts = {}) => passBy(opts, 3, {
    defaultDur: RECIPE_META['whoosh-big'].defaultDur, apexFrac: 0.5, speed: 9.5, swingFrac: 0.36,
    diameter: 0.22, distance: 0.85, tonal: 0.06, body: 0.75, room: 'room', wet: 0.12, width: 0.95,
  }),

  swish: (opts = {}) => passBy(opts, 4, {
    defaultDur: RECIPE_META.swish.defaultDur, apexFrac: 0.45, speed: 24, swingFrac: 0.22,
    diameter: 0.006, distance: 0.45, tonal: 0.6, body: 0, room: 'studio', wet: 0.07, width: 0.6,
  }),

  'hammer-hit': (opts = {}) => {
    const c = ctx(opts, 5);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(1.2, c.sr);
    layer(st, P.impact({ ...c, material: 'wood', f0: 165 * pm, force: 1, striker: 'metal', rattle: 0.15, damping: 1.2 }));
    layer(st, P.impact({ ...c, material: 'metal', f0: 1850 * pm, force: 0.35, striker: 'wood', damping: 7, click: 0 }), 0.0004, 0.55);
    layer(st, P.impact({ ...c, material: 'desk', f0: 82 * pm, force: 0.6, striker: 'wood', click: 0 }), 0.0008, 0.5);
    const out = balance(P.applyRoom(st, { preset: 'studio', wet: 0.16, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur);
  },

  pop: (opts = {}) => {
    const c = ctx(opts, 6);
    const f0 = (opts.pitch != null || opts.note != null ? resolveHz(opts, 520) : 520) * c.rng.range(0.95, 1.05);
    const mono = P.bubble({ ...c, f0, rise: c.rng.range(0.13, 0.19) });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.09, seed: opts.seed }), opts.dur);
  },

  'pop-soft': (opts = {}) => {
    const c = ctx(opts, 7);
    const f0 = (opts.pitch != null || opts.note != null ? resolveHz(opts, 340) : 340) * c.rng.range(0.95, 1.05);
    const mono = P.bubble({ ...c, f0, rise: c.rng.range(0.06, 0.1), damping: 1.35, amp: 0.85 });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.08, seed: opts.seed }), opts.dur);
  },

  tick: (opts = {}) => {
    const c = ctx(opts, 8);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const mono = P.impact({ ...c, material: 'keycap', f0: 2600 * pm * c.rng.range(0.97, 1.03), force: c.rng.range(0.45, 0.6), striker: 'metal', damping: 1.6, click: 0.25, modeCount: 12 });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.06, seed: opts.seed }), opts.dur);
  },

  'clock-tick': (opts = {}) => {
    const c = ctx(opts, 9);
    const tock = (opts.seed ?? 1) % 2 === 0;
    const pm = pitchMul(opts, 440, 0.6, 1.8) * (tock ? 0.92 : 1.04);
    const st = P.createStereo(0.4, c.sr);
    layer(st, P.impact({ ...c, material: 'brass', f0: 2350 * pm, force: 0.6, striker: 'metal', damping: 1.2 }));
    layer(st, P.impact({ ...c, material: 'wood', f0: 520 * pm, force: 0.35, striker: 'metal', click: 0 }), 0, 0.6);
    layer(st, P.impact({ ...c, material: 'brass', f0: 2650 * pm, force: 0.28, striker: 'metal', damping: 1.4 }), c.rng.range(0.004, 0.006), 0.7);
    const out = balance(P.applyRoom(st, { preset: 'booth', wet: 0.1, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur);
  },

  snap: (opts = {}) => {
    const c = ctx(opts, 10);
    const mono = P.fingerSnap({ ...c, pitch: pitchMul(opts, 440, 0.6, 1.6) * c.rng.range(0.96, 1.04) });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'studio', wet: 0.12, seed: opts.seed }), opts.dur);
  },

  'draw-stroke': (opts = {}) => {
    const c = ctx(opts, 11);
    const dur = opts.dur ?? RECIPE_META['draw-stroke'].defaultDur;
    const pm = pitchMul(opts, 440, 0.5, 2);
    const mono = P.scrape({
      ...c,
      material: 'paper',
      surface: 'desk',
      f0: 900 * pm,
      dur,
      speed: speedProfile(0.9, dur, { accel: 0.2, wobble: 0.18, rng: c.rng }),
      normal: 0.5,
      slipHz: 260,
    });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.07, seed: opts.seed }), opts.dur);
  },

  'strike-slash': (opts = {}) => {
    const c = ctx(opts, 12);
    const dur = Math.max(0.08, opts.dur ?? RECIPE_META['strike-slash'].defaultDur);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(dur + 0.05, c.sr);
    const stroke = P.scrape({
      ...c, material: 'paper', surface: 'desk', f0: 1100 * pm, dur: dur * 0.75,
      speed: speedProfile(2.2, dur * 0.75, { accel: 0.1, wobble: 0.08, rng: c.rng }), normal: 0.7, slipHz: 320,
    });
    layer(st, stroke, 0.01);
    const air = P.renderPassBy({ ...c, dur: dur + 0.05, apex: opts.apex ?? dur * 0.4, speed: 8, swing: dur * 0.25, diameter: 0.01, distance: 0.35, tonal: 0.4, body: 0, width: 0.5, pitch: pm });
    P.mixInto(st, air, 0, 0.35);
    return fitDuration(balance(P.applyRoom(st, { preset: 'booth', wet: 0.07, seed: opts.seed }), opts.pan), opts.dur);
  },

  'reel-click': (opts = {}) => {
    const c = ctx(opts, 13);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const mono = P.ratchet({ ...c, clicks: 4, startRate: 58, endRate: 21, f0: 2600 * pm });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.08, seed: opts.seed }), opts.dur);
  },

  chime: (opts = {}) => {
    const c = ctx(opts, 14);
    const f0 = resolveHz(opts, 'C5');
    const mono = P.impact({
      ...c, material: 'steelBar', f0, force: c.rng.range(0.5, 0.62), striker: 'felt',
      tuned: [[1, 1], [3.99, 0.32], [9.95, 0.1], [16.4, 0.04]], detune: 0.0015, damping: 2.4, click: 0.03,
    });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'room', wet: 0.18, seed: opts.seed }), opts.dur);
  },

  'chord-reveal': (opts = {}) => {
    const c = ctx(opts, 15);
    const root = resolveHz(opts, 'D3');
    const voices = [
      { r: 1.0, a: 0.75, pan: -0.15 },
      { r: 1.5, a: 0.62, pan: 0.2 },
      { r: 2.0, a: 0.66, pan: -0.25 },
      { r: 2.5, a: 0.55, pan: 0.3 },
      { r: 3.0, a: 0.45, pan: -0.1 },
      { r: 4.5, a: 0.34, pan: 0.35 },
    ];
    const st = P.createStereo(2.6, c.sr);
    let t = 0;
    for (const v of voices) {
      const mono = P.impact({
        ...c, material: 'steelBar', f0: root * v.r, force: v.a * c.rng.range(0.85, 1.05), striker: 'felt',
        tuned: [[1, 1], [3.99, 0.3], [9.95, 0.08]], detune: 0.0015, damping: 3.2, click: 0.02, dur: 2.4,
      });
      layer(st, mono, t, v.a, v.pan);
      t += c.rng.range(0.014, 0.026);
    }
    const out = balance(P.applyRoom(st, { preset: 'room', wet: 0.2, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur ?? 2.0);
  },

  'sub-drop': (opts = {}) => {
    const c = ctx(opts, 16);
    const start = opts.pitch != null || opts.note != null ? resolveHz(opts, 118) : 118;
    const mono = P.drumHit({ ...c, f0: start / 1.7, force: 1, glide: 0.7, glideTau: 0.22, dur: 1.1, beater: 'felt' });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'room', wet: 0.12, seed: opts.seed }), opts.dur);
  },

  riser: (opts = {}) => {
    const c = ctx(opts, 17);
    const dur = Math.max(0.2, opts.dur ?? RECIPE_META.riser.defaultDur);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const crash = P.plateCrash({ ...c, f0: 320 * pm, dur: dur + 0.05, force: 0.9 });
    const rev = new Float32Array(crash.length);
    for (let i = 0; i < crash.length; i++) rev[i] = crash[crash.length - 1 - i] * Math.pow(i / crash.length, 0.6);
    const st = P.createStereo(dur + 0.05, c.sr);
    layer(st, rev);
    const rush = P.renderPassBy({ ...c, dur: dur + 0.05, apex: opts.apex ?? dur * 0.97, speed: 12, swing: dur * 0.45, diameter: 0.05, distance: 0.7, tonal: 0.15, body: 0.4, width: 0.9, pitch: pm });
    P.mixInto(st, rush, 0, 0.45);
    return fitDuration(balance(P.applyRoom(st, { preset: 'room', wet: 0.14, seed: opts.seed, keepTail: false }), opts.pan), dur);
  },

  step: (opts = {}) => {
    const c = ctx(opts, 18);
    const mono = P.footstep({ ...c, surface: opts.surface ?? 'wood', shoe: opts.shoe ?? 'soft', weight: c.rng.range(0.6, 0.8) });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'studio', wet: 0.12, seed: opts.seed }), opts.dur);
  },

  jump: (opts = {}) => {
    const c = ctx(opts, 19);
    const st = P.createStereo(0.5, c.sr);
    const push = 0.06;
    layer(st, P.scrape({ ...c, material: 'rubber', surface: 'floor', f0: 520, dur: push, speed: (t) => 1.2 * (1 - t / push), normal: 0.6 }), 0, 0.6);
    layer(st, P.impact({ ...c, material: 'floor', f0: 118, force: 0.3, striker: 'flesh', damping: 1.4 }), 0, 0.5);
    layer(st, P.cloth({ ...c, dur: 0.26, intensity: 0.5 }), 0.02, 0.5);
    P.mixInto(st, P.renderPassBy({ ...c, dur: 0.4, apex: 0.12, speed: 4, swing: 0.1, diameter: 0.3, distance: 0.6, tonal: 0, body: 0.7, width: 0.4 }), 0, 0.35);
    return fitDuration(balance(P.applyRoom(st, { preset: 'studio', wet: 0.1, seed: opts.seed }), opts.pan), opts.dur);
  },

  land: (opts = {}) => {
    const c = ctx(opts, 20);
    const st = P.createStereo(0.7, c.sr);
    const surface = opts.surface ?? 'wood';
    layer(st, P.footstep({ ...c, surface, shoe: 'soft', weight: 1.0 }), 0, 1, -0.1);
    layer(st, P.footstep({ ...c, surface, shoe: 'soft', weight: 0.85 }), c.rng.range(0.012, 0.026), 0.85, 0.1);
    layer(st, P.impact({ ...c, material: 'floor', f0: 72, force: 0.8, striker: 'flesh', damping: 1.5, click: 0 }), 0.004, 0.6);
    layer(st, P.cloth({ ...c, dur: 0.22, intensity: 0.45 }), 0.0, 0.4);
    return fitDuration(balance(P.applyRoom(st, { preset: 'studio', wet: 0.14, seed: opts.seed }), opts.pan), opts.dur);
  },

  'error-buzz': (opts = {}) => {
    const c = ctx(opts, 21);
    const dur = Math.max(0.06, opts.dur ?? RECIPE_META['error-buzz'].defaultDur);
    const mono = P.buzzer({ ...c, dur, rate: 116 * c.rng.range(0.99, 1.01), f0: 880 * pitchMul(opts, 440, 0.5, 2) });
    return fitDuration(place(mono, opts, { sr: c.sr, room: 'booth', wet: 0.08, seed: opts.seed }), null);
  },

  'chalk-write': (opts = {}) => {
    const c = ctx(opts, 22);
    const dur = Math.max(0.1, opts.dur ?? RECIPE_META['chalk-write'].defaultDur);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(dur + 0.3, c.sr);
    // Brittle chalk stick-slip on a hard board; slow hand-writing speed profile.
    const stroke = P.scrape({
      ...c, material: 'stone', surface: 'desk', f0: 1250 * pm, dur,
      speed: speedProfile(0.55, dur, { accel: 0.12, wobble: 0.3, rng: c.rng }),
      normal: 0.85, slipHz: 640 * pm,
    });
    layer(st, stroke, 0.005);
    // Board body resonance humming under the stroke.
    layer(st, P.impact({ ...c, material: 'wood', f0: 218 * pm, force: 0.22, striker: 'felt', damping: 1.1, click: 0, rattle: 0 }), 0.004, 0.4);
    // Occasional chalk squeak partial near the end of the stroke.
    if (c.rng() < 0.6) {
      layer(st, P.impact({ ...c, material: 'glass', f0: 2350 * pm * c.rng.range(0.96, 1.06), force: 0.12, striker: 'stone', damping: 2.2, click: 0 }), dur * c.rng.range(0.45, 0.8), 0.3);
    }
    const out = balance(P.applyRoom(st, { preset: 'booth', wet: 0.08, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur != null ? dur : null);
  },

  'erase-rub': (opts = {}) => {
    const c = ctx(opts, 23);
    const dur = Math.max(0.12, opts.dur ?? RECIPE_META['erase-rub'].defaultDur);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(dur + 0.25, c.sr);
    // Two-stroke rub: forward then slightly weaker return, like wiping a board.
    const rubSpeed = (t) => {
      const u = clamp(t / dur, 0, 1);
      const isReturn = u >= 0.5;
      const strokeU = isReturn ? (u - 0.5) * 2 : u * 2;
      const mag = isReturn ? 0.72 : 1;
      return Math.max(0, 1.1 * mag * Math.sin(Math.PI * strokeU));
    };
    layer(st, P.scrape({
      ...c, material: 'felt', surface: 'desk', f0: 480 * pm, dur,
      speed: rubSpeed, normal: 0.7, slipHz: 150,
    }), 0.005);
    layer(st, P.cloth({ ...c, dur: dur * 0.9, intensity: 0.55 }), 0.01, 0.55);
    const out = balance(P.applyRoom(st, { preset: 'booth', wet: 0.07, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur != null ? dur : null);
  },

  'paper-slide': (opts = {}) => {
    const c = ctx(opts, 24);
    const dur = Math.max(0.1, opts.dur ?? RECIPE_META['paper-slide'].defaultDur);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(dur + 0.2, c.sr);
    layer(st, P.scrape({
      ...c, material: 'paper', surface: 'desk', f0: 1050 * pm, dur,
      speed: speedProfile(1.35, dur, { accel: 0.2, wobble: 0.22, rng: c.rng }),
      normal: 0.32, slipHz: 210,
    }), 0.004);
    layer(st, P.cloth({ ...c, dur: dur * 0.55, intensity: 0.28 }), dur * 0.12, 0.3);
    const out = balance(P.applyRoom(st, { preset: 'booth', wet: 0.08, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur != null ? dur : null);
  },

  'place-soft': (opts = {}) => {
    const c = ctx(opts, 25);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(0.55, c.sr);
    layer(st, P.settle({ ...c, material: 'wood', partner: 'desk', f0: 245 * pm * c.rng.range(0.95, 1.05), force: 0.4 }), 0.002);
    layer(st, P.impact({ ...c, material: 'floor', f0: 96 * pm, force: 0.32, striker: 'flesh', damping: 1.7, click: 0 }), 0.006, 0.55);
    layer(st, P.cloth({ ...c, dur: 0.14, intensity: 0.22 }), 0.001, 0.35);
    const out = balance(P.applyRoom(st, { preset: 'studio', wet: 0.1, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur);
  },

  'swell-emphasis': (opts = {}) => {
    const c = ctx(opts, 26);
    const dur = Math.max(0.4, opts.dur ?? RECIPE_META['swell-emphasis'].defaultDur);
    const apex = opts.apex != null ? clamp(Number(opts.apex), 0.05, dur - 0.02) : dur * 0.72;
    const f0 = resolveHz(opts, 'A3');
    // Bloom: a felt-struck tuned bar reversed so its bloom peaks exactly at apex.
    const bloom = P.impact({
      ...c, material: 'steelBar', f0, force: 0.5, striker: 'felt',
      tuned: [[1, 1], [3.99, 0.28], [9.95, 0.07]], detune: 0.0015, damping: 2.0, click: 0.015, dur: Math.min(2.4, apex + 0.15),
    });
    const st = P.createStereo(dur + 0.4, c.sr);
    const revLen = Math.min(bloom.length, Math.round((apex + 0.02) * c.sr));
    const rev = new Float32Array(revLen);
    for (let i = 0; i < revLen; i++) {
      rev[i] = bloom[revLen - 1 - i] * Math.pow(Math.min(1, i / revLen), 0.35);
    }
    layer(st, rev, Math.max(0, apex - revLen / c.sr), 0.85);
    // Soft tuned accent landing on the apex itself.
    layer(st, P.impact({
      ...c, material: 'steelBar', f0: f0 * 1.5, force: 0.42, striker: 'felt',
      tuned: [[1, 1], [3.99, 0.3], [9.95, 0.08]], detune: 0.0012, damping: 3.4, click: 0.02, dur: dur - apex + 0.9,
    }), apex, 0.8, 0.05);
    const out = balance(P.applyRoom(st, { preset: 'room', wet: 0.22, seed: opts.seed, keepTail: false }), opts.pan);
    return fitDuration(out, dur);
  },

  'bubble-rise': (opts = {}) => {
    const c = ctx(opts, 27);
    const count = 3 + Math.floor(c.rng() * 3);
    const pm = pitchMul(opts, 440, 0.5, 2);
    const st = P.createStereo(0.8, c.sr);
    let t = 0.005;
    let f0 = 330 * pm * c.rng.range(0.96, 1.04);
    for (let k = 0; k < count; k++) {
      layer(st, P.bubble({ ...c, f0, rise: c.rng.range(0.14, 0.22), amp: 0.8 }), t, 0.75 - k * 0.06, clamp((c.rng() - 0.5) * 0.3, -0.2, 0.2));
      t += c.rng.range(0.05, 0.085);
      f0 *= 1.13 + c.rng() * 0.08;
    }
    const out = balance(P.applyRoom(st, { preset: 'booth', wet: 0.09, seed: opts.seed }), opts.pan);
    return fitDuration(out, opts.dur);
  },
};

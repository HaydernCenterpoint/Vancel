/**
 * Physical foley models built on modal synthesis + contact/friction/rolling excitation.
 * Every model returns mono at a level that tracks the physical force; callers place it
 * in stereo/room. All models are deterministic for a given RNG seed, and vary naturally
 * between seeds (strike position, mode detune, contact time, micro-timing).
 */
import { clamp, createSvf, createOnePole, type Rng } from './core.js';
import { buildModes, renderModal, resolveMaterial, type PhysMaterial } from './modal.js';
import {
  addClick,
  addContactNoise,
  addHertzPulse,
  contactTime,
  frictionExcitation,
  rollingExcitation,
} from './excite.js';

export interface FoleyBase {
  sr: number;
  rng: Rng;
}

type Mat = PhysMaterial | string;

const GRAVITY = 9.81;

function peakOf(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) {
    const a = Math.abs(x[i]);
    if (a > p) p = a;
  }
  return p;
}

function scaleTo(x: Float32Array, peak: number): Float32Array {
  const p = peakOf(x);
  if (p > 1e-12) {
    const g = peak / p;
    for (let i = 0; i < x.length; i++) x[i] *= g;
  }
  return x;
}

function addInto(dst: Float32Array, src: Float32Array, atSample: number, gain = 1): void {
  const i0 = Math.round(atSample);
  for (let i = 0; i < src.length; i++) {
    const j = i0 + i;
    if (j >= 0 && j < dst.length) dst[j] += src[i] * gain;
  }
}

/** Physical loudness of a material when struck (stiff bodies radiate more efficiently). */
function radiation(mat: PhysMaterial): number {
  return 0.45 + 0.55 * Math.pow(mat.hardness, 0.6);
}

function ringTime(mat: PhysMaterial, f0: number, damping: number): number {
  const sigma = (mat.sigma0 + Math.PI * mat.eta * f0 * Math.pow(f0 / 1000, mat.etaSlope)) * damping;
  return 6.9 / Math.max(0.5, sigma);
}

// ---------------------------------------------------------------------------
// Impacts
// ---------------------------------------------------------------------------

export interface ImpactOptions extends FoleyBase {
  material: Mat;
  f0: number;
  force?: number;
  striker?: Mat;
  strike?: number;
  dur?: number;
  damping?: number;
  tonalFocus?: number;
  brightnessDb?: number;
  detune?: number;
  /** 0..1 loose-object micro-rebounds right after the hit. */
  rattle?: number;
  /** Level of the directly radiated contact noise ("tk"). */
  click?: number;
  modeCount?: number;
  tuned?: Array<[number, number]>;
  glide?: number;
  glideTau?: number;
  /** Silence before the contact (s). */
  preDelay?: number;
}

export function impact(o: ImpactOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const striker = resolveMaterial(o.striker ?? mat);
  const force = clamp(o.force ?? 0.7, 0.02, 1.5);
  const damping = o.damping ?? 1;
  const tau = contactTime(striker.hardness, mat.hardness, force);
  const pre = o.preDelay ?? 0.0015;
  const naturalDur = Math.min(4.5, ringTime(mat, o.f0, damping) + pre + 0.02);
  const dur = clamp(o.dur ?? naturalDur, 0.03, 6);
  const len = Math.round(dur * o.sr);
  const rng = o.rng;

  const modes = buildModes(mat, o.f0, {
    rng,
    sr: o.sr,
    strike: o.strike,
    damping,
    detune: o.detune,
    tonalFocus: o.tonalFocus,
    brightnessDb: o.brightnessDb,
    count: o.modeCount,
    tuned: o.tuned,
  });

  const exc = new Float32Array(len);
  const at = pre * o.sr;
  addHertzPulse(exc, at, tau, o.sr, Math.pow(force, 0.85));
  const rough = Math.max(mat.roughness, striker.roughness);
  addContactNoise(exc, at, tau, o.sr, rng, { roughness: rough, fc: mat.noiseFc, amp: 0.12 * rough * force });

  const rattle = clamp(o.rattle ?? 0, 0, 1);
  if (rattle > 0) {
    let t = at + o.sr * rng.range(0.003, 0.006);
    let a = Math.pow(force, 0.85) * 0.35 * rattle;
    for (let k = 0; k < 6 && a > 0.004; k++) {
      addHertzPulse(exc, t, tau * 0.7, o.sr, a * rng.range(0.6, 1.1));
      t += o.sr * rng.range(0.0025, 0.009) * (1 - k * 0.08);
      a *= rng.range(0.35, 0.6);
    }
  }

  const y = renderModal(modes, exc, len, o.sr, { glide: o.glide ?? mat.glide, glideTau: o.glideTau });
  scaleTo(y, Math.pow(force, 0.9) * radiation(mat));

  // contact noise radiated directly from the touching surfaces
  const clickLevel = o.click ?? 0.1 + 0.25 * rough;
  if (clickLevel > 0) {
    const c = new Float32Array(Math.min(len, Math.round(0.02 * o.sr)));
    addContactNoise(c, at, tau, o.sr, rng, { roughness: rough, fc: Math.min(9000, mat.noiseFc * 1.4), amp: 1, spread: 3 });
    scaleTo(c, clickLevel * Math.pow(force, 1.1) * radiation(mat));
    addInto(y, c, 0);
  }
  fadeEnd(y, 0.1);
  return y;
}

/** Raised-cosine fade over the last `frac` of the buffer (the ring has already decayed ~60 dB). */
function fadeEnd(x: Float32Array, frac: number): void {
  const f = Math.max(1, Math.floor(x.length * frac));
  for (let i = 0; i < f; i++) x[x.length - 1 - i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / f);
}

export interface BounceOptions extends ImpactOptions {
  /** Drop height (m). */
  height?: number;
  /** Coefficient of restitution (0..1). */
  restitution?: number;
  maxBounces?: number;
}

const RESTITUTION: Record<string, number> = {
  rubber: 0.82, cartoon: 0.8, plastic: 0.62, wood: 0.5, metal: 0.56, glass: 0.45, stone: 0.36,
};

/** Bounces with physically correct timing: intervals shrink by the restitution each hop. */
export function bounceSequence(o: BounceOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const e = clamp(o.restitution ?? RESTITUTION[mat.id] ?? 0.5, 0.1, 0.92);
  const force = clamp(o.force ?? 0.7, 0.02, 1.5);
  const h = o.height ?? 0.05 + 0.5 * force;
  let v = Math.sqrt(2 * GRAVITY * h);
  const v0 = v;
  const maxB = o.maxBounces ?? 14;
  const hits: Array<{ t: number; f: number }> = [];
  let t = 0;
  for (let k = 0; k < maxB; k++) {
    hits.push({ t, f: force * (v / v0) });
    const next = e * v;
    if (next < 0.12) break;
    t += (2 * next) / GRAVITY;
    v = next;
  }
  const tail = ringTime(mat, o.f0, o.damping ?? 1);
  const dur = o.dur ?? Math.min(4, t + Math.min(1.2, tail) + 0.05);
  const out = new Float32Array(Math.round(dur * o.sr));
  for (const hit of hits) {
    if (hit.t >= dur) break;
    const y = impact({
      ...o,
      force: hit.f,
      strike: o.rng.range(0.1, 0.9),
      dur: Math.min(dur - hit.t, Math.min(1.4, tail + 0.02)),
      preDelay: 0.001,
    });
    addInto(out, y, hit.t * o.sr);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Continuous contacts: scraping, rolling, creaking
// ---------------------------------------------------------------------------

export interface ScrapeOptions extends FoleyBase {
  material: Mat;
  surface?: Mat;
  f0: number;
  dur: number;
  speed: number | ((t: number) => number);
  normal?: number;
  slipHz?: number;
}

export function scrape(o: ScrapeOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const surf = resolveMaterial(o.surface ?? o.material);
  const len = Math.round(o.dur * o.sr);
  const normal = clamp(o.normal ?? 0.6, 0.05, 1);
  const exc = frictionExcitation(len, o.sr, o.rng, {
    speed: o.speed,
    normal,
    roughness: Math.max(mat.roughness, surf.roughness),
    slipHz: o.slipHz ?? 180 + 900 * (1 - surf.roughness),
    noiseFc: surf.noiseFc,
  });
  const objModes = buildModes(mat, o.f0, { rng: o.rng, sr: o.sr, damping: 1.4 });
  const surfModes = buildModes(surf, o.f0 * o.rng.range(0.45, 0.7), { rng: o.rng, sr: o.sr, damping: 1.8 });
  const a = renderModal(objModes, exc, len, o.sr);
  const b = renderModal(surfModes, exc, len, o.sr);
  scaleTo(a, 1);
  scaleTo(b, 0.75);
  const out = new Float32Array(len);
  const hp = createSvf(o.sr);
  const edge = Math.max(1, Math.round(Math.min(0.015, o.dur * 0.2) * o.sr));
  for (let i = 0; i < len; i++) {
    const w = Math.min(1, i / edge, (len - 1 - i) / edge);
    out[i] = (a[i] + b[i] + hp(exc[i], 1500, 0.7, 'high') * 0.35) * Math.max(0, w);
  }
  return scaleTo(out, 0.55 * normal * radiation(surf));
}

export interface RollOptions extends FoleyBase {
  material: Mat;
  surface?: Mat;
  f0: number;
  dur: number;
  speed: number | ((t: number) => number);
  radius?: number;
}

export function roll(o: RollOptions): Float32Array {
  const ball = resolveMaterial(o.material);
  const surf = resolveMaterial(o.surface ?? 'wood');
  const len = Math.round(o.dur * o.sr);
  const exc = rollingExcitation(len, o.sr, o.rng, {
    speed: o.speed,
    radius: o.radius ?? 0.02,
    roughness: Math.max(surf.roughness, ball.roughness * 0.6),
  });
  // the surface (table/floor) carries most of the rolling sound; the ball adds a faint ring
  const surfModes = buildModes(surf, Math.min(o.f0, 260) * o.rng.range(0.7, 1.2), { rng: o.rng, sr: o.sr, damping: 1.2, count: 36 });
  const ballModes = buildModes(ball, o.f0 * 2.2, { rng: o.rng, sr: o.sr, damping: 2 });
  const a = renderModal(surfModes, exc, len, o.sr);
  const b = renderModal(ballModes, exc, len, o.sr);
  scaleTo(a, 1);
  scaleTo(b, 0.3);
  const out = new Float32Array(len);
  const fade = Math.round(0.03 * o.sr);
  for (let i = 0; i < len; i++) {
    const w = Math.min(1, i / fade, (len - 1 - i) / fade);
    out[i] = (a[i] + b[i]) * Math.max(0, w);
  }
  return scaleTo(out, 0.5);
}

export interface CreakOptions extends FoleyBase {
  material: Mat;
  f0: number;
  dur: number;
  /** 0..4 how far the object is stretched/bent (drives tension & creak rate). */
  strain?: number;
}

/**
 * Elastic materials (rubber, cartoon, plastic) stretch like a band: a stiff string whose tension -
 * and therefore pitch - rises while finger friction makes it creak. Rigid materials groan instead:
 * slow stick-slip through their own modes (creaky wood / bending metal).
 */
export function stretchCreak(o: CreakOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const strain = clamp(o.strain ?? 1.2, 0.1, 4);
  const len = Math.round(o.dur * o.sr);
  const elastic = mat.hardness < 0.5;
  const speed = (t: number) => {
    const u = t / o.dur;
    return (0.08 + 0.25 * strain) * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.02;
  };
  const exc = frictionExcitation(len, o.sr, o.rng, {
    speed,
    normal: 0.7,
    roughness: elastic ? 0.25 : Math.max(0.35, mat.roughness),
    slipHz: elastic ? 380 : 140,
    noiseFc: mat.noiseFc,
  });

  if (!elastic) {
    const modes = buildModes(mat, o.f0 * 0.6, { rng: o.rng, sr: o.sr, damping: 1.2 });
    return scaleTo(renderModal(modes, exc, len, o.sr), 0.6);
  }

  // time-varying stiff string (rubber band) driven by the friction
  const out = new Float32Array(len);
  const harmonics = 7;
  const f0a = clamp(o.f0 * 0.45, 70, 900);
  const f0b = f0a * (1 + 0.55 * Math.min(2.5, strain));
  const sigmaBase = mat.sigma0 + Math.PI * mat.eta * f0a;
  for (let h = 1; h <= harmonics; h++) {
    const amp = 1 / h;
    const sigma = sigmaBase * (1 + 0.4 * h);
    const r = Math.exp(-sigma / o.sr);
    let y1 = 0;
    let y2 = 0;
    for (let i = 0; i < len; i++) {
      const u = i / len;
      const f = (f0a + (f0b - f0a) * Math.pow(u, 1.4)) * h * Math.sqrt(1 + 0.0015 * h * h);
      if (f > o.sr * 0.45) break;
      const th = (2 * Math.PI * f) / o.sr;
      const y = 2 * r * Math.cos(th) * y1 - r * r * y2 + amp * Math.sin(th) * exc[i];
      y2 = y1;
      y1 = y;
      out[i] += y;
    }
  }
  return scaleTo(out, 0.6);
}

// ---------------------------------------------------------------------------
// Fracture
// ---------------------------------------------------------------------------

export interface ShatterPiece {
  t: number;
  pan: number;
  mono: Float32Array;
}

export interface ShatterOptions extends FoleyBase {
  material: Mat;
  f0: number;
  force?: number;
  /** Fall height of the fragments (m) - controls when they land. */
  height?: number;
}

/** Breaking: impact + crack propagation crackle + power-law fragments that fall and bounce. */
export function shatter(o: ShatterOptions): ShatterPiece[] {
  const mat = resolveMaterial(o.material);
  const force = clamp(o.force ?? 0.85, 0.1, 1.5);
  const rng = o.rng;
  const pieces: ShatterPiece[] = [];

  pieces.push({ t: 0, pan: 0, mono: impact({ ...o, material: mat, f0: o.f0 * 0.85, force, striker: 'stone', rattle: 0.4 }) });

  // crack propagation: dense burst of micro-fractures through a bank of small high modes
  const crackLen = Math.round(0.09 * o.sr);
  const crackExc = new Float32Array(crackLen);
  let tc = 0.0015 * o.sr;
  let a = force;
  for (let k = 0; k < 70 && tc < crackLen; k++) {
    addClick(crackExc, tc, o.sr, a * rng.range(0.3, 1), 0.00005);
    tc += o.sr * 0.0004 * Math.exp(rng.range(0, 2.6)) * (1 + k * 0.05);
    a *= 0.975;
  }
  const crackModes = buildModes(mat, o.f0 * rng.range(2.4, 3.6), { rng, sr: o.sr, damping: 1.6, count: 28 });
  const crack = renderModal(crackModes, crackExc, Math.round(0.35 * o.sr), o.sr);
  scaleTo(crack, 0.75 * force);
  const hp = createSvf(o.sr);
  for (let i = 0; i < crackLen; i++) crack[i] += hp(crackExc[i], 2500, 0.7, 'high') * 0.5;
  pieces.push({ t: 0, pan: 0, mono: crack });

  // fragments: many small pieces (high pitch) and a few big ones; they fall then bounce
  const count = mat.id === 'glass' ? 14 : mat.id === 'stone' ? 10 : 8;
  const h = o.height ?? 0.6;
  for (let k = 0; k < count; k++) {
    const size = Math.pow(rng(), 2.2);
    const fFrag = o.f0 * (1.4 + 5 * (1 - size)) * rng.range(0.9, 1.1);
    const fall = Math.sqrt((2 * h * rng.range(0.4, 1.1)) / GRAVITY);
    const mono = bounceSequence({
      sr: o.sr,
      rng,
      material: mat,
      f0: Math.min(fFrag, o.sr * 0.3),
      force: force * (0.15 + 0.6 * Math.pow(size, 0.6)),
      height: 0.03 + 0.12 * size,
      maxBounces: 3,
      damping: 1.3,
    });
    pieces.push({ t: 0.02 + fall * rng.range(0.85, 1.15), pan: rng.range(-0.8, 0.8), mono });
  }
  return pieces;
}

// ---------------------------------------------------------------------------
// Small mechanisms
// ---------------------------------------------------------------------------

export interface LatchOptions extends FoleyBase {
  material: Mat;
  f0: number;
  force?: number;
}

/** Snap-fit / latch: soft catch, short slide, hard seat click, faint spring ring. */
export function latch(o: LatchOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const force = clamp(o.force ?? 0.7, 0.05, 1.5);
  const gap = o.rng.range(0.008, 0.018);
  const len = Math.round((0.05 + Math.min(0.5, ringTime(mat, o.f0 * 1.2, 1.2))) * o.sr);
  const out = new Float32Array(len);
  addInto(out, impact({ ...o, material: mat, force: force * 0.45, striker: 'plastic', dur: len / o.sr, damping: 1.3 }), 0);
  addInto(out, scrape({ sr: o.sr, rng: o.rng, material: mat, f0: o.f0 * 1.3, dur: gap, speed: 0.4, normal: 0.25 * force }), 0.001 * o.sr);
  addInto(out, impact({ ...o, material: mat, f0: o.f0 * 1.15, force, striker: 'metal', dur: len / o.sr - gap, damping: 1.1, rattle: 0.25 }), gap * o.sr);
  const ring = impact({ sr: o.sr, rng: o.rng, material: 'spring', f0: o.f0 * 2.3, force: 0.12 * force, striker: 'metal', dur: Math.min(0.3, len / o.sr - gap), click: 0 });
  addInto(out, ring, gap * o.sr, 0.6);
  return out;
}

export interface SettleOptions extends FoleyBase {
  material: Mat;
  partner?: Mat;
  f0: number;
  force?: number;
}

/** Two parts sliding together and seating: decelerating slide, joint impact, both bodies ring. */
export function settle(o: SettleOptions): Float32Array {
  const mat = resolveMaterial(o.material);
  const partner = resolveMaterial(o.partner ?? o.material);
  const force = clamp(o.force ?? 0.6, 0.05, 1.5);
  const slide = o.rng.range(0.07, 0.13);
  const ring = Math.min(1.6, ringTime(mat, o.f0, 1));
  const len = Math.round((slide + ring + 0.05) * o.sr);
  const out = new Float32Array(len);
  addInto(
    out,
    scrape({ sr: o.sr, rng: o.rng, material: mat, surface: partner, f0: o.f0, dur: slide, speed: (t) => 0.6 * (1 - t / slide) + 0.05, normal: 0.3 * force }),
    0,
    0.7
  );
  const seatAt = slide * o.sr;
  addInto(out, impact({ ...o, material: mat, force, striker: partner, dur: ring + 0.03, rattle: 0.2 }), seatAt);
  addInto(out, impact({ ...o, material: partner, f0: o.f0 * o.rng.range(1.18, 1.34), force: force * 0.6, striker: mat, dur: ring + 0.03 }), seatAt + 0.0007 * o.sr, 0.7);
  return out;
}

export interface RatchetOptions extends FoleyBase {
  clicks: number;
  startRate: number;
  endRate: number;
  f0?: number;
  material?: Mat;
}

/** Pawl over gear teeth (slot reel / winding knob): click train through metal pawl + plastic housing. */
export function ratchet(o: RatchetOptions): Float32Array {
  const times: number[] = [];
  let t = 0.002;
  for (let k = 0; k < o.clicks; k++) {
    times.push(t);
    const u = k / Math.max(1, o.clicks - 1);
    const rate = o.startRate * Math.pow(o.endRate / o.startRate, u);
    t += (1 / rate) * o.rng.range(0.94, 1.06);
  }
  const len = Math.round((t + 0.12) * o.sr);
  const exc = new Float32Array(len);
  times.forEach((tt, k) => addClick(exc, tt * o.sr, o.sr, o.rng.range(0.75, 1) * (1 - 0.25 * (k / o.clicks)), 0.0001));
  const pawl = buildModes(o.material ?? 'brass', o.f0 ?? 2600, { rng: o.rng, sr: o.sr, damping: 1.3, count: 18 });
  const housing = buildModes('plastic', (o.f0 ?? 2600) * 0.24, { rng: o.rng, sr: o.sr, damping: 1, count: 18 });
  const a = scaleTo(renderModal(pawl, exc, len, o.sr), 1);
  const b = scaleTo(renderModal(housing, exc, len, o.sr), 0.55);
  for (let i = 0; i < len; i++) a[i] += b[i];
  return a;
}

export interface BuzzerOptions extends FoleyBase {
  dur: number;
  /** Armature repetition rate (Hz), usually mains-related (100-120 Hz). */
  rate?: number;
  f0?: number;
}

/** Electromechanical buzzer: armature hammering a small plate at mains rate, hitting its end stop. */
export function buzzer(o: BuzzerOptions): Float32Array {
  const len = Math.round(o.dur * o.sr);
  const exc = new Float32Array(len);
  const rate = o.rate ?? 116;
  let t = 0.003;
  while (t < o.dur - 0.015) {
    addHertzPulse(exc, t * o.sr, 0.00018, o.sr, o.rng.range(0.85, 1));
    t += (1 / rate) * (1 + o.rng.gauss() * 0.003);
  }
  const plate = buildModes('brass', o.f0 ?? 880, { rng: o.rng, sr: o.sr, damping: 0.6, count: 24 });
  const box = buildModes('plastic', (o.f0 ?? 880) * 0.3, { rng: o.rng, sr: o.sr, count: 16 });
  const a = scaleTo(renderModal(plate, exc, len, o.sr), 1);
  const b = scaleTo(renderModal(box, exc, len, o.sr), 0.6);
  const out = new Float32Array(len);
  const att = Math.round(0.004 * o.sr);
  const rel = Math.round(0.015 * o.sr);
  for (let i = 0; i < len; i++) {
    let y = a[i] + b[i];
    // armature hits its end stop: asymmetric limiting
    if (y > 0.55) y = 0.55 + (y - 0.55) * 0.25;
    const w = Math.min(1, i / att, (len - 1 - i) / rel);
    out[i] = y * Math.max(0, w);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Air & liquid
// ---------------------------------------------------------------------------

export interface BubbleOptions extends FoleyBase {
  f0: number;
  /** Chirp amount (bubble rising / mouth opening). */
  rise?: number;
  /** Damping multiplier. */
  damping?: number;
  amp?: number;
}

/** Minnaert bubble / mouth pop (van den Doel 2005): damped sinusoid with physically derived damping & chirp. */
export function bubble(o: BubbleOptions): Float32Array {
  const f0 = clamp(o.f0, 80, 6000);
  const d = (0.13 * f0 + 0.0072 * Math.pow(f0, 1.5)) * (o.damping ?? 1);
  const rise = o.rise ?? 0.1;
  const dur = Math.min(0.5, 7 / d + 0.01);
  const len = Math.round(dur * o.sr);
  const out = new Float32Array(len);
  let ph = 0;
  const onset = 0.0005 * o.sr;
  for (let i = 0; i < len; i++) {
    const t = i / o.sr;
    const f = f0 * (1 + rise * d * t);
    ph += (2 * Math.PI * f) / o.sr;
    const att = i < onset ? 0.5 - 0.5 * Math.cos((Math.PI * i) / onset) : 1;
    out[i] = Math.sin(ph) * Math.exp(-d * t) * att;
  }
  // lips / film rupture: short broadband release
  const c = new Float32Array(Math.round(0.004 * o.sr));
  addContactNoise(c, 0, 0.0003, o.sr, o.rng, { roughness: 0.4, fc: Math.min(8000, f0 * 6), amp: 1, spread: 4 });
  scaleTo(c, 0.18);
  addInto(out, c, 0);
  return scaleTo(out, o.amp ?? 1);
}

// ---------------------------------------------------------------------------
// Body & hand foley
// ---------------------------------------------------------------------------

export interface FingerSnapOptions extends FoleyBase {
  pitch?: number;
}

/** Finger snap: skin slide, cavity compression pop (palm resonances), thenar thump. */
export function fingerSnap(o: FingerSnapOptions): Float32Array {
  const p = o.pitch ?? 1;
  const snapAt = 0.012;
  const len = Math.round(0.16 * o.sr);
  const out = new Float32Array(len);
  // fingers sliding before release
  const slide = scrape({ sr: o.sr, rng: o.rng, material: 'skin', surface: 'skin', f0: 900 * p, dur: snapAt, speed: (t) => 0.3 + 3 * t / snapAt, normal: 0.3 });
  addInto(out, slide, 0, 0.35);
  // compression pulse into the palm cavity
  const exc = new Float32Array(len);
  addHertzPulse(exc, snapAt * o.sr, 0.00009, o.sr, 1);
  const cavity = [
    { f: 1450 * p * o.rng.range(0.94, 1.06), a: 1, sigma: 700 },
    { f: 2380 * p * o.rng.range(0.94, 1.06), a: 0.6, sigma: 950 },
    { f: 3900 * p * o.rng.range(0.94, 1.06), a: 0.25, sigma: 1400 },
  ];
  const pop = scaleTo(renderModal(cavity, exc, len, o.sr), 1);
  addInto(out, pop, 0);
  const hp = createSvf(o.sr);
  for (let i = 0; i < len; i++) out[i] += hp(exc[i], 3000, 0.7, 'high') * 0.4;
  // middle finger lands on the thenar
  const thump = impact({ sr: o.sr, rng: o.rng, material: 'flesh', f0: 190 * p, force: 0.5, striker: 'flesh', preDelay: snapAt + 0.0025, dur: 0.12, click: 0.05 });
  addInto(out, thump, 0, 0.55);
  return out;
}

export interface KeyPressOptions extends FoleyBase {
  pitch?: number;
  force?: number;
}

/** Mechanical key: fingertip touch, keycap bottoming out on the plate, case thock, spring ping. */
export function keyPress(o: KeyPressOptions): Float32Array {
  // every seed is a different key on the board: different cap size, position over the case, spring
  const p = (o.pitch ?? 1) * o.rng.range(0.9, 1.1);
  const force = clamp((o.force ?? 0.7) * o.rng.range(0.8, 1.2), 0.1, 1.2);
  const travel = o.rng.range(0.005, 0.009);
  const len = Math.round(0.11 * o.sr);
  const out = new Float32Array(len);
  addInto(out, impact({ sr: o.sr, rng: o.rng, material: 'keycap', f0: 1900 * p, force: 0.15 * force, striker: 'flesh', dur: 0.05, click: 0.04 }), 0);
  const bottom = impact({ sr: o.sr, rng: o.rng, material: 'keycap', f0: 2150 * p, force, striker: 'plastic', dur: 0.09, rattle: o.rng.range(0, 0.35) });
  addInto(out, bottom, travel * o.sr);
  const caseThock = impact({ sr: o.sr, rng: o.rng, material: 'desk', f0: 260 * o.rng.range(0.85, 1.15), force: force * 0.6, striker: 'plastic', dur: 0.09, click: 0 });
  addInto(out, caseThock, travel * o.sr, o.rng.range(0.3, 0.6));
  const spring = impact({ sr: o.sr, rng: o.rng, material: 'spring', f0: 3300 * o.rng.range(0.88, 1.12), force: 0.08, striker: 'metal', dur: 0.08, click: 0 });
  addInto(out, spring, (travel + 0.0015) * o.sr, o.rng.range(0.1, 0.3));
  return out;
}

export interface FootstepOptions extends FoleyBase {
  surface?: 'wood' | 'stone' | 'metal' | 'carpet' | string;
  shoe?: 'soft' | 'hard';
  weight?: number;
}

const FLOOR: Record<string, { mat: string; f0: number }> = {
  wood: { mat: 'floor', f0: 118 },
  stone: { mat: 'stone', f0: 340 },
  metal: { mat: 'metal', f0: 410 },
  carpet: { mat: 'felt', f0: 140 },
  plastic: { mat: 'plastic', f0: 260 },
  glass: { mat: 'glass', f0: 520 },
  rubber: { mat: 'rubber', f0: 150 },
  cartoon: { mat: 'floor', f0: 140 },
};

/** Heel strike, toe roll-down, sole scuff - on a floor that actually resonates. */
export function footstep(o: FootstepOptions): Float32Array {
  const floor = FLOOR[o.surface ?? 'wood'] ?? FLOOR.wood;
  const shoe = o.shoe === 'hard' ? 'plastic' : 'flesh';
  const w = clamp(o.weight ?? 0.7, 0.1, 1.4);
  const toeGap = o.rng.range(0.045, 0.085);
  const len = Math.round(0.38 * o.sr);
  const out = new Float32Array(len);
  const f0 = floor.f0 * o.rng.range(0.92, 1.08);
  addInto(out, impact({ sr: o.sr, rng: o.rng, material: floor.mat, f0, force: w, striker: shoe, dur: 0.34, damping: 1.4 }), 0);
  addInto(out, impact({ sr: o.sr, rng: o.rng, material: floor.mat, f0: f0 * 1.12, force: w * o.rng.range(0.35, 0.55), striker: shoe, dur: 0.3, damping: 1.4 }), toeGap * o.sr);
  const scuffDur = o.rng.range(0.03, 0.06);
  addInto(
    out,
    scrape({ sr: o.sr, rng: o.rng, material: shoe === 'flesh' ? 'rubber' : 'plastic', surface: floor.mat, f0: f0 * 4, dur: scuffDur, speed: (t) => 0.5 * (1 - t / scuffDur), normal: 0.35 * w }),
    (toeGap * 0.4) * o.sr,
    0.25
  );
  return out;
}

export interface ClothOptions extends FoleyBase {
  dur: number;
  intensity?: number;
}

/** Fabric rustle: dense random micro-crackles of fibres rubbing, shaped by a movement envelope. */
export function cloth(o: ClothOptions): Float32Array {
  const len = Math.round(o.dur * o.sr);
  const out = new Float32Array(len);
  const bp = createSvf(o.sr);
  const lp = createOnePole(o.sr);
  const intensity = clamp(o.intensity ?? 0.6, 0.05, 1);
  let gust = 0;
  for (let i = 0; i < len; i++) {
    const u = i / len;
    const env = Math.pow(Math.sin(Math.PI * u), 0.8);
    gust += (o.rng.gauss() - gust) * 0.0015;
    const density = intensity * env * (0.5 + 0.5 * Math.abs(gust));
    let x = 0;
    if (o.rng() < density * 0.08) x = o.rng.bipolar() * (0.4 + o.rng());
    const n = o.rng.gauss() * density * 0.25;
    out[i] = bp(x + n, 2800 + 1800 * Math.abs(gust), 0.7, 'bandn') + lp(n, 700) * 0.6;
  }
  return scaleTo(out, 0.45 * intensity);
}

// ---------------------------------------------------------------------------
// Drums, plates, tuned bars
// ---------------------------------------------------------------------------

export interface DrumOptions extends FoleyBase {
  f0: number;
  force?: number;
  /** Tension-modulation pitch glide (fraction): big drums start sharp and fall. */
  glide?: number;
  glideTau?: number;
  dur?: number;
  beater?: Mat;
}

export function drumHit(o: DrumOptions): Float32Array {
  const len = Math.round((o.dur ?? 0.9) * o.sr);
  const out = new Float32Array(len);
  const skin = impact({
    sr: o.sr,
    rng: o.rng,
    material: 'skin',
    f0: o.f0,
    force: o.force ?? 0.9,
    striker: o.beater ?? 'felt',
    strike: 0.15,
    glide: o.glide ?? 0.35,
    glideTau: o.glideTau ?? 0.16,
    dur: o.dur ?? 0.9,
    click: 0.04,
  });
  addInto(out, skin, 0);
  const shell = impact({ sr: o.sr, rng: o.rng, material: 'wood', f0: o.f0 * 3.1, force: (o.force ?? 0.9) * 0.3, striker: 'skin', dur: 0.25, click: 0 });
  addInto(out, shell, 0, 0.3);
  return out;
}

export interface CrashOptions extends FoleyBase {
  f0?: number;
  dur: number;
  force?: number;
}

/** Thin metal plate excited by a broad strike: dense, shimmering, long (cymbal / sheet metal). */
export function plateCrash(o: CrashOptions): Float32Array {
  const len = Math.round(o.dur * o.sr);
  const exc = new Float32Array(len);
  const force = o.force ?? 0.9;
  addHertzPulse(exc, 0.002 * o.sr, 0.00012, o.sr, force);
  addContactNoise(exc, 0.002 * o.sr, 0.0003, o.sr, o.rng, { roughness: 0.6, fc: 7000, amp: 0.8 * force, spread: 20 });
  const modes = buildModes('metal', o.f0 ?? 310, { rng: o.rng, sr: o.sr, count: 160, damping: 0.55, aspect: 0.83, detune: 0.012, brightnessDb: 2.5 });
  return scaleTo(renderModal(modes, exc, len, o.sr), force);
}

export interface TunedBarOptions extends FoleyBase {
  f0: number;
  force?: number;
  dur?: number;
  /** 'vibraphone' (1:4:10), 'glockenspiel', 'marimba'. */
  kind?: 'vibraphone' | 'glockenspiel' | 'marimba';
  mallet?: Mat;
}

const TUNINGS: Record<string, Array<[number, number]>> = {
  vibraphone: [[1, 1], [3.99, 0.32], [9.95, 0.1], [16.4, 0.04], [24.2, 0.02]],
  glockenspiel: [[1, 1], [2.71, 0.4], [5.15, 0.18], [8.43, 0.08]],
  marimba: [[1, 1], [3.93, 0.45], [9.2, 0.16], [16.1, 0.05]],
};

/** Tuned percussion bar struck with a mallet: clear pitch, but real overtone structure and decay. */
export function tunedBar(o: TunedBarOptions): Float32Array {
  const kind = o.kind ?? 'vibraphone';
  const mat = kind === 'marimba' ? 'wood' : 'steelBar';
  return impact({
    sr: o.sr,
    rng: o.rng,
    material: mat,
    f0: o.f0,
    force: o.force ?? 0.6,
    striker: o.mallet ?? 'felt',
    tuned: TUNINGS[kind],
    dur: o.dur,
    detune: 0.0015,
    click: 0.03,
    damping: kind === 'marimba' ? 0.35 : 1,
  });
}

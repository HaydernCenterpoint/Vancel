/**
 * Aeroacoustic pass-by — whooshes from physics instead of filtered noise sweeps.
 * An object of diameter d swings past the listener: vortex shedding produces a band around the
 * Strouhal frequency f = 0.2 v / d, dipole loudness rises ~ v^3 (pressure), distance follows 1/r,
 * Doppler shifts pitch as it approaches/recedes, and the source moves across the stereo field.
 */
import { SPEED_OF_SOUND, clamp, createOnePole, createStereo, createSvf, rmsApexSec, shiftStereo, type Rng, type StereoBuffer } from './core.js';

export interface PassByOptions {
  sr: number;
  rng: Rng;
  /** Output duration (s). */
  dur: number;
  /** Time (s) of closest approach / loudest point. */
  apex: number;
  /** Peak speed (m/s): hand ~6, arm swing ~12, stick ~20, sword/whip ~30+. */
  speed: number;
  /** Swing duration around the apex (s): how long the object is moving fast. */
  swing: number;
  /** Characteristic diameter (m): 0.004 sword edge, 0.015 stick, 0.08 arm, 0.3 cloth/board. */
  diameter: number;
  /** Closest distance to the listener (m). */
  distance: number;
  /** 0..1 how whistly/tonal the vortex shedding is (thin rigid rods are tonal). */
  tonal?: number;
  /** 0..1 low "push of air" body (large surfaces). */
  body?: number;
  /** Direction across the stereo field (-1 = right-to-left, +1 = left-to-right). */
  direction?: number;
  /** Stereo width of the pass (0..1). */
  width?: number;
  /** Pitch multiplier applied to all aero bands. */
  pitch?: number;
}

export function renderPassBy(o: PassByOptions): StereoBuffer {
  const sr = o.sr;
  const rng = o.rng;
  const out = createStereo(o.dur, sr);
  const n = out.left.length;
  const tonal = clamp(o.tonal ?? 0.3, 0, 1);
  const body = clamp(o.body ?? 0.2, 0, 1);
  const dir = (o.direction ?? 1) >= 0 ? 1 : -1;
  const width = clamp(o.width ?? 0.8, 0, 1);
  const pitch = o.pitch ?? 1;

  const bandTone = createSvf(sr);
  const bandTone2 = createSvf(sr);
  const broadLp = createSvf(sr);
  const broadHp = createSvf(sr);
  const bodyLp = createSvf(sr);
  const airAbs = [createOnePole(sr), createOnePole(sr)];
  let turb = 0;
  let turb2 = 0;
  let x = 0;
  // integrate position so the object is exactly in front of the listener at the apex
  const vAt = (t: number) => {
    const u = (t - o.apex) / Math.max(0.01, o.swing);
    return o.speed * Math.exp(-u * u * 2.2);
  };
  let xApex = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if (t >= o.apex && xApex === 0) xApex = x;
    x += vAt(t) / sr;
  }
  if (xApex === 0) xApex = x;
  x = -xApex;

  let prevR = Math.sqrt(x * x + o.distance * o.distance);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    const v = vAt(t);
    x += v / sr;
    const r = Math.sqrt(x * x + o.distance * o.distance);
    const vr = (r - prevR) * sr;
    prevR = r;
    const doppler = SPEED_OF_SOUND / (SPEED_OF_SOUND + vr);
    const vn = v / Math.max(0.1, o.speed);

    // intermittent turbulence: slow random walk that speeds up with velocity
    const tr = 0.002 + 0.02 * vn;
    turb += (rng.gauss() - turb) * tr;
    turb2 += (rng.gauss() - turb2) * tr * 3;
    const mod = 1 + 0.35 * turb + 0.15 * turb2;

    const fStrouhal = clamp(((0.2 * v) / o.diameter) * doppler * pitch, 60, 9000);
    const noise = rng.gauss();
    const tone =
      bandTone(noise, fStrouhal, 2 + 10 * tonal, 'bandn') * 0.75 +
      bandTone2(noise, fStrouhal * 2.02, 3 + 6 * tonal, 'bandn') * 0.25 * tonal;
    const broadFc = clamp((900 + 380 * v) * doppler * pitch, 300, 16000);
    const broad = broadHp(broadLp(noise, broadFc, 0.6, 'low'), 120 * pitch, 0.6, 'high');
    const push = bodyLp(rng.gauss(), clamp(70 + 9 * v, 60, 400) * pitch, 0.7, 'low');

    const amp = (Math.pow(vn, 3) * mod) / Math.max(0.25, r);
    const pushAmp = (Math.pow(vn, 2) * body * 1.8) / Math.max(0.25, r);
    const s = (tone * tonal * 1.1 + broad * (1 - 0.5 * tonal)) * amp + push * pushAmp;

    // air absorption: farther = duller
    const absFc = clamp(16000 / (0.4 + r), 2500, 18000);
    // stereo position from angle
    const angle = Math.atan2(x * dir, o.distance);
    const pan = Math.sin(angle) * width;
    const th = ((pan + 1) * Math.PI) / 4;
    const sl = airAbs[0](s, absFc * (pan > 0 ? 1 - 0.55 * pan : 1));
    const sR = airAbs[1](s, absFc * (pan < 0 ? 1 + 0.55 * pan : 1));
    out.left[i] += sl * Math.cos(th);
    out.right[i] += sR * Math.sin(th);
  }

  // align the measured loudness apex exactly to the requested time
  const measured = rmsApexSec(out.left, out.right, sr);
  return shiftStereo(out, o.apex - measured);
}

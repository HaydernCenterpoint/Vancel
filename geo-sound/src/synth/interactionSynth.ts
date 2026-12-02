import type {
  GeometrySoundEvent,
  PresetStyle,
  StylePresetConfig,
  SynthResult,
} from '../types.js';
import { STYLE_PRESETS } from '../presets.js';
import { clamp } from '../scales.js';
import {
  bounceSequence,
  createRng,
  createStereo,
  impact,
  latch,
  placeMono,
  resolveMaterial,
  roll,
  scrape,
  settle,
  shatter,
  stretchCreak,
  trimTail,
  type StereoBuffer,
} from '../physical/index.js';

/** How strongly each style favours a clear, quantizable pitch over raw physical inharmonicity. */
const TONAL_FOCUS: Record<PresetStyle, number> = {
  satisfying: 0.3,
  musical: 0.65,
  minimalist: 0.45,
  realistic: 0,
};

function finalizeStereoBuffer(buf: StereoBuffer, targetPeakLinear: number): void {
  const { left, right, sr } = buf;
  const n = left.length;
  if (n < 8) return;
  const fadeIn = Math.min(n >> 2, Math.max(8, Math.round(0.001 * sr)));
  const fadeOut = Math.min(n >> 2, Math.max(16, Math.round(0.012 * sr)));
  for (let i = 0; i < fadeIn; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeIn);
    left[i] *= w;
    right[i] *= w;
  }
  for (let i = 0; i < fadeOut; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeOut);
    left[n - 1 - i] *= w;
    right[n - 1 - i] *= w;
  }
  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    meanL += left[i];
    meanR += right[i];
  }
  meanL /= n;
  meanR /= n;
  let maxAbs = 1e-12;
  for (let i = 0; i < n; i++) {
    left[i] -= meanL;
    right[i] -= meanR;
    maxAbs = Math.max(maxAbs, Math.abs(left[i]), Math.abs(right[i]));
  }
  const g = targetPeakLinear / maxAbs;
  for (let i = 0; i < n; i++) {
    left[i] *= g;
    right[i] *= g;
  }
  left[0] = 0;
  right[0] = 0;
  left[n - 1] = 0;
  right[n - 1] = 0;
}

function fitTo(buf: StereoBuffer, dur: number | undefined): StereoBuffer {
  if (dur == null) return trimTail(buf, -66);
  const n = Math.max(128, Math.round(dur * buf.sr));
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  left.set(buf.left.subarray(0, Math.min(n, buf.left.length)));
  right.set(buf.right.subarray(0, Math.min(n, buf.right.length)));
  return { left, right, sr: buf.sr };
}

/**
 * Physically modelled geometry interaction synthesizer.
 * Each interaction is a real mechanism - Hertzian impacts on modal bodies, restitution-timed bounces,
 * rolling over a fractal surface, stick-slip scraping, fracture with falling fragments, seating,
 * elastic stretch/creak, and snap-fit latches - for all 7 materials. Style presets bias damping,
 * brightness and pitch clarity; they never paste synthetic layers on top.
 */
export function synthesizeInteraction(opts: {
  event: GeometrySoundEvent;
  freqHz: number;
  gain: number;
  pan: number;
  sr: number;
  seed: number;
  strikeOffset: number;
  dampingFactor: number;
  presetStyle: PresetStyle;
  quantized: boolean;
}): SynthResult {
  const { event, freqHz, gain, pan, sr, seed, strikeOffset, dampingFactor, presetStyle, quantized } = opts;
  const styleCfg: StylePresetConfig = STYLE_PRESETS[presetStyle] ?? STYLE_PRESETS.satisfying;
  const mat = resolveMaterial(event.material);
  const partner = event.secondaryMaterial ? resolveMaterial(event.secondaryMaterial) : undefined;
  const rng = createRng(seed);
  const force = clamp(event.force ?? 0.65, 0.02, 1);
  const damping = clamp(dampingFactor / Math.max(0.2, styleCfg.decayScale), 0.25, 4);
  const tonalFocus = quantized ? Math.max(TONAL_FOCUS[presetStyle] ?? 0.3, 0.35) : TONAL_FOCUS[presetStyle] ?? 0;
  const brightnessDb = styleCfg.brightnessBias * 12;
  // never strike the same spot twice: mix the caller's offset with per-seed randomness
  const strike = clamp(0.5 * strikeOffset + 0.5 * rng(), 0.04, 0.96);
  const f0 = clamp(freqHz, 40, sr * 0.3);
  const base = { sr, rng };

  const out = createStereo(0.05, sr);
  let stereo: StereoBuffer | null = null;
  let mono: Float32Array | null = null;

  switch (event.interaction) {
    case 'collision': {
      mono = impact({
        ...base, material: mat, f0, force, striker: partner ?? mat, strike, damping, tonalFocus, brightnessDb,
        rattle: mat.roughness * 0.35 * force,
      });
      if (partner && partner.id !== mat.id) {
        // the other body rings too
        const other = impact({ ...base, material: partner, f0: f0 * rng.range(0.6, 1.5), force: force * 0.55, striker: mat, damping, tonalFocus, brightnessDb, click: 0 });
        const n = Math.max(mono.length, other.length);
        const sum = new Float32Array(n);
        sum.set(mono);
        for (let i = 0; i < other.length; i++) sum[i] += other[i] * 0.6;
        mono = sum;
      }
      break;
    }
    case 'bounce': {
      mono = bounceSequence({
        ...base, material: mat, f0, force, striker: partner ?? 'stone', damping, tonalFocus, brightnessDb,
        height: 0.04 + 0.45 * force, maxBounces: 10,
      });
      break;
    }
    case 'rolling': {
      const speed = clamp((event.velocity ?? 2.2) * 0.3, 0.08, 3);
      const dur = clamp(event.duration ?? 0.3, 0.08, 2);
      mono = roll({ ...base, material: mat, surface: partner ?? 'wood', f0, dur, speed: (t) => speed * (1 + 0.15 * Math.sin(t * 9 + seed)), radius: 0.01 + 0.04 * clamp(event.size ?? 0.45, 0.05, 2) });
      break;
    }
    case 'friction': {
      const slip = clamp((event.slipSpeed ?? event.velocity ?? 1.8) * 0.3, 0.05, 3);
      const dur = clamp(event.duration ?? 0.3, 0.08, 2);
      mono = scrape({
        ...base, material: mat, surface: partner ?? 'stone', f0, dur, normal: 0.3 + 0.6 * force,
        speed: (t) => slip * Math.sin(Math.PI * Math.min(1, t / dur)) + 0.02,
      });
      break;
    }
    case 'breaking': {
      stereo = createStereo(1.8, sr);
      for (const piece of shatter({ ...base, material: mat, f0, force: 0.4 + 0.7 * force })) {
        placeMono(stereo, piece.mono, { at: piece.t, pan: clamp(pan + piece.pan * 0.7, -1, 1) });
      }
      break;
    }
    case 'merging': {
      mono = settle({ ...base, material: mat, partner, f0, force });
      break;
    }
    case 'stretching': {
      const dur = clamp(event.duration ?? 0.4, 0.12, 2);
      mono = stretchCreak({ ...base, material: mat, f0, dur, strain: event.strain ?? 1.25 });
      break;
    }
    case 'snapping': {
      mono = latch({ ...base, material: mat, f0, force });
      break;
    }
  }

  let result: StereoBuffer;
  if (stereo) {
    result = stereo;
  } else if (mono) {
    result = createStereo(mono.length / sr + 0.002, sr);
    placeMono(result, mono, { pan });
  } else {
    result = out;
  }
  result = fitTo(result, event.interaction === 'rolling' || event.interaction === 'friction' || event.interaction === 'stretching' ? undefined : event.duration);

  const targetPeak = event.interaction === 'rolling' || event.interaction === 'friction' ? 0.38 : 0.84;
  finalizeStereoBuffer(result, targetPeak);

  return {
    left: result.left,
    right: result.right,
    sr,
    meta: {
      interaction: event.interaction,
      material: event.material,
      secondaryMaterial: event.secondaryMaterial,
      preset: presetStyle,
      frequencyHz: Number(freqHz.toFixed(2)),
      gain: Number(gain.toFixed(3)),
      pan: Number(pan.toFixed(3)),
      dur_s: Number((result.left.length / sr).toFixed(4)),
      seed,
      quantized,
    },
  };
}

import type {
  AcousticAudit,
  ListenerPose,
  OfflineRenderOptions,
  OfflineRenderOutput,
  RecordedSoundEvent,
  Vec3,
} from '../types.js';
import { clamp } from '../scales.js';
import { synthesizeInteraction } from '../synth/interactionSynth.js';
import { applyRoom } from '../physical/room.js';

const DEFAULT_LISTENER: ListenerPose = {
  position: { x: 0, y: 2.2, z: 7.5 },
  forward: { x: 0, y: -0.25, z: -1 },
  up: { x: 0, y: 1, z: 0 },
};

/**
 * Computes deterministic 3D spatial stereo pan [-1, 1] and distance attenuation [0.15, 1]
 * relative to a 3D listener pose (Three.js right-handed coordinates).
 */
export function computeSpatialGainPan(
  pos: Vec3 | undefined,
  listener: ListenerPose = DEFAULT_LISTENER
): { pan: number; atten: number } {
  if (!pos) return { pan: 0, atten: 1 };
  const dx = pos.x - listener.position.x;
  const dy = pos.y - listener.position.y;
  const dz = pos.z - listener.position.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 1e-4) return { pan: 0, atten: 1 };

  // Right vector = normalize(forward x up)
  const fx = listener.forward.x;
  const fy = listener.forward.y;
  const fz = listener.forward.z;
  const up = listener.up ?? { x: 0, y: 1, z: 0 };
  let rx = fy * up.z - fz * up.y;
  let ry = fz * up.x - fx * up.z;
  let rz = fx * up.y - fy * up.x;
  const rLen = Math.hypot(rx, ry, rz) || 1;
  rx /= rLen;
  ry /= rLen;
  rz /= rLen;

  const pan = clamp((dx * rx + dy * ry + dz * rz) / Math.max(2.5, dist), -1, 1);
  const refDist = 4.0;
  const atten = clamp(refDist / (refDist + Math.max(0, dist - refDist) * 0.45), 0.18, 1.0);
  return { pan, atten };
}

/**
 * Smooth stereo-linked feed-forward dynamic range compressor.
 */
function applyDynamicCompression(
  left: Float32Array,
  right: Float32Array,
  sr: number,
  thresholdDb = -16,
  ratio = 3.2
): void {
  const thresh = Math.pow(10, thresholdDb / 20);
  const attCoef = Math.exp(-1 / (0.008 * sr));
  const relCoef = Math.exp(-1 / (0.16 * sr));
  let env = 0;

  for (let i = 0; i < left.length; i++) {
    const level = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    env = level > env ? attCoef * env + (1 - attCoef) * level : relCoef * env + (1 - relCoef) * level;
    if (env > thresh) {
      const overDb = 20 * Math.log10(env / thresh);
      const gainDb = -overDb * (1 - 1 / ratio);
      const g = Math.pow(10, gainDb / 20) * 1.15; // subtle makeup
      left[i] *= g;
      right[i] *= g;
    } else {
      left[i] *= 1.15;
      right[i] *= 1.15;
    }
  }
}

/**
 * Encodes stereo Float32 arrays into a standard 44-byte RIFF 16-bit PCM WAV buffer.
 */
export function encodeWav(left: Float32Array, right: Float32Array, sr = 48000): Uint8Array {
  const n = Math.min(left.length, right.length);
  const dataBytes = n * 4;
  const out = new Uint8Array(44 + dataBytes);
  const dv = new DataView(out.buffer);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i++) out[off + i] = s.charCodeAt(i);
  };

  writeStr(0, 'RIFF');
  dv.setUint32(4, 36 + dataBytes, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, 2, true);
  dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * 4, true);
  dv.setUint16(32, 4, true);
  dv.setUint16(34, 16, true);
  writeStr(36, 'data');
  dv.setUint32(40, dataBytes, true);

  for (let i = 0; i < n; i++) {
    const sL = Math.round(clamp(left[i], -1, 1) * 32767);
    const sR = Math.round(clamp(right[i], -1, 1) * 32767);
    dv.setInt16(44 + i * 4, sL, true);
    dv.setInt16(44 + i * 4 + 2, sR, true);
  }
  return out;
}

/**
 * Model-free acoustic audit (ITU-R BS.1770 K-weighted LUFS, peak dBFS, DC offset, edge fade, clipping).
 */
export function auditBuffer(left: Float32Array, right: Float32Array, sr = 48000): AcousticAudit {
  const n = Math.min(left.length, right.length);
  if (n === 0) {
    return {
      dur_s: 0,
      onset_s: 0,
      apex_s: 0,
      end_s: 0,
      peak_dbfs: -120,
      lufs_i: -120,
      dc_db: -240,
      edge_db: -240,
      clip_runs: 0,
      pass: false,
    };
  }

  const mono = new Float64Array(n);
  let peak = 0;
  let sumMean = 0;
  let clipRuns = 0;
  let curClip = 0;

  for (let i = 0; i < n; i++) {
    const m = 0.5 * (left[i] + right[i]);
    mono[i] = m;
    sumMean += m;
    const absMax = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (absMax > peak) peak = absMax;
    if (absMax >= 0.998) {
      curClip += 1;
      if (curClip === 3) clipRuns += 1;
    } else {
      curClip = 0;
    }
  }

  const mean = sumMean / n;
  const dcDb = 20 * Math.log10(Math.abs(mean) / (peak + 1e-12) + 1e-12);
  const edgeMax = Math.max(
    Math.abs(left[0]),
    Math.abs(right[0]),
    Math.abs(left[n - 1]),
    Math.abs(right[n - 1])
  );
  const edgeDb = 20 * Math.log10(edgeMax / (peak + 1e-12) + 1e-12);
  const peakDbfs = 20 * Math.log10(peak + 1e-12);

  // Onset / Apex / End from 5ms windowed RMS
  const win = Math.max(16, Math.round(0.005 * sr));
  const hop = Math.max(8, Math.round(0.001 * sr));
  let maxRms = 1e-12;
  let apexSample = 0;
  for (let start = 0; start + win <= n; start += hop) {
    let s2 = 0;
    for (let j = 0; j < win; j++) s2 += mono[start + j] * mono[start + j];
    const r = Math.sqrt(s2 / win);
    if (r > maxRms) {
      maxRms = r;
      apexSample = start + (win >> 1);
    }
  }

  const onsetThresh = maxRms * Math.pow(10, -30 / 20);
  const endThresh = maxRms * Math.pow(10, -50 / 20);
  let onsetSample = 0;
  let endSample = n - 1;
  for (let start = 0; start + win <= n; start += hop) {
    let s2 = 0;
    for (let j = 0; j < win; j++) s2 += mono[start + j] * mono[start + j];
    const r = Math.sqrt(s2 / win);
    if (r >= onsetThresh) {
      onsetSample = start;
      break;
    }
  }
  for (let start = Math.max(0, n - win); start >= 0; start -= hop) {
    let s2 = 0;
    for (let j = 0; j < win; j++) s2 += mono[start + j] * mono[start + j];
    const r = Math.sqrt(s2 / win);
    if (r >= endThresh) {
      endSample = Math.min(n - 1, start + win);
      break;
    }
  }

  // ITU-R BS.1770 K-Weighting
  let z1a = 0, z2a = 0, z1b = 0, z2b = 0;
  let kSumSq = 0;
  for (let i = 0; i < n; i++) {
    const x = mono[i];
    const w1 = x - -1.69065929318241 * z1a - 0.73248077421585 * z2a;
    const y1 = 1.53512485958697 * w1 + -2.69169618940638 * z1a + 1.19839281085285 * z2a;
    z2a = z1a;
    z1a = w1;
    const w2 = y1 - -1.99004745483398 * z1b - 0.99007225036621 * z2b;
    const y2 = w2 - 2.0 * z1b + z2b;
    z2b = z1b;
    z1b = w2;
    kSumSq += y2 * y2;
  }
  const lufsI = -0.691 + 10 * Math.log10(kSumSq / n + 1e-12);

  return {
    dur_s: Number((n / sr).toFixed(4)),
    onset_s: Number((onsetSample / sr).toFixed(4)),
    apex_s: Number((apexSample / sr).toFixed(4)),
    end_s: Number((endSample / sr).toFixed(4)),
    peak_dbfs: Number(peakDbfs.toFixed(2)),
    lufs_i: Number(lufsI.toFixed(2)),
    dc_db: Number(dcDb.toFixed(1)),
    edge_db: Number(edgeDb.toFixed(1)),
    clip_runs: clipRuns,
    pass: peakDbfs <= -1.0 && dcDb <= -40 && edgeDb <= -40 && clipRuns === 0,
  };
}

/**
 * Deterministic offline timeline renderer producing 48 kHz stereo PCM + RIFF WAV + audit.
 */
export function renderOfflineTimeline(
  events: RecordedSoundEvent[],
  opts: OfflineRenderOptions,
  sr = 48000
): OfflineRenderOutput {
  const duration = Math.max(0.25, opts.duration);
  const totalSamples = Math.max(128, Math.round(duration * sr));
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);

  const listener = opts.listener ?? DEFAULT_LISTENER;
  const useSpatial = opts.spatial ?? true;
  const sorted = [...events].sort((a, b) => a.time - b.time);

  for (const rec of sorted) {
    const startIdx = Math.round(rec.time * sr);
    if (startIdx >= totalSamples) continue;

    let pan = rec.pan;
    let atten = 1;
    if (useSpatial && rec.event.position) {
      const sp = computeSpatialGainPan(rec.event.position, listener);
      pan = sp.pan;
      atten = sp.atten;
    }

    const synth = synthesizeInteraction({
      event: rec.event,
      freqHz: rec.frequencyHz,
      gain: rec.gain * atten,
      pan,
      sr,
      seed: rec.seed,
      strikeOffset: 0.36,
      dampingFactor: 1.0,
      presetStyle: rec.preset,
      quantized: rec.event.quantize ?? true,
    });

    const g = rec.gain * atten;
    for (let i = 0; i < synth.left.length; i++) {
      const dst = startIdx + i;
      if (dst >= 0 && dst < totalSamples) {
        left[dst] += synth.left[i] * g;
        right[dst] += synth.right[i] * g;
      }
    }
  }

  // Real room acoustics (image-source early reflections + frequency-dependent tail)
  const wet = opts.reverbWet ?? 0.22;
  if (wet > 0.001) {
    const roomed = applyRoom({ left, right, sr }, { preset: wet >= 0.3 ? 'room' : 'studio', wet, keepTail: false });
    left.set(roomed.left);
    right.set(roomed.right);
  }
  if (opts.compression ?? true) {
    applyDynamicCompression(left, right, sr);
  }

  // Soft-saturate + ceiling limiter + edge fade + DC removal
  const fadeSamples = Math.min(totalSamples >> 2, Math.max(16, Math.round(0.004 * sr)));
  for (let i = 0; i < fadeSamples; i++) {
    const w = 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    left[i] *= w;
    right[i] *= w;
    left[totalSamples - 1 - i] *= w;
    right[totalSamples - 1 - i] *= w;
  }

  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < totalSamples; i++) {
    meanL += left[i];
    meanR += right[i];
  }
  meanL /= totalSamples;
  meanR /= totalSamples;

  let maxAbs = 1e-12;
  for (let i = 0; i < totalSamples; i++) {
    left[i] = Math.tanh((left[i] - meanL) * 0.96);
    right[i] = Math.tanh((right[i] - meanR) * 0.96);
    const a = Math.max(Math.abs(left[i]), Math.abs(right[i]));
    if (a > maxAbs) maxAbs = a;
  }

  const ceilingDb = opts.ceilingDb ?? -2.0;
  const ceilingLin = Math.pow(10, ceilingDb / 20);
  if (maxAbs > ceilingLin || maxAbs > 0.1) {
    const norm = Math.min(1.8, ceilingLin / maxAbs);
    for (let i = 0; i < totalSamples; i++) {
      left[i] *= norm;
      right[i] *= norm;
    }
  }

  left[0] = 0;
  right[0] = 0;
  left[totalSamples - 1] = 0;
  right[totalSamples - 1] = 0;

  const wav = encodeWav(left, right, sr);
  const audit = auditBuffer(left, right, sr);

  return {
    left,
    right,
    sr,
    wav,
    audit,
    eventCount: sorted.length,
  };
}

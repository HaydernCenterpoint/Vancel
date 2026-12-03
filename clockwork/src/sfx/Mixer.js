/**
 * SoundForge Offline Timeline Mixer & Mastering Pipeline (Node-only).
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DEFAULT_SR, clamp, masterToLufs, measureAndAudit } from './dsp.js';
import { renderSound, encodeWav, stripSoundExt } from './SoundBank.js';

export function readWavFile(wavPath, targetSr = DEFAULT_SR) {
  const buf = fs.readFileSync(wavPath);
  if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    throw new Error(`Invalid WAV header in ${wavPath}`);
  }

  let off = 12;
  let channels = 2;
  let sr = targetSr;
  let bits = 16;
  let audioFormat = 1;
  let dataStart = -1;
  let dataLen = 0;

  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    const body = off + 8;
    if (id === 'fmt ') {
      audioFormat = buf.readUInt16LE(body);
      channels = buf.readUInt16LE(body + 2);
      sr = buf.readUInt32LE(body + 4);
      bits = buf.readUInt16LE(body + 14);
    } else if (id === 'data') {
      dataStart = body;
      dataLen = Math.min(size, buf.length - body);
      break;
    }
    off = body + size + (size & 1);
  }

  if (dataStart < 0) throw new Error(`Missing data chunk in ${wavPath}`);

  const bytesPerSample = bits / 8;
  const frameBytes = channels * bytesPerSample;
  const frameCount = Math.floor(dataLen / frameBytes);
  const rawL = new Float64Array(frameCount);
  const rawR = new Float64Array(frameCount);

  for (let i = 0; i < frameCount; i++) {
    const base = dataStart + i * frameBytes;
    const readSample = (ch) => {
      const p = base + ch * bytesPerSample;
      if (audioFormat === 3 && bits === 32) return buf.readFloatLE(p);
      if (bits === 16) return buf.readInt16LE(p) / 32768;
      if (bits === 24) {
        const b0 = buf[p];
        const b1 = buf[p + 1];
        const b2 = buf[p + 2];
        let v = (b2 << 16) | (b1 << 8) | b0;
        if (v & 0x800000) v |= ~0xffffff;
        return v / 8388608;
      }
      return 0;
    };
    const l = readSample(0);
    const r = channels > 1 ? readSample(1) : l;
    rawL[i] = l;
    rawR[i] = r;
  }

  if (sr === targetSr) return { left: rawL, right: rawR, sr };

  const outLen = Math.max(1, Math.round((frameCount * targetSr) / sr));
  const outL = new Float64Array(outLen);
  const outR = new Float64Array(outLen);
  const ratio = sr / targetSr;
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const idx2 = Math.min(frameCount - 1, idx + 1);
    outL[i] = rawL[idx] * (1 - frac) + rawL[idx2] * frac;
    outR[i] = rawR[idx] * (1 - frac) + rawR[idx2] * frac;
  }
  return { left: outL, right: outR, sr: targetSr };
}

/**
 * Render and mix timeline SFX cues (+ optional VO & BGM with smooth RMS ducking) into stereo buffers.
 */
export function mixTimeline({
  cues = [],
  duration = null,
  sr = DEFAULT_SR,
  voWavPath = null,
  bgmWavPath = null,
  bgmDb = -22,
  ceilingDb = -2.0,
} = {}) {
  const cache = new Map();
  const resolvedCues = [];
  let maxEnd = 0;
  const variationCounters = new Map();

  for (const cue of cues) {
    const cleanName = stripSoundExt(cue.name);
    // Anti-repetition: rotate a variation seed per repeated unnamed take.
    let seed = cue.seed;
    if (seed == null) {
      const count = (variationCounters.get(cleanName) || 0) + 1;
      variationCounters.set(cleanName, count);
      seed = count;
    }
    const key = JSON.stringify([cleanName, seed, cue.dur ?? null, cue.apex ?? null, cue.pitch ?? null, cue.note ?? null, cue.pan ?? 0, sr]);
    let rendered = cache.get(key);
    if (!rendered) {
      rendered = renderSound(cleanName, {
        seed,
        dur: cue.dur ?? undefined,
        apex: cue.apex ?? undefined,
        pitch: cue.pitch ?? undefined,
        note: cue.note ?? undefined,
        pan: cue.pan ?? 0,
        sr,
      });
      cache.set(key, rendered);
    }
    const at = Number(cue.at) || 0;
    const startAt = cue.align === 'apex' ? Math.max(0, at - rendered.meta.apex_s) : Math.max(0, at);
    const endAt = startAt + rendered.meta.dur_s;
    if (endAt > maxEnd) maxEnd = endAt;
    resolvedCues.push({
      ...cue,
      name: cleanName,
      seed,
      startAt,
      endAt,
      meta: rendered.meta,
      _rendered: rendered,
    });
  }

  const totalDur = duration != null ? Number(duration) : Math.max(0.5, maxEnd);
  const n = Math.max(2, Math.round(totalDur * sr));
  const busL = new Float64Array(n);
  const busR = new Float64Array(n);

  for (const rc of resolvedCues) {
    const { left: sL, right: sR } = rc._rendered;
    const gain = rc.volume != null ? Number(rc.volume) : 0.75;
    const i0 = Math.max(0, Math.round(rc.startAt * sr));
    const avail = Math.min(sL.length, n - i0);
    if (avail <= 0) continue;
    const truncated = avail < sL.length;
    const truncFade = Math.min(avail, Math.round(0.005 * sr));
    for (let i = 0; i < avail; i++) {
      let w = gain;
      if (truncated && i >= avail - truncFade) {
        const rem = avail - 1 - i;
        w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / Math.max(1, truncFade));
      }
      busL[i0 + i] += sL[i] * w;
      busR[i0 + i] += sR[i] * w;
    }
    delete rc._rendered;
  }

  let vo = null;
  if (voWavPath && fs.existsSync(voWavPath)) {
    vo = readWavFile(voWavPath, sr);
    const len = Math.min(n, vo.left.length);
    for (let i = 0; i < len; i++) {
      busL[i] += vo.left[i];
      busR[i] += vo.right[i];
    }
  }

  if (bgmWavPath && fs.existsSync(bgmWavPath)) {
    const bgm = readWavFile(bgmWavPath, sr);
    const bgmGain = Math.pow(10, bgmDb / 20);
    const attCoeff = Math.exp(-1 / (0.040 * sr));
    const relCoeff = Math.exp(-1 / (0.240 * sr));
    let env = 0;

    for (let i = 0; i < n; i++) {
      let detector = 0;
      if (vo && i < vo.left.length) {
        detector = 0.5 * (Math.abs(vo.left[i]) + Math.abs(vo.right[i]));
      } else {
        detector = 0.35 * (Math.abs(busL[i]) + Math.abs(busR[i]));
      }
      env = detector > env ? attCoeff * env + (1 - attCoeff) * detector : relCoeff * env + (1 - relCoeff) * detector;
      const duck = clamp(1.0 - env * 2.8, 0.32, 1.0);
      const bi = i % Math.max(1, bgm.left.length);
      busL[i] += bgm.left[bi] * bgmGain * duck;
      busR[i] += bgm.right[bi] * bgmGain * duck;
    }
  }

  // Edge fade, DC removal, and ceiling protection.
  const fadeSamples = Math.min(n >> 2, Math.max(2, Math.round(0.002 * sr)));
  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    meanL += busL[i];
    meanR += busR[i];
  }
  meanL /= n;
  meanR /= n;

  const win = new Float64Array(n);
  let winSum = 0;
  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    const rem = n - 1 - i;
    if (rem < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeSamples);
    win[i] = w;
    winSum += w;
    busL[i] = (busL[i] - meanL) * w;
    busR[i] = (busR[i] - meanR) * w;
  }

  if (winSum > 1) {
    let resL = 0;
    let resR = 0;
    for (let i = 0; i < n; i++) {
      resL += busL[i];
      resR += busR[i];
    }
    const cL = resL / winSum;
    const cR = resR / winSum;
    for (let i = 0; i < n; i++) {
      busL[i] -= cL * win[i];
      busR[i] -= cR * win[i];
    }
  }

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(busL[i]), Math.abs(busR[i]));
    if (a > maxAbs) maxAbs = a;
  }

  const ceilingLin = Math.pow(10, ceilingDb / 20);
  const scale = maxAbs > ceilingLin ? ceilingLin / maxAbs : 1.0;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    outL[i] = busL[i] * scale;
    outR[i] = busR[i] * scale;
  }
  outL[0] = 0;
  outR[0] = 0;
  outL[n - 1] = 0;
  outR[n - 1] = 0;

  const audit = measureAndAudit(outL, outR, sr);
  return { left: outL, right: outR, sr, audit, resolvedCues };
}

/**
 * Blend any number of stereo audio mixes `{ mix, gain }` into one normalized stereo master.
 */
export function blendAudioTracks(tracks = [], { ceilingDb = -2.0, duration = null } = {}) {
  const valid = (tracks || []).filter((t) => t?.mix?.left?.length);
  const sr =
    valid[0]?.mix?.sr ||
    valid[0]?.mix?.sampleRate ||
    DEFAULT_SR;
  let n = duration != null ? Math.max(2, Math.round(duration * sr)) : 2;
  if (duration == null) {
    for (const t of valid) {
      const off = Math.round((t.offsetSec || 0) * sr);
      if (off + t.mix.left.length > n) n = off + t.mix.left.length;
    }
  }

  const busL = new Float64Array(n);
  const busR = new Float64Array(n);
  let resolvedCues = [];

  for (const entry of valid) {
    const { mix, gain = 1.0, offsetSec = 0 } = entry;
    const i0 = Math.round(offsetSec * sr);
    const len = mix.left.length;
    for (let i = 0; i < len; i++) {
      const dst = i0 + i;
      if (dst < 0 || dst >= n) continue;
      busL[dst] += mix.left[i] * gain;
      busR[dst] += mix.right[i] * gain;
    }
    if (resolvedCues.length === 0 && Array.isArray(mix.resolvedCues)) {
      resolvedCues = mix.resolvedCues;
    }
  }

  const fadeSamples = Math.min(n >> 2, Math.max(2, Math.round(0.002 * sr)));
  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    meanL += busL[i];
    meanR += busR[i];
  }
  meanL /= n;
  meanR /= n;

  const win = new Float64Array(n);
  let winSum = 0;
  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    const rem = n - 1 - i;
    if (rem < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeSamples);
    win[i] = w;
    winSum += w;
    busL[i] = (busL[i] - meanL) * w;
    busR[i] = (busR[i] - meanR) * w;
  }

  if (winSum > 1) {
    let resL = 0;
    let resR = 0;
    for (let i = 0; i < n; i++) {
      resL += busL[i];
      resR += busR[i];
    }
    const cL = resL / winSum;
    const cR = resR / winSum;
    for (let i = 0; i < n; i++) {
      busL[i] -= cL * win[i];
      busR[i] -= cR * win[i];
    }
  }

  let maxAbs = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(busL[i]), Math.abs(busR[i]));
    if (a > maxAbs) maxAbs = a;
  }

  const ceilingLin = Math.pow(10, ceilingDb / 20);
  const scale = maxAbs > ceilingLin ? ceilingLin / maxAbs : 1.0;
  const outL = new Float32Array(n);
  const outR = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    outL[i] = busL[i] * scale;
    outR[i] = busR[i] * scale;
  }
  outL[0] = 0;
  outR[0] = 0;
  outL[n - 1] = 0;
  outR[n - 1] = 0;

  const audit = measureAndAudit(outL, outR, sr);
  return {
    left: outL,
    right: outR,
    sr,
    audit,
    resolvedCues,
  };
}

/**
 * Blend primary English/Multilingual Voiceover with beatless AmbientPad, SoundForge SFX,
 * and @clockwork/geo-sound beds using smooth pause-swell + speech-clarity ducking.
 */
export function mixVoiceoverMaster({
  vo,
  ambient = null,
  sfx = null,
  geo = null,
  duration = null,
  sr = DEFAULT_SR,
  ambientDb = -23,
  sfxGain = 0.42,
  geoGain = 0.48,
  ceilingDb = -2.0,
  /** When set (e.g. -13.5), master the bus to this integrated LUFS with the
   * built-in lookahead limiter instead of plain ceiling normalization. */
  targetLufs = null,
} = {}) {
  const n =
    duration != null
      ? Math.max(2, Math.round(Number(duration) * sr))
      : Math.max(
          2,
          vo?.left?.length || 0,
          ambient?.left?.length || 0,
          sfx?.left?.length || 0,
          geo?.left?.length || 0
        );

  const busL = new Float64Array(n);
  const busR = new Float64Array(n);

  const ambAtt = Math.exp(-1 / (0.025 * sr));
  const ambRel = Math.exp(-1 / (0.380 * sr));
  const sfxAtt = Math.exp(-1 / (0.015 * sr));
  const sfxRel = Math.exp(-1 / (0.140 * sr));

  const ambientBase = Math.pow(10, ambientDb / 20);
  const ambLen = ambient?.left?.length || 0;
  const sfxLen = sfx?.left?.length || 0;
  const geoLen = geo?.left?.length || 0;
  const voLen = vo?.left?.length || 0;

  let voEnvAmb = 0;
  let voEnvSfx = 0;
  let voSqSpeech = 0;
  let bedSqSpeech = 0;
  let speechSamples = 0;

  for (let i = 0; i < n; i++) {
    const vl = i < voLen ? vo.left[i] : 0;
    const vr = i < voLen ? vo.right[i] : 0;
    const mag = 0.5 * (Math.abs(vl) + Math.abs(vr));

    voEnvAmb = mag > voEnvAmb ? ambAtt * voEnvAmb + (1 - ambAtt) * mag : ambRel * voEnvAmb + (1 - ambRel) * mag;
    voEnvSfx = mag > voEnvSfx ? sfxAtt * voEnvSfx + (1 - sfxAtt) * mag : sfxRel * voEnvSfx + (1 - sfxRel) * mag;

    const speechActiveAmb = clamp((voEnvAmb - 0.008) / 0.028, 0, 1);
    const speechActiveSfx = clamp((voEnvSfx - 0.008) / 0.028, 0, 1);

    // +5.0 dB (~1.778x) gentle swell during pauses/chapter cards; sits at ambientDb during speech
    const ambGain = ambientBase * (1.778 - 0.778 * speechActiveAmb);
    // -4.5 dB (~0.596x) clarity ducking on micro-SFX during spoken syllables
    const sfxDuck = 1.0 - 0.404 * speechActiveSfx;

    let bedL = 0;
    let bedR = 0;
    if (ambLen > 0) {
      const ai = i % ambLen;
      bedL += ambient.left[ai] * ambGain;
      bedR += ambient.right[ai] * ambGain;
    }
    if (i < sfxLen) {
      bedL += sfx.left[i] * sfxGain * sfxDuck;
      bedR += sfx.right[i] * sfxGain * sfxDuck;
    }
    if (i < geoLen) {
      bedL += geo.left[i] * geoGain * sfxDuck;
      bedR += geo.right[i] * geoGain * sfxDuck;
    }

    busL[i] = vl + bedL;
    busR[i] = vr + bedR;

    if (voEnvAmb > 0.022) {
      voSqSpeech += 0.5 * (vl * vl + vr * vr);
      bedSqSpeech += 0.5 * (bedL * bedL + bedR * bedR);
      speechSamples++;
    }
  }

  const speechSeparationDb =
    speechSamples > 0
      ? Number((10 * Math.log10((voSqSpeech + 1e-12) / (bedSqSpeech + 1e-12))).toFixed(2))
      : null;

  const fadeSamples = Math.min(n >> 2, Math.max(2, Math.round(0.002 * sr)));
  let meanL = 0;
  let meanR = 0;
  for (let i = 0; i < n; i++) {
    meanL += busL[i];
    meanR += busR[i];
  }
  meanL /= n;
  meanR /= n;

  const win = new Float64Array(n);
  let winSum = 0;
  for (let i = 0; i < n; i++) {
    let w = 1.0;
    if (i < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * i) / fadeSamples);
    const rem = n - 1 - i;
    if (rem < fadeSamples) w *= 0.5 - 0.5 * Math.cos((Math.PI * rem) / fadeSamples);
    win[i] = w;
    winSum += w;
    busL[i] = (busL[i] - meanL) * w;
    busR[i] = (busR[i] - meanR) * w;
  }

  if (winSum > 1) {
    let resL = 0;
    let resR = 0;
    for (let i = 0; i < n; i++) {
      resL += busL[i];
      resR += busR[i];
    }
    const cL = resL / winSum;
    const cR = resR / winSum;
    for (let i = 0; i < n; i++) {
      busL[i] -= cL * win[i];
      busR[i] -= cR * win[i];
    }
  }

  let outL;
  let outR;
  let masterInfo = null;
  if (targetLufs != null && Number.isFinite(Number(targetLufs))) {
    const mastered = masterToLufs(busL, busR, sr, {
      targetLufs: Number(targetLufs),
      ceilingDb: Math.min(ceilingDb, -1.0),
    });
    outL = mastered.left;
    outR = mastered.right;
    masterInfo = {
      gainDb: mastered.gainDb,
      lufs_i: mastered.lufs_i,
      tp_dbfs: mastered.tp_dbfs,
      targetLufs: Number(targetLufs),
    };
  } else {
    let maxAbs = 0;
    for (let i = 0; i < n; i++) {
      const a = Math.max(Math.abs(busL[i]), Math.abs(busR[i]));
      if (a > maxAbs) maxAbs = a;
    }

    const ceilingLin = Math.pow(10, ceilingDb / 20);
    const scale = maxAbs > ceilingLin ? ceilingLin / maxAbs : 1.0;
    outL = new Float32Array(n);
    outR = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      outL[i] = busL[i] * scale;
      outR[i] = busR[i] * scale;
    }
  }
  outL[0] = 0;
  outR[0] = 0;
  outL[n - 1] = 0;
  outR[n - 1] = 0;

  const audit = measureAndAudit(outL, outR, sr);
  return {
    left: outL,
    right: outR,
    sr,
    audit,
    resolvedCues: sfx?.resolvedCues ?? [],
    speechSeparationDb,
    mastering: masterInfo,
  };
}

/**
 * Blend a secondary stereo mix (e.g. @clockwork/geo-sound offline mix) with the SoundForge mix.
 */
export function blendAudioMixes(
  primaryMix,
  secondaryMix,
  { primaryGain = 0.74, secondaryGain = 0.88, ceilingDb = -2.0 } = {}
) {
  return blendAudioTracks(
    [
      { mix: primaryMix, gain: primaryGain },
      { mix: secondaryMix, gain: secondaryGain },
    ],
    { ceilingDb }
  );
}

/**
 * Write a mixed stereo timeline buffer to a 16-bit PCM WAV file and return its audit.
 */
export function writeMixWav(outPath, mix) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const wav = encodeWav(mix.left, mix.right, mix.sr || DEFAULT_SR);
  fs.writeFileSync(outPath, wav);
  return mix.audit || measureAndAudit(mix.left, mix.right, mix.sr || DEFAULT_SR);
}

/**
 * Master a WAV file via FFmpeg EBU R128 loudnorm.
 */
export function masterWithFfmpeg(inWav, outPath, { lufs = -14.0, tp = -1.5, lra = 6.5 } = {}) {
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const af = `loudnorm=I=${lufs}:TP=${tp}:LRA=${lra}`;
  execFileSync('ffmpeg', ['-y', '-i', inWav, '-af', af, outPath], { stdio: 'pipe' });
  return outPath;
}

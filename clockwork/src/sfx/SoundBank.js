/**
 * SoundForge SoundBank — Parametric SFX Synthesis & WebAudio / WAV Export (Browser + Node, pure JS).
 */

import { DEFAULT_SR, clamp, noteToHz, normalizeAndPolish, measureAndAudit } from './dsp.js';
import { RECIPES, RECIPE_META } from './recipes.js';

export { noteToHz };

export function stripSoundExt(name) {
  return String(name ?? '').trim().replace(/\.(mp3|wav)$/i, '');
}

/**
 * Render a named SoundForge preset into polished 48 kHz stereo Float32Array buffers + acoustic meta.
 */
export function renderSound(name, opts = {}) {
  const cleanName = stripSoundExt(name);
  const recipe = RECIPES[cleanName];
  const spec = RECIPE_META[cleanName];
  if (!recipe || !spec) {
    throw new Error(`Unknown SoundForge recipe '${name}' (available: ${Object.keys(RECIPES).join(', ')})`);
  }

  const seed = opts.seed ?? 1;
  const sr = opts.sr || DEFAULT_SR;
  const raw = recipe({ ...opts, seed, sr });

  const polished = normalizeAndPolish(raw.left, raw.right, raw.sr, {
    peakDb: opts.peakDb ?? -1.5,
    fadeInMs: opts.fadeInMs ?? spec.fadeInMs ?? 1.5,
    fadeOutMs: opts.fadeOutMs ?? spec.fadeOutMs ?? 6.0,
  });

  const audit = measureAndAudit(polished.left, polished.right, raw.sr);

  return {
    left: polished.left,
    right: polished.right,
    sr: raw.sr,
    meta: {
      name: cleanName,
      seed,
      sr: raw.sr,
      ...audit,
    },
  };
}

/**
 * List catalog metadata for all 21 built-in SoundForge presets.
 */
export function listSounds() {
  return Object.values(RECIPE_META).map((m) => ({
    name: m.name,
    family: m.family,
    description: m.description,
    defaultDur: m.defaultDur,
    supportsPitch: m.supportsPitch,
    supportsApex: m.supportsApex,
  }));
}

function writeAscii(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * Encode stereo Float32Array buffers as a standard 44-byte RIFF 16-bit PCM WAV Uint8Array.
 */
export function encodeWav(left, right, sr = DEFAULT_SR) {
  const n = Math.min(left.length, right.length);
  const dataBytes = n * 4;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);

  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);       // PCM chunk size
  view.setUint16(20, 1, true);        // PCM format
  view.setUint16(22, 2, true);        // Stereo
  view.setUint32(24, sr, true);       // Sample rate
  view.setUint32(28, sr * 4, true);   // Byte rate
  view.setUint16(32, 4, true);        // Block align
  view.setUint16(34, 16, true);       // Bits per sample
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);

  let off = 44;
  for (let i = 0; i < n; i++) {
    const sL = i === 0 || i === n - 1 ? 0 : Math.round(clamp(left[i], -1, 1) * 32767);
    const sR = i === 0 || i === n - 1 ? 0 : Math.round(clamp(right[i], -1, 1) * 32767);
    view.setInt16(off, sL, true);
    view.setInt16(off + 2, sR, true);
    off += 4;
  }

  return new Uint8Array(buf);
}

/**
 * Convert rendered stereo buffers into a WebAudio AudioBuffer.
 */
export function toAudioBuffer(audioCtx, rendered) {
  const n = rendered.left.length;
  const buf = audioCtx.createBuffer(2, n, rendered.sr);
  buf.getChannelData(0).set(rendered.left);
  buf.getChannelData(1).set(rendered.right);
  return buf;
}

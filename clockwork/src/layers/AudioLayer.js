/**
 * AudioLayer & `sfx()` Timeline/Player Cue Binding (Browser + Node, pure JS).
 */

import { renderSound, stripSoundExt, toAudioBuffer } from '../sfx/SoundBank.js';

export class AudioLayer {
  constructor(player = null) {
    this.player = player;
    this.cues = [];
    this.geoCues = [];
    this.volume = 1.0;
    this.muted = false;

    this._ctx = null;
    this._masterGain = null;
    this._renderCache = new Map();
    this._bufferCache = new Map();
    this._triggered = new Set();
    this._lastT = -1;
    this._nextId = 1;
    this._variationCounters = new Map();
  }

  _cacheKey(name, opts) {
    return JSON.stringify([
      name,
      opts.seed ?? 1,
      opts.dur ?? null,
      opts.apex ?? null,
      opts.pitch ?? null,
      opts.note ?? null,
      opts.pan ?? 0,
    ]);
  }

  _getRendered(name, opts) {
    const key = this._cacheKey(name, opts);
    let rendered = this._renderCache.get(key);
    if (!rendered) {
      rendered = renderSound(name, {
        seed: opts.seed ?? 1,
        dur: opts.dur ?? undefined,
        apex: opts.apex ?? undefined,
        pitch: opts.pitch ?? undefined,
        note: opts.note ?? undefined,
        pan: opts.pan ?? 0,
      });
      this._renderCache.set(key, rendered);
    }
    return { key, rendered };
  }

  /**
   * Register an SFX cue at `at` seconds (or aligned by `apex` when `align: 'apex'`).
   */
  addCue(name, at, opts = {}) {
    const cleanName = stripSoundExt(name);
    // Anti-repetition: cues without an explicit seed get a per-name rotating
    // variation so repeated events are never identical physical takes (each seed
    // is a different strike point / detune / contact time). Deterministic per
    // registration order; pin `seed` to force a specific take.
    let seed = opts.seed;
    if (seed == null) {
      const count = (this._variationCounters.get(cleanName) || 0) + 1;
      this._variationCounters.set(cleanName, count);
      seed = count;
    }
    const normalizedOpts = {
      volume: opts.volume ?? 0.75,
      pitch: opts.pitch ?? null,
      note: opts.note ?? null,
      pan: opts.pan ?? 0,
      dur: opts.dur ?? null,
      apex: opts.apex ?? null,
      align: opts.align ?? 'start',
      seed,
    };

    const { key, rendered } = this._getRendered(cleanName, normalizedOpts);
    const timeAt = Number(at) || 0;
    const startAt = normalizedOpts.align === 'apex'
      ? Math.max(0, timeAt - rendered.meta.apex_s)
      : Math.max(0, timeAt);

    const cue = {
      id: this._nextId++,
      at: timeAt,
      startAt,
      name: cleanName,
      ...normalizedOpts,
      meta: rendered.meta,
      _cacheKey: key,
    };
    this.cues.push(cue);
    return cue;
  }

  clear() {
    this.cues.length = 0;
    this.geoCues.length = 0;
    this._triggered.clear();
    this._lastT = -1;
    // Reset anti-repetition rotation so rebuilding the same scene reproduces the
    // same seeds and reuses cached renders instead of accumulating new takes.
    this._variationCounters.clear();
  }

  /**
   * Register a procedural @clockwork/geo-sound cue in a browser-safe plain object.
   */
  addGeoCue(eventOrPreset, at = 0, overrides = {}) {
    const base = typeof eventOrPreset === 'string' ? { presetName: eventOrPreset } : (eventOrPreset || {});
    const cue = {
      ...base,
      ...overrides,
      time: Math.max(0, Number(at) || 0),
    };
    this.geoCues.push(cue);
    return cue;
  }

  collectGeoCues() {
    return [...this.geoCues].sort((a, b) => a.time - b.time);
  }

  collectCues() {
    return [...this.cues]
      .sort((a, b) => a.startAt - b.startAt || a.at - b.at)
      .map(({ _cacheKey, id, ...rest }) => rest);
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(2, Number(v) || 0));
    this._applyMasterGain();
  }

  setMuted(m) {
    this.muted = Boolean(m);
    this._applyMasterGain();
  }

  _applyMasterGain() {
    if (this._masterGain && this._ctx) {
      const target = this.muted ? 0 : this.volume;
      this._masterGain.gain.setValueAtTime(target, this._ctx.currentTime);
    }
  }

  _ensureWebAudio() {
    if (this._ctx) {
      if (this._ctx.state === 'suspended') {
        this._ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
    if (!AudioCtx) return false;
    this._ctx = new AudioCtx();
    this._masterGain = this._ctx.createGain();
    this._masterGain.gain.value = this.muted ? 0 : this.volume;
    this._masterGain.connect(this._ctx.destination);
    return true;
  }

  _triggerWebAudio(cue) {
    if (!this._ensureWebAudio()) return;
    let audioBuf = this._bufferCache.get(cue._cacheKey);
    if (!audioBuf) {
      const { rendered } = this._getRendered(cue.name, cue);
      audioBuf = toAudioBuffer(this._ctx, rendered);
      this._bufferCache.set(cue._cacheKey, audioBuf);
    }

    const src = this._ctx.createBufferSource();
    src.buffer = audioBuf;

    const gainNode = this._ctx.createGain();
    gainNode.gain.value = cue.volume;

    if (typeof this._ctx.createStereoPanner === 'function') {
      const panner = this._ctx.createStereoPanner();
      panner.pan.value = Math.max(-1, Math.min(1, cue.pan || 0));
      src.connect(gainNode);
      gainNode.connect(panner);
      panner.connect(this._masterGain);
    } else {
      src.connect(gainNode);
      gainNode.connect(this._masterGain);
    }
    src.start();
  }

  /**
   * Synchronize playback trigger window in browser playback loop.
   */
  sync(t, playing) {
    if (!playing) {
      if (t < this._lastT - 0.01) this._triggered.clear();
      this._lastT = t;
      return;
    }
    if (t < this._lastT - 0.05) {
      this._triggered.clear();
    }
    this._lastT = t;

    for (const cue of this.cues) {
      if (this._triggered.has(cue.id)) continue;
      if (t >= cue.startAt && t <= cue.startAt + 0.06) {
        this._triggered.add(cue.id);
        this._triggerWebAudio(cue);
      }
    }
  }

  getActiveCues(t) {
    return this.cues.filter((cue) => t >= cue.startAt && t <= cue.startAt + cue.meta.dur_s);
  }

  /**
   * Return normalized peak amplitude envelope bins (0..1) for HUD waveform preview.
   */
  getWaveformPreview(name, bins = 48) {
    const cleanName = stripSoundExt(name);
    const { rendered } = this._getRendered(cleanName, { seed: 1 });
    const { left, right } = rendered;
    const out = new Float32Array(bins);
    const n = left.length;
    if (n === 0 || bins <= 0) return out;
    const step = n / bins;
    let peakAll = 1e-6;
    for (let b = 0; b < bins; b++) {
      const s = Math.floor(b * step);
      const e = Math.min(n, Math.max(s + 1, Math.floor((b + 1) * step)));
      let maxBin = 0;
      for (let i = s; i < e; i++) {
        const m = Math.max(Math.abs(left[i]), Math.abs(right[i]));
        if (m > maxBin) maxBin = m;
      }
      out[b] = maxBin;
      if (maxBin > peakAll) peakAll = maxBin;
    }
    for (let b = 0; b < bins; b++) out[b] /= peakAll;
    return out;
  }
}

/**
 * Bind an SFX cue onto a Timeline, AudioLayer, or Player.
 */
export function sfx(target, name, at, opts = {}) {
  const cleanName = stripSoundExt(name);
  if (!target) {
    throw new Error('sfx() requires a Timeline, AudioLayer, or Player target');
  }
  if (typeof target.addCue === 'function') {
    return target.addCue(cleanName, at, opts);
  }
  if (target.audio && typeof target.audio.addCue === 'function') {
    return target.audio.addCue(cleanName, at, opts);
  }
  if (Array.isArray(target._sfxCues)) {
    const cue = {
      at: Number(at) || 0,
      name: cleanName,
      volume: opts.volume ?? 0.75,
      pitch: opts.pitch ?? null,
      note: opts.note ?? null,
      pan: opts.pan ?? 0,
      dur: opts.dur ?? null,
      apex: opts.apex ?? null,
      align: opts.align ?? 'start',
      seed: opts.seed ?? null,
    };
    target._sfxCues.push(cue);
    if (target._audioLayer && typeof target._audioLayer.addCue === 'function') {
      target._audioLayer.addCue(cleanName, (target._t0 || 0) + cue.at, opts);
    }
    return cue;
  }
  throw new Error('sfx() target must be a Timeline, AudioLayer, or Player');
}

/**
 * Bind a browser-safe @clockwork/geo-sound event cue onto a Timeline, AudioLayer, or Player.
 */
export function geoCue(target, eventOrPreset, at = 0, overrides = {}) {
  if (!target) {
    throw new Error('geoCue() requires a Timeline, AudioLayer, or Player target');
  }
  if (typeof target.addGeoCue === 'function') {
    return target.addGeoCue(eventOrPreset, at, overrides);
  }
  if (target.audio && typeof target.audio.addGeoCue === 'function') {
    return target.audio.addGeoCue(eventOrPreset, at, overrides);
  }
  const base = typeof eventOrPreset === 'string' ? { presetName: eventOrPreset } : (eventOrPreset || {});
  const timeAt = Math.max(0, Number(at) || 0);
  const cue = {
    ...base,
    ...overrides,
    time: timeAt,
  };
  if (!Array.isArray(target._geoSfxCues)) {
    target._geoSfxCues = [];
  }
  target._geoSfxCues.push(cue);
  if (target._audioLayer && typeof target._audioLayer.addGeoCue === 'function') {
    target._audioLayer.addGeoCue(cue, (target._t0 || 0) + cue.time);
  }
  return cue;
}

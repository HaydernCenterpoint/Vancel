import { Camera } from './Camera.js';
import { Clock } from './Clock.js';
import { AudioLayer } from './layers/AudioLayer.js';
import { PALETTE } from './palette.js';
import { Emitter } from './utils/events.js';
import { clamp } from './utils/math.js';

export class Player extends Emitter {
  static ASPECTS = {
    '16:9': [1920, 1080],
    '9:16': [1080, 1920],
    '4:3': [1440, 1080],
    '1:1': [1080, 1080],
  };

  constructor({
    canvas = null,
    width,
    height,
    aspect = '16:9',
    fps = 60,
    duration = 10,
    background = PALETTE.bg,
    vignette = true,
    audio = null,
  } = {}) {
    super();
    const [aw, ah] = Player.ASPECTS[aspect] || Player.ASPECTS['16:9'];
    this.width = width ?? aw;
    this.height = height ?? ah;
    this.aspect = aspect;
    this.fps = fps;
    this.duration = duration;
    this.background = background;
    this.vignette = vignette;

    this.canvas = canvas;
    if (canvas) {
      canvas.width = this.width;
      canvas.height = this.height;
      this.ctx = canvas.getContext('2d');
    } else {
      this.ctx = null;
    }

    this.clock = new Clock();
    this.camera = new Camera(this);
    this.audio = audio ?? new AudioLayer(this);
    this.layers = [];
    this._timelines = [];
    this._rafId = null;
    this.playing = false;
  }

  add(layer) {
    this.layers.push(layer);
    this.layers.sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    return layer;
  }

  remove(layer) {
    const idx = this.layers.indexOf(layer);
    if (idx !== -1) this.layers.splice(idx, 1);
    return this;
  }

  bindTimeline(tl, t0 = 0) {
    this._timelines.push({ tl, t0 });
    tl._t0 = t0;
    if (Array.isArray(tl._sfxCues) && !tl._audioLayer) {
      for (const cue of tl._sfxCues) {
        this.audio.addCue(cue.name, t0 + cue.at, cue);
      }
    }
    if (Array.isArray(tl._geoSfxCues) && !tl._audioLayer) {
      for (const cue of tl._geoSfxCues) {
        this.audio.addGeoCue(cue, t0 + (cue.time ?? 0));
      }
    }
    tl._audioLayer = this.audio;
    return tl;
  }

  collectSfxCues() {
    return this.audio.collectCues();
  }

  collectGeoCues() {
    return this.audio.collectGeoCues();
  }

  clear() {
    this.pause();
    this.layers = [];
    this._timelines = [];
    this.audio?.clear?.();
    this.clock.reset();
    this.camera = new Camera(this);
    return this;
  }

  seek(t) {
    const clamped = clamp(t, 0, this.duration);
    this.clock.setTime(clamped);
    this.#step(clamped, 0);
    this.audio?.sync?.(clamped, false);
    this.emit('seek', clamped);
    return this;
  }

  play() {
    if (this.playing) return this;
    if (this.clock.time >= this.duration) this.clock.setTime(0);
    this.playing = true;
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.clock.start(now);
    this.emit('play', this.clock.time);

    if (typeof requestAnimationFrame === 'function') {
      const loop = (frameNow) => {
        if (!this.playing) return;
        const dt = this.clock.tick(frameNow, 0.1);
        if (this.clock.time >= this.duration) {
          this.clock.setTime(this.duration);
          this.#step(this.duration, dt);
          this.audio?.sync?.(this.duration, false);
          this.pause();
          this.emit('ended');
          return;
        }
        this.#step(this.clock.time, dt);
        this.audio?.sync?.(this.clock.time, true);
        this._rafId = requestAnimationFrame(loop);
      };
      this._rafId = requestAnimationFrame(loop);
    }
    return this;
  }

  pause() {
    if (!this.playing) return this;
    this.playing = false;
    this.clock.stop();
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this.audio?.sync?.(this.clock.time, false);
    this.emit('pause', this.clock.time);
    return this;
  }

  toggle() {
    return this.playing ? this.pause() : this.play();
  }

  renderAt(t) {
    const clamped = clamp(t, 0, this.duration);
    this.clock.setTime(clamped);
    this.#step(clamped, 0);
    return this;
  }

  #step(t, dt) {
    for (const { tl, t0 } of this._timelines) {
      tl.seek(t - t0);
    }
    this.camera.update(t, dt);
    for (const layer of this.layers) {
      if (layer.visible !== false) layer.update?.(t, dt);
    }

    const ctx = this.ctx;
    if (ctx) {
      ctx.save();
      ctx.fillStyle = this.background;
      ctx.fillRect(0, 0, this.width, this.height);

      if (this.vignette) {
        const cx = this.width * 0.5;
        const cy = this.height * 0.45;
        const r = Math.max(this.width, this.height) * 0.65;
        const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        grad.addColorStop(0, PALETTE.bgGlow);
        grad.addColorStop(1, this.background);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      this.camera.apply(ctx);
      for (const layer of this.layers) {
        if (layer.visible === false || layer.screenSpace) continue;
        const op = layer.opacity ?? 1;
        if (op <= 0) continue;
        ctx.save();
        if (op < 1) ctx.globalAlpha *= op;
        layer.render?.(ctx, t);
        ctx.restore();
      }
      this.camera.reset(ctx);

      for (const layer of this.layers) {
        if (layer.visible === false || !layer.screenSpace) continue;
        const op = layer.opacity ?? 1;
        if (op <= 0) continue;
        ctx.save();
        if (op < 1) ctx.globalAlpha *= op;
        layer.render?.(ctx, t);
        ctx.restore();
      }
      ctx.restore();
    }

    this.emit('frame', t);
  }
}

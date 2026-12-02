import { clamp, lerp, mulberry32, parseEase, smoothstep } from './utils/math.js';
import { Spring } from './Spring.js';

function resolveCameraEase(ease, explicitDur) {
  if (ease instanceof Spring || (ease && typeof ease === 'object' && typeof ease.clone === 'function' && typeof ease.stretch === 'function')) {
    const sp = ease.clone();
    let dur = explicitDur;
    if (dur === undefined || dur === null) {
      dur = sp.settlingDuration;
    } else if (dur > sp.minSettlingDuration) {
      sp.stretch(dur);
    }
    return { fn: sp.ease, duration: Math.max(0, dur) };
  }
  return { fn: parseEase(ease), duration: Math.max(0, explicitDur ?? 0.5) };
}

export class Camera {
  constructor(player = null) {
    this.player = player;
    const cx = player ? player.width / 2 : 0;
    const cy = player ? player.height / 2 : 0;
    this.position = { x: cx, y: cy };
    this.zoom = 1;
    this.rotation = 0;
    this.shakeOffset = { x: 0, y: 0 };

    this._base = { x: cx, y: cy, zoom: 1, rotation: 0 };
    this._follow = null;
    this._moves = [];
    this._zooms = [];
    this._rotations = [];
    this._shakes = [];
    this._lastT = 0;
  }

  get x() {
    return this.position.x;
  }

  set x(v) {
    this.position.x = v;
  }

  get y() {
    return this.position.y;
  }

  set y(v) {
    this.position.y = v;
  }

  setState({ x, y, zoom, rotation } = {}) {
    if (x !== undefined) {
      this.position.x = x;
      this._base.x = x;
    }
    if (y !== undefined) {
      this.position.y = y;
      this._base.y = y;
    }
    if (zoom !== undefined) {
      this.zoom = zoom;
      this._base.zoom = zoom;
    }
    if (rotation !== undefined) {
      this.rotation = rotation;
      this._base.rotation = rotation;
    }
    return this;
  }

  follow(target, { lerp: factor = 0.1, offset = { x: 0, y: 0 } } = {}) {
    this._follow = target ? { target, lerp: factor, offset } : null;
    return this;
  }

  moveTo(target, { duration, ease = 'power3.out', at = null } = {}) {
    if (this._moves.length === 0) {
      this._base.x = this.position.x;
      this._base.y = this.position.y;
    }
    const isScheduled = at !== null && at !== undefined;
    const start = isScheduled ? at : this._lastT;
    const resolved = resolveCameraEase(ease, duration);
    this._moves.push({
      start,
      duration: resolved.duration,
      fromX: isScheduled ? null : this.position.x,
      fromY: isScheduled ? null : this.position.y,
      toX: target.x ?? this.position.x,
      toY: target.y ?? this.position.y,
      ease: resolved.fn,
      order: this._moves.length,
    });
    this._moves.sort((a, b) => a.start - b.start || a.order - b.order);
    return this;
  }

  zoomTo(zoom, { duration, ease = 'power3.out', at = null } = {}) {
    if (this._zooms.length === 0) {
      this._base.zoom = this.zoom;
    }
    const isScheduled = at !== null && at !== undefined;
    const start = isScheduled ? at : this._lastT;
    const resolved = resolveCameraEase(ease, duration);
    this._zooms.push({
      start,
      duration: resolved.duration,
      fromZoom: isScheduled ? null : this.zoom,
      toZoom: zoom,
      ease: resolved.fn,
      order: this._zooms.length,
    });
    this._zooms.sort((a, b) => a.start - b.start || a.order - b.order);
    return this;
  }

  rotateTo(rotation, { duration, ease = 'power3.out', at = null } = {}) {
    if (this._rotations.length === 0) {
      this._base.rotation = this.rotation;
    }
    const isScheduled = at !== null && at !== undefined;
    const start = isScheduled ? at : this._lastT;
    const resolved = resolveCameraEase(ease, duration);
    this._rotations.push({
      start,
      duration: resolved.duration,
      fromRot: isScheduled ? null : this.rotation,
      toRot: rotation,
      ease: resolved.fn,
      order: this._rotations.length,
    });
    this._rotations.sort((a, b) => a.start - b.start || a.order - b.order);
    return this;
  }

  shake({ intensity = 10, duration = 0.25, freq = 40, at = null, seed = 1337 } = {}) {
    this._shakes.push({
      start: at ?? this._lastT,
      intensity,
      duration: Math.max(0, duration),
      freq,
      seed,
    });
    return this;
  }

  update(t, dt = 0) {
    this._lastT = t;

    let moving = false;
    if (this._moves.length > 0) {
      let cx = this._base.x;
      let cy = this._base.y;
      for (const m of this._moves) {
        if (t < m.start) break;
        const sx = m.fromX ?? cx;
        const sy = m.fromY ?? cy;
        if (m.duration <= 0 || t >= m.start + m.duration) {
          cx = m.toX;
          cy = m.toY;
        } else {
          const p = m.ease(clamp((t - m.start) / m.duration, 0, 1));
          cx = lerp(sx, m.toX, p);
          cy = lerp(sy, m.toY, p);
          moving = true;
        }
      }
      this.position.x = cx;
      this.position.y = cy;
    }

    if (this._zooms.length > 0) {
      let z = this._base.zoom;
      for (const zm of this._zooms) {
        if (t < zm.start) break;
        const sz = zm.fromZoom ?? z;
        if (zm.duration <= 0 || t >= zm.start + zm.duration) {
          z = zm.toZoom;
        } else {
          const p = zm.ease(clamp((t - zm.start) / zm.duration, 0, 1));
          z = lerp(sz, zm.toZoom, p);
        }
      }
      this.zoom = z;
    }

    if (this._rotations.length > 0) {
      let rot = this._base.rotation;
      for (const rt of this._rotations) {
        if (t < rt.start) break;
        const sr = rt.fromRot ?? rot;
        if (rt.duration <= 0 || t >= rt.start + rt.duration) {
          rot = rt.toRot;
        } else {
          const p = rt.ease(clamp((t - rt.start) / rt.duration, 0, 1));
          rot = lerp(sr, rt.toRot, p);
        }
      }
      this.rotation = rot;
    }

    if (this._follow && !moving) {
      const { target, lerp: factor, offset } = this._follow;
      const tx = (target.x ?? 0) + (offset?.x ?? 0);
      const ty = (target.y ?? 0) + (offset?.y ?? 0);
      const alpha = factor >= 1 || dt <= 0
        ? clamp(factor, 0, 1)
        : 1 - Math.pow(1 - clamp(factor, 0, 1), dt * 60);
      this.position.x = lerp(this.position.x, tx, alpha);
      this.position.y = lerp(this.position.y, ty, alpha);
    }

    let sx = 0;
    let sy = 0;
    for (const s of this._shakes) {
      if (t < s.start || t > s.start + s.duration || s.duration <= 0) continue;
      const elapsed = t - s.start;
      const u = clamp(elapsed / s.duration, 0, 1);
      const decay = (1 - u) * (1 - u);
      const phase = elapsed * s.freq;
      const idx = Math.floor(phase);
      const frac = smoothstep(phase - idx);
      const sample = (n, axis) => {
        const r = mulberry32((s.seed + n * 7919 + axis * 104729) >>> 0);
        return r() * 2 - 1;
      };
      sx += lerp(sample(idx, 1), sample(idx + 1, 1), frac) * s.intensity * decay;
      sy += lerp(sample(idx, 2), sample(idx + 1, 2), frac) * s.intensity * decay;
    }
    this.shakeOffset.x = sx;
    this.shakeOffset.y = sy;
    return this;
  }

  apply(ctx) {
    ctx.save();
    const w = this.player ? this.player.width : 0;
    const h = this.player ? this.player.height : 0;
    ctx.translate(w * 0.5 + this.shakeOffset.x, h * 0.5 + this.shakeOffset.y);
    if (this.zoom !== 1) ctx.scale(this.zoom, this.zoom);
    if (this.rotation !== 0) ctx.rotate(this.rotation);
    ctx.translate(-this.position.x, -this.position.y);
  }

  reset(ctx) {
    ctx.restore();
  }
}

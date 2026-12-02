/**
 * Clockwork Spring Physics Solver (Pure ESM, Browser + Node, seconds-based)
 * Derived from Anime.js v5's 3-regime analytical damped harmonic oscillator,
 * WWDC23 perceptual (bounce, duration) parameterization, and iso-damping `.stretch()`.
 */

import { clamp } from './utils/math.js';

const TAU = Math.PI * 2;
const MIN_VAL = 1e-4;
const MAX_PARAM = 1e6;

export class Spring {
  constructor(parameters = {}) {
    const hasPerceptual = parameters.bounce !== undefined || parameters.duration !== undefined;
    this.timeStep = 0.004; // 4 ms step (seconds)
    this.restThreshold = parameters.restThreshold ?? 0.0005;
    this.restDuration = parameters.restDuration ?? 0.2;
    this.maxDuration = parameters.maxDuration ?? 60.0;
    this.maxRestSteps = this.restDuration / this.timeStep;
    this.maxIterations = this.maxDuration / this.timeStep;

    this._bn = clamp(parameters.bounce ?? 0.5, -1, 1);
    this._pd = clamp(parameters.duration ?? 0.628, 0.01, this.maxDuration);
    this._m = clamp(parameters.mass ?? 1, 0.01, MAX_PARAM);
    this._s = clamp(parameters.stiffness ?? 100, MIN_VAL, MAX_PARAM);
    this._d = clamp(parameters.damping ?? 10, MIN_VAL, MAX_PARAM);
    this._v = clamp(parameters.velocity ?? 0, -MAX_PARAM, MAX_PARAM);

    this.w0 = 0;
    this.zeta = 0;
    this.wd = 0;
    this.b = 0;
    this.solverDuration = 0;
    this._settlingDuration = 0;

    if (hasPerceptual) {
      this.calculateSDFromBD();
    } else {
      this.calculateBDFromSD();
    }
    this.compute();

    this.ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : this.solve(t * this.solverDuration));
    this.ease.__spring = this;
  }

  solve(time) {
    const { zeta, w0, wd, b } = this;
    let displacement;
    if (zeta < 1) {
      displacement = Math.exp(-time * zeta * w0) * (Math.cos(wd * time) + b * Math.sin(wd * time));
    } else if (Math.abs(zeta - 1) < 1e-9) {
      displacement = (1 + b * time) * Math.exp(-time * w0);
    } else {
      displacement =
        ((1 + b) * Math.exp((-zeta * w0 + wd) * time) +
          (1 - b) * Math.exp((-zeta * w0 - wd) * time)) *
        0.5;
    }
    return 1 - displacement;
  }

  calculateSDFromBD() {
    const pds = Math.max(0.01, this._pd);
    this._m = 1;
    this._v = 0;
    this._s = clamp(Math.pow(TAU / pds, 2), MIN_VAL, MAX_PARAM);
    if (this._bn >= 0) {
      this._d = clamp(((1 - this._bn) * 2 * TAU) / pds, MIN_VAL, 300);
    } else {
      this._d = clamp((2 * TAU) / (pds * Math.max(0.02, 1 + this._bn)), MIN_VAL, 300);
    }
  }

  calculateBDFromSD() {
    const pds = TAU / Math.sqrt(Math.max(MIN_VAL, this._s));
    this._pd = clamp(pds, 0.01, this.maxDuration);
    const zeta = this._d / (2 * Math.sqrt(Math.max(MIN_VAL, this._s * this._m)));
    if (zeta <= 1) {
      this._bn = clamp(1 - (this._d * pds) / (2 * TAU), -1, 1);
    } else {
      this._bn = clamp((2 * TAU) / (this._d * pds) - 1, -1, 1);
    }
  }

  compute() {
    const { maxRestSteps, maxIterations, restThreshold, timeStep, _m, _d, _s, _v } = this;
    const w0 = (this.w0 = clamp(Math.sqrt(_s / _m), MIN_VAL, 1000));
    const zeta = (this.zeta = _d / (2 * Math.sqrt(_s * _m)));

    if (zeta < 1) {
      this.wd = w0 * Math.sqrt(1 - zeta * zeta);
      this.b = (zeta * w0 - _v) / Math.max(MIN_VAL, this.wd);
    } else if (Math.abs(zeta - 1) < 1e-9) {
      this.wd = 0;
      this.b = -_v + w0;
    } else {
      this.wd = w0 * Math.sqrt(zeta * zeta - 1);
      this.b = (zeta * w0 - _v) / Math.max(MIN_VAL, this.wd);
    }

    let solverTime = 0;
    let restSteps = 0;
    let iterations = 0;
    while (restSteps <= maxRestSteps && iterations <= maxIterations) {
      if (Math.abs(1 - this.solve(solverTime)) < restThreshold) {
        restSteps++;
      } else {
        restSteps = 0;
      }
      this.solverDuration = solverTime;
      solverTime += timeStep;
      iterations++;
    }
    this._settlingDuration = Math.max(0.01, Math.round(this.solverDuration * 1000) / 1000);
  }

  get settlingDuration() {
    return this._settlingDuration;
  }

  get minSettlingDuration() {
    return this.restDuration;
  }

  /**
   * Retunes stiffness, damping, and velocity so settlingDuration matches `targetDuration` (seconds)
   * while preserving the spring's damping ratio zeta and bounce curve shape.
   */
  stretch(targetDuration) {
    const rest = this.restDuration;
    const tolerance = this.timeStep * 2;
    const duration = Number(targetDuration);
    if (!(duration > rest)) return this;

    for (let i = 0; i < 8; i++) {
      const previous = this._settlingDuration;
      if (Math.abs(previous - duration) <= tolerance) break;
      const denom = Math.max(1e-4, previous - rest);
      const lowest = Math.max(
        Math.sqrt(this._s / MAX_PARAM),
        this._d / MAX_PARAM,
        Math.abs(this._v) / MAX_PARAM
      );
      const highest = Math.min(Math.sqrt(this._s / MIN_VAL), this._d / MIN_VAL);
      const factor = clamp((duration - rest) / denom, lowest, highest);
      if (!(factor > 0) || !Number.isFinite(factor) || factor === 1) break;

      this._s = clamp(this._s / (factor * factor), MIN_VAL, MAX_PARAM);
      this._d = clamp(this._d / factor, MIN_VAL, MAX_PARAM);
      this._v = clamp(this._v / factor, -MAX_PARAM, MAX_PARAM);
      this._pd = clamp(this._pd * factor, 0.01, this.maxDuration);
      this.compute();
      if (this._settlingDuration === previous) break;
    }
    return this;
  }

  clone() {
    const copy = new Spring({
      mass: this._m,
      stiffness: this._s,
      damping: this._d,
      velocity: this._v,
      restThreshold: this.restThreshold,
      restDuration: this.restDuration,
      maxDuration: this.maxDuration,
    });
    copy._bn = this._bn;
    copy._pd = this._pd;
    return copy;
  }

  get bounce() {
    return this._bn;
  }
  set bounce(v) {
    this._bn = clamp(v ?? 0.5, -1, 1);
    this.calculateSDFromBD();
    this.compute();
  }

  get duration() {
    return this._pd;
  }
  set duration(v) {
    this._pd = clamp(v ?? 0.628, 0.01, this.maxDuration);
    this.calculateSDFromBD();
    this.compute();
  }

  get stiffness() {
    return this._s;
  }
  set stiffness(v) {
    this._s = clamp(v ?? 100, MIN_VAL, MAX_PARAM);
    this.calculateBDFromSD();
    this.compute();
  }

  get damping() {
    return this._d;
  }
  set damping(v) {
    this._d = clamp(v ?? 10, MIN_VAL, MAX_PARAM);
    this.calculateBDFromSD();
    this.compute();
  }

  get mass() {
    return this._m;
  }
  set mass(v) {
    this._m = clamp(v ?? 1, 0.01, MAX_PARAM);
    this.compute();
  }

  get velocity() {
    return this._v;
  }
  set velocity(v) {
    this._v = clamp(v ?? 0, -MAX_PARAM, MAX_PARAM);
    this.compute();
  }
}

export function createSpring(parameters = {}) {
  return new Spring(parameters);
}

export const SPRING_PRESETS = Object.freeze({
  snappy: () => createSpring({ bounce: 0.25, duration: 0.38 }),
  smooth: () => createSpring({ bounce: 0.0, duration: 0.50 }),
  bouncy: () => createSpring({ bounce: 0.55, duration: 0.55 }),
  heavy: () => createSpring({ mass: 2.2, stiffness: 180, damping: 24 }),
  gentle: () => createSpring({ bounce: 0.12, duration: 0.72 }),
  whip: () => createSpring({ bounce: 0.42, duration: 0.28 }),
});

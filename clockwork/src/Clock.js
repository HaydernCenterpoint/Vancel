export class Clock {
  #last = 0;

  constructor() {
    this.time = 0;
    this.dt = 0;
    this.running = false;
    this.speed = 1;
  }

  start(now = typeof performance !== 'undefined' ? performance.now() : Date.now()) {
    this.running = true;
    this.#last = now;
    return this;
  }

  stop() {
    this.running = false;
    this.dt = 0;
    return this;
  }

  reset() {
    this.time = 0;
    this.dt = 0;
    this.running = false;
    this.#last = 0;
    return this;
  }

  tick(now = typeof performance !== 'undefined' ? performance.now() : Date.now(), maxDt = Infinity) {
    if (!this.running) {
      this.dt = 0;
      return 0;
    }
    const rawDt = Math.max(0, (now - this.#last) / 1000);
    this.#last = now;
    this.dt = Math.min(rawDt, maxDt) * this.speed;
    this.time += this.dt;
    return this.dt;
  }

  setTime(t) {
    this.time = Math.max(0, t);
    this.dt = 0;
    return this;
  }
}

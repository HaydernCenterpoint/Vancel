export class Emitter {
  #listeners = new Map();

  on(event, fn) {
    let set = this.#listeners.get(event);
    if (!set) {
      set = new Set();
      this.#listeners.set(event, set);
    }
    set.add(fn);
    return this;
  }

  off(event, fn) {
    const set = this.#listeners.get(event);
    if (!set) return this;
    for (const entry of set) {
      if (entry === fn || entry._fn === fn) set.delete(entry);
    }
    if (set.size === 0) this.#listeners.delete(event);
    return this;
  }

  once(event, fn) {
    const wrapper = (...args) => {
      this.off(event, wrapper);
      fn(...args);
    };
    wrapper._fn = fn;
    return this.on(event, wrapper);
  }

  emit(event, ...args) {
    const set = this.#listeners.get(event);
    if (!set) return false;
    for (const fn of [...set]) fn(...args);
    return true;
  }
}

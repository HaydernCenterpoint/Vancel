/**
 * Clockwork Extensible Adapter Registry (Pure ESM, Browser + Node)
 * Derived from Anime.js v5 `adapters/registry.js` for non-DOM target & dot-path bindings.
 */

const adapters = [];

class TargetAdapter {
  constructor(detect) {
    this.detect = detect;
    this.props = Object.create(null);
  }

  registerProperty(name, get, set, gate) {
    this.props[name] = { get, set, gate };
    return this;
  }
}

class Adapter {
  constructor(detect = null) {
    this.detect = detect;
    this.targetAdapters = [];
    this.propertyResolvers = [];
  }

  registerTargetAdapter(detect) {
    const ta = new TargetAdapter(detect);
    this.targetAdapters.push(ta);
    return ta;
  }

  registerPropertyResolver(resolver) {
    if (!this.propertyResolvers.includes(resolver)) {
      this.propertyResolvers.push(resolver);
    }
    return this;
  }
}

export function registerAdapter(detect = null) {
  const adapter = new Adapter(detect);
  adapters.push(adapter);
  return adapter;
}

export function resolveAdapterEntry(target, name) {
  if (!target || typeof target !== 'object') return null;
  for (let i = 0; i < adapters.length; i++) {
    const adapter = adapters[i];
    if (adapter.detect && !adapter.detect(target)) continue;
    const tas = adapter.targetAdapters;
    for (let j = 0; j < tas.length; j++) {
      const ta = tas[j];
      if (ta.detect(target)) {
        const entry = ta.props[name];
        if (entry && (!entry.gate || entry.gate(target))) return entry;
        return null;
      }
    }
  }
  for (let i = 0; i < adapters.length; i++) {
    const adapter = adapters[i];
    if (adapter.detect && !adapter.detect(target)) continue;
    const resolvers = adapter.propertyResolvers;
    for (let j = 0; j < resolvers.length; j++) {
      const entry = resolvers[j](target, name);
      if (entry) return entry;
    }
  }
  return null;
}

export function getPropValue(target, name, cacheEntry = null) {
  if (!target) return undefined;
  if (cacheEntry) return cacheEntry.get(target);
  const entry = resolveAdapterEntry(target, name);
  if (entry) return entry.get(target);
  return target[name];
}

export function setPropValue(target, name, value, cacheEntry = null) {
  if (!target) return;
  if (cacheEntry) {
    cacheEntry.set(target, value);
    return;
  }
  const entry = resolveAdapterEntry(target, name);
  if (entry) {
    entry.set(target, value);
    return;
  }
  target[name] = value;
}

// Built-in Clockwork Adapter: Camera, Stickman, and arbitrary nested dot-paths (`position.x`, `color.r`)
export const clockworkAdapter = registerAdapter((t) => Boolean(t && typeof t === 'object'));

// Duck-typed Camera adapter
const camAdapter = clockworkAdapter.registerTargetAdapter(
  (t) => typeof t.moveTo === 'function' && t.position && typeof t.zoom === 'number'
);
camAdapter.registerProperty('x', (c) => c.position.x, (c, v) => { c.position.x = v; });
camAdapter.registerProperty('y', (c) => c.position.y, (c, v) => { c.position.y = v; });
camAdapter.registerProperty('zoom', (c) => c.zoom, (c, v) => { c.zoom = v; });
camAdapter.registerProperty('rotation', (c) => c.rotation, (c, v) => { c.rotation = v; });

// Duck-typed Stickman adapter
const stickAdapter = clockworkAdapter.registerTargetAdapter(
  (t) => typeof t.walk === 'function' && t.dims && 'opacity' in t
);
for (const prop of ['x', 'y', 'scale', 'opacity', 'facing']) {
  stickAdapter.registerProperty(prop, (s) => s[prop], (s, v) => { s[prop] = v; });
}

// Nested dot-path resolver fallback (`position.x`, `anchor.y`, etc.)
clockworkAdapter.registerPropertyResolver((target, name) => {
  if (typeof name !== 'string' || !name.includes('.')) return null;
  const parts = name.split('.').filter(Boolean);
  if (parts.length < 2) return null;
  return {
    get(t) {
      let cur = t;
      for (let i = 0; i < parts.length; i++) {
        if (cur == null) return undefined;
        cur = cur[parts[i]];
      }
      return cur;
    },
    set(t, v) {
      let cur = t;
      for (let i = 0; i < parts.length - 1; i++) {
        if (cur == null) return;
        cur = cur[parts[i]];
      }
      if (cur != null) cur[parts[parts.length - 1]] = v;
    },
  };
});

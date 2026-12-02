export function clamp(x, min, max) {
  return Math.min(max, Math.max(min, x));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = edge1 === undefined
    ? clamp(edge0, 0, 1)
    : clamp((x - edge0) / (edge1 - edge0 || 1), 0, 1);
  return t * t * (3 - 2 * t);
}

export function mapRange(v, inMin, inMax, outMin, outMax, clampOut = false) {
  const t = inMax === inMin ? 0 : (v - inMin) / (inMax - inMin);
  const r = outMin + (outMax - outMin) * t;
  return clampOut ? clamp(r, Math.min(outMin, outMax), Math.max(outMin, outMax)) : r;
}

export function mulberry32(seed = 1) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
  const sampleY = (u) => ((ay * u + by) * u + cy) * u;
  const slopeX = (u) => (3 * ax * u + 2 * bx) * u + cx;

  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let u = x;
    for (let i = 0; i < 8; i++) {
      const err = sampleX(u) - x;
      if (Math.abs(err) < 1e-6) return sampleY(u);
      const d = slopeX(u);
      if (Math.abs(d) < 1e-6) break;
      u -= err / d;
    }
    let lo = 0;
    let hi = 1;
    u = clamp(u, 0, 1);
    for (let i = 0; i < 14; i++) {
      const val = sampleX(u);
      if (Math.abs(val - x) < 1e-6) break;
      if (x > val) lo = u;
      else hi = u;
      u = (lo + hi) * 0.5;
    }
    return sampleY(u);
  };
}

const bounceOut = (t) => {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) return n1 * (t -= 1.5 / d1) * t + 0.75;
  if (t < 2.5 / d1) return n1 * (t -= 2.25 / d1) * t + 0.9375;
  return n1 * (t -= 2.625 / d1) * t + 0.984375;
};

const makePower = (p, dir) => {
  if (dir === 'in') return (t) => Math.pow(t, p);
  if (dir === 'inOut') {
    return (t) => (t < 0.5 ? Math.pow(2 * t, p) / 2 : 1 - Math.pow(2 * (1 - t), p) / 2);
  }
  if (dir === 'outIn') {
    return (t) => (t < 0.5 ? (1 - Math.pow(1 - 2 * t, p)) / 2 : (Math.pow(2 * t - 1, p) + 1) / 2);
  }
  return (t) => 1 - Math.pow(1 - t, p);
};

function wrapDir(inFn, dir) {
  if (dir === 'in') return inFn;
  if (dir === 'inOut') {
    return (t) => (t < 0.5 ? inFn(t * 2) / 2 : 1 - inFn(2 - t * 2) / 2);
  }
  if (dir === 'outIn') {
    return (t) => (t < 0.5 ? (1 - inFn(1 - t * 2)) / 2 : (inFn(t * 2 - 1) + 1) / 2);
  }
  return (t) => 1 - inFn(1 - t);
}

/**
 * Stepped easing (matching CSS `steps(count)` / Anime.js v5 `steps`).
 */
export function steps(count = 10, fromStart = false) {
  const n = Math.max(1, Math.floor(count));
  return (t) => {
    const x = clamp(t, 0, 1);
    if (fromStart) {
      return clamp(Math.ceil(x * n) / n, 0, 1);
    }
    if (x >= 1) return 1;
    return clamp(Math.floor(x * n) / n, 0, 1);
  };
}

/**
 * Piecewise linear easing (matching CSS `linear(...)` / Anime.js v5 `linear(...)`).
 */
export function linearEase(...points) {
  if (!points.length) return (t) => t;
  if (points.length === 1) return () => parseFloat(points[0]) || 0;
  const total = points.length - 1;
  const xs = [0];
  const ys = [parseFloat(points[0]) || 0];
  for (let i = 1; i < total; i++) {
    const raw = points[i];
    const parts = typeof raw === 'string' ? raw.trim().split(/\s+/) : [raw];
    const val = parseFloat(parts[0]) || 0;
    const pct = parts[1] !== undefined ? parseFloat(parts[1]) / 100 : i / total;
    xs.push(clamp(pct, 0, 1));
    ys.push(val);
  }
  xs.push(1);
  ys.push(parseFloat(points[total]) || 0);
  return (t) => {
    const x = clamp(t, 0, 1);
    for (let i = 1; i < xs.length; i++) {
      if (x <= xs[i]) {
        const span = xs[i] - xs[i - 1] || 1;
        return ys[i - 1] + (ys[i] - ys[i - 1]) * ((x - xs[i - 1]) / span);
      }
    }
    return ys[ys.length - 1];
  };
}

/**
 * Deterministic irregular / organic stepped easing (matching Anime.js v5 `irregular(length, randomness, seed)`).
 */
export function createIrregularEase(length = 10, randomness = 1, seed = 1337) {
  const total = Math.max(1, Math.floor(length) - 1);
  const rng = mulberry32(seed);
  const vals = [0];
  for (let i = 0; i < total; i++) {
    vals.push(vals[i] + Math.pow(rng(), randomness));
  }
  const sum = vals[total] || 1;
  return linearEase(...vals.map((v) => v / sum));
}

export function parseEase(ease) {
  if (typeof ease === 'function') return ease;
  if (ease && typeof ease === 'object' && typeof ease.ease === 'function') return ease.ease;
  if (!ease || ease === 'none' || ease === 'linear') return (t) => t;

  const s = String(ease).trim();
  const cbMatch = /^cubic-bezier\(([^)]+)\)$/i.exec(s);
  if (cbMatch) {
    const nums = cbMatch[1].split(',').map((v) => parseFloat(v.trim()));
    if (nums.length === 4 && nums.every(Number.isFinite)) {
      return cubicBezier(nums[0], nums[1], nums[2], nums[3]);
    }
  }

  const linMatch = /^linear\(([^)]+)\)$/i.exec(s);
  if (linMatch) {
    const pts = linMatch[1].split(',').map((v) => v.trim()).filter(Boolean);
    return linearEase(...pts);
  }

  let name = '';
  let dir = 'out';
  let argsStr = '';

  const camelMatch = /^(inOut|outIn|in|out)([A-Z][a-z]+)(?:\(([^)]*)\))?$/.exec(s);
  if (camelMatch) {
    dir = camelMatch[1];
    name = camelMatch[2].toLowerCase();
    argsStr = camelMatch[3] || '';
  } else {
    const fnMatch = /^([a-z0-9]+)(?:\.(inOut|outIn|in|out))?(?:\(([^)]*)\))?$/i.exec(s);
    if (!fnMatch) return (t) => t;
    name = fnMatch[1].toLowerCase();
    dir = fnMatch[2] || 'out';
    argsStr = fnMatch[3] || '';
  }

  const args = argsStr
    ? argsStr.split(',').map((v) => {
        const t = v.trim();
        if (t === 'true') return true;
        if (t === 'false') return false;
        return parseFloat(t);
      }).filter((v) => typeof v === 'boolean' || Number.isFinite(v))
    : [];

  if (name === 'steps') return steps(args[0] ?? 10, Boolean(args[1]));
  if (name === 'irregular') return createIrregularEase(args[0] ?? 10, args[1] ?? 1, typeof args[2] === 'number' ? args[2] : 1337);

  if (name === 'power1') return makePower(1, dir);
  if (name === 'power2' || name === 'quad') return makePower(2, dir);
  if (name === 'power3' || name === 'cubic') return makePower(3, dir);
  if (name === 'power4' || name === 'quart') return makePower(4, dir);
  if (name === 'power5' || name === 'quint') return makePower(5, dir);

  if (name === 'sine') return wrapDir((t) => 1 - Math.cos((t * Math.PI) / 2), dir);
  if (name === 'circ') return wrapDir((t) => 1 - Math.sqrt(Math.max(0, 1 - t * t)), dir);
  if (name === 'expo') return wrapDir((t) => (t <= 0 ? 0 : (Math.pow(2, 10 * t) - 1) / 1023), dir);

  if (name === 'back') {
    const k = typeof args[0] === 'number' ? args[0] : 1.70158;
    return wrapDir((t) => (k + 1) * t * t * t - k * t * t, dir);
  }

  if (name === 'elastic') {
    let a = typeof args[0] === 'number' ? Math.max(1, args[0]) : 1;
    const p = typeof args[1] === 'number' ? clamp(args[1], 1e-4, 2) : 0.3;
    const offset = (p / (2 * Math.PI)) * Math.asin(1 / a);
    return wrapDir((t) => (t <= 0 || t >= 1 ? t : -a * Math.pow(2, 10 * t - 10) * Math.sin(((t - 1 - offset) * 2 * Math.PI) / p)), dir);
  }

  if (name === 'bounce') {
    if (dir === 'in') return (t) => 1 - bounceOut(1 - t);
    if (dir === 'inOut') return (t) => (t < 0.5 ? (1 - bounceOut(1 - 2 * t)) / 2 : (1 + bounceOut(2 * t - 1)) / 2);
    if (dir === 'outIn') return (t) => (t < 0.5 ? bounceOut(2 * t) / 2 : 1 - bounceOut(2 - 2 * t) / 2);
    return bounceOut;
  }

  return (t) => t;
}

const NOTE_SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

export function noteToHz(note) {
  if (typeof note === 'number') return note;
  const m = /^([A-Ga-g])([#b]?)(-?\d+)$/.exec(String(note).trim());
  if (!m) throw new Error(`Invalid note: ${note}`);
  let semitone = NOTE_SEMITONES[m[1].toUpperCase()];
  if (m[2] === '#') semitone += 1;
  else if (m[2] === 'b') semitone -= 1;
  const octave = parseInt(m[3], 10);
  const midi = (octave + 1) * 12 + semitone;
  return 440 * Math.pow(2, (midi - 69) / 12);
}

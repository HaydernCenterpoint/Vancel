/**
 * Clockwork Spatial Stagger Engine (Pure ESM, Browser + Node)
 * Derived from Anime.js v5's 2D/3D grid & auto-coordinate stagger with
 * 100% deterministic seeded randomization and progressive jitter.
 */

import { mulberry32, parseEase } from './utils/math.js';

function resolveEaseFn(ease) {
  if (!ease) return null;
  if (typeof ease === 'function') return ease;
  if (typeof ease === 'object' && typeof ease.ease === 'function') return ease.ease;
  return parseEase(ease);
}

function shuffleWithRng(arr, rng) {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = out[i];
    out[i] = out[j];
    out[j] = tmp;
  }
  return out;
}

/**
 * Create a deterministic stagger evaluator `(target, index, targets) => number`.
 * Supports scalar or `[from, to]` ranges, 2D/3D `grid`, `grid: true` auto `{x, y, z}` lookup,
 * `from: 'first' | 'center' | 'last' | 'random' | index | [nx, ny, nz]`,
 * `axis: 'x' | 'y' | 'z'`, `ease`, `reversed`, `jitter: n | [s, e]`, and `seed`.
 */
export function stagger(val, params = {}) {
  const from = params.from;
  const reversed = Boolean(params.reversed);
  const staggerEase = resolveEaseFn(params.ease);
  const grid = params.grid ?? null;
  const autoGrid = grid === true;
  const axis = params.axis ?? null;
  const customTotal = params.total;
  const useProp = params.use ?? null;

  const isRange = Array.isArray(val);
  const val1 = isRange ? Number(val[0]) : Number(val);
  const val2 = isRange ? Number(val[1]) : 0;
  const start = Number(params.start ?? 0);

  const seedNum = typeof params.seed === 'number' ? params.seed : params.seed === true ? 0 : 1337;
  const rng = mulberry32(seedNum);

  const hasJitter = params.jitter !== undefined && params.jitter !== null;
  const jitterArr = Array.isArray(params.jitter);
  const jitterStart = jitterArr ? Number(params.jitter[0]) || 0 : Number(params.jitter) || 0;
  const jitterEnd = jitterArr ? Number(params.jitter[1]) || 0 : Number(params.jitter) || 0;

  const fromFirst = from === undefined || from === null || from === 0 || from === 'first';
  const fromCenter = from === 'center';
  const fromLast = from === 'last';
  const fromRandom = from === 'random';
  const fromArr = Array.isArray(from);

  let cachedTotal = -1;
  let values = [];
  let maxValue = 0;
  let jitterSamples = null;

  const fn = (target, i = 0, targets = []) => {
    const list = Array.isArray(targets) ? targets : [target];
    const total = Math.max(1, customTotal ?? list.length);

    let staggerIndex = i;
    if (useProp) {
      const idxVal = typeof useProp === 'function' ? useProp(target, i, total) : target?.[useProp];
      if (typeof idxVal === 'number' && idxVal >= 0 && idxVal < total) staggerIndex = idxVal;
    }

    if (values.length !== total || cachedTotal !== total) {
      cachedTotal = total;
      values = [];
      let fromIndex = fromFirst ? 0 : typeof from === 'number' ? from : 0;
      if (fromCenter) fromIndex = (total - 1) / 2;
      if (fromLast) fromIndex = total - 1;

      if (autoGrid) {
        let hasPositions = true;
        let has3D = false;
        let minX = Infinity, minY = Infinity, minZ = Infinity;
        let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
        const px = [], py = [], pz = [];

        for (let k = 0; k < total; k++) {
          const el = list[k];
          const ex = el?.position?.x ?? el?.x;
          const ey = el?.position?.y ?? el?.y;
          const ez = el?.position?.z ?? el?.z;
          if (typeof ex !== 'number' || typeof ey !== 'number') {
            hasPositions = false;
            break;
          }
          const zVal = typeof ez === 'number' ? (has3D = true, ez) : 0;
          px.push(ex);
          py.push(ey);
          pz.push(zVal);
          if (ex < minX) minX = ex;
          if (ey < minY) minY = ey;
          if (zVal < minZ) minZ = zVal;
          if (ex > maxX) maxX = ex;
          if (ey > maxY) maxY = ey;
          if (zVal > maxZ) maxZ = zVal;
        }

        if (hasPositions) {
          let fx = px[0], fy = py[0], fz = pz[0];
          if (fromArr) {
            fx = minX + (from[0] ?? 0) * (maxX - minX);
            fy = minY + (from[1] ?? 0) * (maxY - minY);
            fz = has3D ? minZ + (from[2] ?? 0.5) * (maxZ - minZ) : 0;
          } else if (fromCenter) {
            fx = (minX + maxX) * 0.5;
            fy = (minY + maxY) * 0.5;
            fz = (minZ + maxZ) * 0.5;
          } else if (fromLast) {
            fx = px[total - 1];
            fy = py[total - 1];
            fz = pz[total - 1];
          } else if (typeof from === 'number') {
            const idx = Math.max(0, Math.min(total - 1, Math.round(from)));
            fx = px[idx];
            fy = py[idx];
            fz = pz[idx];
          }

          for (let k = 0; k < total; k++) {
            const dx = fx - px[k];
            const dy = fy - py[k];
            const dz = fz - pz[k];
            let v = Math.hypot(dx, dy, has3D ? dz : 0);
            if (axis === 'x') v = -dx;
            else if (axis === 'y') v = -dy;
            else if (axis === 'z') v = -dz;
            values.push(v);
          }

          let minDist = Infinity;
          for (let k = 0; k < total; k++) {
            const av = Math.abs(values[k]);
            if (av > 0 && av < minDist) minDist = av;
          }
          if (minDist > 0 && minDist < Infinity) {
            for (let k = 0; k < total; k++) values[k] /= minDist;
          }
        } else {
          for (let k = 0; k < total; k++) values.push(Math.abs(fromIndex - k));
        }
      } else if (Array.isArray(grid) && grid.length >= 2) {
        const cols = Math.max(1, grid[0]);
        const rows = Math.max(1, grid[1]);
        const is3D = grid.length >= 3;
        const depth = is3D ? Math.max(1, grid[2]) : 1;
        const layerSize = cols * rows;

        let fx, fy, fz;
        if (fromArr) {
          fx = (from[0] ?? 0) * Math.max(0, cols - 1);
          fy = (from[1] ?? 0) * Math.max(0, rows - 1);
          fz = is3D ? (from[2] ?? 0.5) * Math.max(0, depth - 1) : 0;
        } else if (fromCenter) {
          fx = (cols - 1) / 2;
          fy = (rows - 1) / 2;
          fz = is3D ? (depth - 1) / 2 : 0;
        } else {
          fx = fromIndex % cols;
          fy = Math.floor(fromIndex / cols) % rows;
          fz = is3D ? Math.floor(fromIndex / layerSize) : 0;
        }

        for (let k = 0; k < total; k++) {
          const tx = k % cols;
          const ty = Math.floor(k / cols) % rows;
          const tz = is3D ? Math.floor(k / layerSize) : 0;
          const dx = fx - tx;
          const dy = fy - ty;
          const dz = fz - tz;
          let v = Math.hypot(dx, dy, is3D ? dz : 0);
          if (axis === 'x') v = -dx;
          else if (axis === 'y') v = -dy;
          else if (axis === 'z') v = -dz;
          values.push(v);
        }
      } else {
        for (let k = 0; k < total; k++) {
          values.push(Math.abs(fromIndex - k));
        }
      }

      maxValue = values.reduce((m, v) => (v > m ? v : m), values[0] ?? 0);
      if (staggerEase || reversed) {
        for (let k = 0; k < total; k++) {
          let v = values[k];
          if (staggerEase && maxValue > 0) v = staggerEase(v / maxValue) * maxValue;
          if (reversed) v = axis ? -v : Math.abs(maxValue - v);
          values[k] = v;
        }
      }
      if (hasJitter) {
        const jRng = mulberry32(seedNum + 7919);
        jitterSamples = Array.from({ length: total }, () => jRng() * 2 - 1);
      }
      if (fromRandom) {
        values = shuffleWithRng(values, rng);
      }
    }

    const baseDist = values[staggerIndex] ?? 0;
    const spacing = isRange ? (maxValue > 0 ? (val2 - val1) / maxValue : 0) : val1;
    let output = start + (isRange ? val1 : 0) + (spacing * (Math.round(baseDist * 1000) / 1000) || 0);

    if (hasJitter && jitterSamples) {
      const progress = maxValue ? baseDist / maxValue : 0;
      const mag = jitterStart + (jitterEnd - jitterStart) * progress;
      output += jitterSamples[staggerIndex] * mag;
    }

    output = Math.round(output * 1e7) / 1e7;
    if (typeof params.modifier === 'function') output = params.modifier(output);
    return output;
  };

  fn.__isStagger = true;
  return fn;
}

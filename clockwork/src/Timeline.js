import { clamp, lerp, parseEase } from './utils/math.js';
import { Spring } from './Spring.js';
import { isColorString, lerpColor } from './Color.js';
import { getPropValue, resolveAdapterEntry, setPropValue } from './Adapter.js';

const RESERVED = new Set([
  'duration',
  'ease',
  'delay',
  'onStart',
  'onUpdate',
  'onComplete',
  'composition',
  'loop',
  'repeat',
  'alternate',
  'yoyo',
  'loopDelay',
  'modifier',
  'colorSpace',
]);

function resolveActionEase(rawEase, explicitDur) {
  let springObj = null;
  if (rawEase instanceof Spring || (rawEase && typeof rawEase === 'object' && typeof rawEase.clone === 'function' && typeof rawEase.stretch === 'function')) {
    springObj = rawEase.clone();
  } else if (typeof rawEase === 'string' && /^spring\s*\(/i.test(rawEase.trim())) {
    const m = /^spring\s*\(([^)]*)\)$/i.exec(rawEase.trim());
    const args = m && m[1]
      ? m[1].split(',').map((s) => parseFloat(s.trim())).filter(Number.isFinite)
      : [];
    springObj = new Spring({
      bounce: args[0] ?? 0.5,
      duration: args[1] ?? 0.628,
    });
  }

  if (springObj) {
    let dur = explicitDur;
    if (dur === undefined || dur === null) {
      dur = springObj.settlingDuration;
    } else if (dur > springObj.minSettlingDuration) {
      springObj.stretch(dur);
    }
    return { fn: springObj.ease, duration: Math.max(0, dur) };
  }

  return { fn: parseEase(rawEase), duration: explicitDur };
}

function isKeyframeObject(v) {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v) && ('to' in v || 'value' in v));
}

function compilePropSpec(k, rawFrom, rawTo, actionEaseFn, actionDur, colorSpace) {
  if (Array.isArray(rawTo) && rawTo.length > 0) {
    const hasKfObjects = rawTo.some(isKeyframeObject);
    if (hasKfObjects) {
      const rawSegs = rawTo.map((item) => {
        if (isKeyframeObject(item)) {
          const toVal = 'to' in item ? item.to : item.value;
          return {
            hasFrom: 'from' in item,
            from: item.from,
            to: toVal,
            dur: item.duration ?? null,
            ease: item.ease ? resolveActionEase(item.ease, item.duration ?? null).fn : null,
            isColor: isColorString(toVal),
            colorSpace: item.colorSpace ?? colorSpace,
          };
        }
        return {
          hasFrom: false,
          from: undefined,
          to: item,
          dur: null,
          ease: null,
          isColor: isColorString(item),
          colorSpace,
        };
      });
      const totalCustom = rawSegs.reduce((s, g) => s + (g.dur ?? 0), 0);
      const unspecified = rawSegs.filter((g) => g.dur === null).length;
      const baseTotal = actionDur ?? (totalCustom > 0 ? totalCustom + unspecified * 0.25 : 0.5);
      const remDur = Math.max(0.01, baseTotal - totalCustom);
      const eachAuto = unspecified > 0 ? remDur / unspecified : 0;
      const denom = Math.max(1e-6, rawSegs.reduce((s, g) => s + (g.dur ?? eachAuto), 0));

      let cursor = 0;
      const segments = rawSegs.map((g, idx) => {
        const d = g.dur ?? eachAuto;
        const startFrac = cursor;
        const endFrac = idx === rawSegs.length - 1 ? 1 : cursor + d / denom;
        cursor = endFrac;
        return {
          hasFrom: g.hasFrom || (idx === 0 && rawFrom !== undefined),
          from: g.hasFrom ? g.from : idx === 0 ? rawFrom : undefined,
          to: g.to,
          startFrac,
          endFrac,
          easeFn: g.ease || actionEaseFn,
          isColor: g.isColor,
          colorSpace: g.colorSpace,
        };
      });
      return { kind: 'keyframes', segments, suggestedDuration: actionDur ?? denom };
    }

    // Simple shorthand array e.g. [100, 0] or ['#6b8cae', '#d4b46a']
    const len = rawTo.length;
    const segments = rawTo.map((val, idx) => ({
      hasFrom: idx === 0 && rawFrom !== undefined,
      from: idx === 0 ? rawFrom : undefined,
      to: val,
      startFrac: idx / len,
      endFrac: (idx + 1) / len,
      easeFn: actionEaseFn,
      isColor: isColorString(val),
      colorSpace,
    }));
    return { kind: 'keyframes', segments, suggestedDuration: actionDur };
  }

  return {
    kind: 'single',
    hasFrom: rawFrom !== undefined,
    from: rawFrom,
    to: rawTo,
    easeFn: actionEaseFn,
    isColor: isColorString(rawTo),
    colorSpace,
  };
}

function evalSpec(spec, curVal, linearU, actionEasedP) {
  if (spec.kind === 'single') {
    const p = actionEasedP;
    const endVal = spec.to;
    if (spec.isColor || typeof endVal === 'string') {
      const startVal = spec.hasFrom ? spec.from : curVal;
      if (isColorString(endVal) && isColorString(startVal)) {
        return linearU >= 1 ? endVal : lerpColor(startVal, endVal, p, { space: spec.colorSpace });
      }
      return linearU >= 1 ? endVal : startVal;
    }
    if (typeof endVal === 'number') {
      const startVal = spec.hasFrom && typeof spec.from === 'number'
        ? spec.from
        : typeof curVal === 'number'
          ? curVal
          : 0;
      return linearU >= 1 ? endVal : lerp(startVal, endVal, p);
    }
    return linearU >= 1 ? endVal : curVal;
  }

  // Multi-segment keyframes
  const segs = spec.segments;
  let runningFrom = curVal;
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const startFrom = seg.hasFrom ? seg.from : runningFrom;
    if (linearU <= seg.endFrac || i === segs.length - 1) {
      const span = Math.max(1e-7, seg.endFrac - seg.startFrac);
      const localU = clamp((linearU - seg.startFrac) / span, 0, 1);
      const localP = localU >= 1 ? 1 : seg.easeFn(localU);
      if (seg.isColor && isColorString(startFrom)) {
        return localU >= 1 ? seg.to : lerpColor(startFrom, seg.to, localP, { space: seg.colorSpace });
      }
      if (typeof seg.to === 'number') {
        const sNum = typeof startFrom === 'number' ? startFrom : 0;
        return localU >= 1 ? seg.to : lerp(sNum, seg.to, localP);
      }
      return localU >= 1 ? seg.to : startFrom;
    }
    runningFrom = seg.to;
  }
  return segs[segs.length - 1].to;
}

function evalIterationU(act, evalT) {
  if (act.iterDuration <= 0) return 1;
  const elapsedRaw = evalT - act.start;
  if (elapsedRaw <= 0) return 0;

  if (Number.isFinite(act.totalDuration) && elapsedRaw >= act.totalDuration) {
    const lastIdx = act.iterCount - 1;
    return act.alternate && lastIdx % 2 === 1 ? 0 : 1;
  }

  const period = act.iterDuration + act.loopDelay;
  const iter = act.iterCount === Infinity
    ? Math.floor((elapsedRaw + 1e-12) / period)
    : Math.min(Math.floor((elapsedRaw + 1e-12) / period), act.iterCount - 1);
  const inPeriod = elapsedRaw - iter * period;
  const rawU = clamp(inPeriod / act.iterDuration, 0, 1);
  return act.alternate && iter % 2 === 1 ? 1 - rawU : rawU;
}

export class Timeline {
  constructor({ paused = true, t0 = 0 } = {}) {
    this.paused = paused;
    this._t0 = t0;
    this._sfxCues = [];
    this._geoSfxCues = [];
    this._audioLayer = null;
    this._actions = [];
    this._labels = new Map();
    this._snapshots = new Map();
    this._endTime = 0;
    this._lastStart = 0;
    this._lastEnd = 0;
    this._time = -1;
    this._order = 0;
    this._chainsDirty = false;
  }

  #capture(target, keys) {
    let snap = this._snapshots.get(target);
    if (!snap) {
      snap = new Map();
      this._snapshots.set(target, snap);
    }
    for (const k of keys) {
      if (!snap.has(k)) {
        const entry = resolveAdapterEntry(target, k);
        snap.set(k, { value: getPropValue(target, k, entry), entry });
      }
    }
  }

  #resolvePos(pos) {
    if (pos === undefined || pos === null) return this._endTime;
    if (typeof pos === 'number') return pos;
    const s = String(pos).trim();
    if (s.startsWith('+=')) return this._endTime + (parseFloat(s.slice(2)) || 0);
    if (s.startsWith('-=')) return this._endTime - (parseFloat(s.slice(2)) || 0);
    if (s.startsWith('<')) return this._lastStart + (parseFloat(s.slice(1)) || 0);
    if (s.startsWith('>')) return this._lastEnd + (parseFloat(s.slice(1)) || 0);

    const lblMatch = /^([^+-]+)([+-]=?)([\d.]+)?$/.exec(s);
    if (lblMatch && this._labels.has(lblMatch[1].trim())) {
      const base = this._labels.get(lblMatch[1].trim());
      const op = lblMatch[2][0];
      const delta = parseFloat(lblMatch[3] || '0') || 0;
      return op === '+' ? base + delta : base - delta;
    }
    if (this._labels.has(s)) return this._labels.get(s);
    const num = parseFloat(s);
    return Number.isFinite(num) ? num : this._endTime;
  }

  #addAction(action) {
    this._actions.push(action);
    this._chainsDirty = true;
    return this;
  }

  #rebuildChains() {
    this._actions.sort((a, b) => a.start - b.start || a.order - b.order);
    const lastByTargetKey = new Map();

    for (const act of this._actions) {
      if (act.cutBy) {
        for (const k of Object.keys(act.cutBy)) delete act.cutBy[k];
      }
      if (act.kind === 'call' || act.composition === 'blend') continue;

      let keyMap = lastByTargetKey.get(act.target);
      if (!keyMap) {
        keyMap = new Map();
        lastByTargetKey.set(act.target, keyMap);
      }

      for (const k of act.keys) {
        const prevAct = keyMap.get(k);
        if (prevAct) {
          if (!prevAct.cutBy) prevAct.cutBy = Object.create(null);
          prevAct.cutBy[k] = act.start;
        }
        keyMap.set(k, act);
      }
    }
    this._chainsDirty = false;
  }

  #scheduleTween(kind, target, fromVars, toVars, position) {
    const targets = Array.isArray(target) ? target : [target];
    if (targets.length === 0) return this;

    const basePos = this.#resolvePos(position);
    const vars = toVars || {};
    const keys = Object.keys(vars).filter((k) => !RESERVED.has(k));
    const composition = vars.composition === 'blend' ? 'blend' : 'replace';
    const colorSpace = vars.colorSpace ?? 'linear';
    const modifier = typeof vars.modifier === 'function' ? vars.modifier : null;

    const loopVal = vars.loop ?? vars.repeat;
    const iterCount =
      loopVal === true || loopVal === Infinity
        ? Infinity
        : typeof loopVal === 'number' && loopVal > 0
          ? 1 + Math.floor(loopVal)
          : 1;
    const alternate = Boolean(vars.alternate ?? vars.yoyo);
    const loopDelay = Math.max(0, Number(vars.loopDelay ?? 0));

    let groupFirstStart = Infinity;
    let groupLastEnd = -Infinity;

    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      if (!tgt || typeof tgt !== 'object') continue;

      this.#capture(tgt, keys);

      const rawDelay = typeof vars.delay === 'function'
        ? vars.delay(tgt, i, targets)
        : (vars.delay ?? fromVars?.delay ?? 0);
      const start = basePos + (Number(rawDelay) || 0);

      const rawDur = typeof vars.duration === 'function'
        ? vars.duration(tgt, i, targets)
        : (vars.duration ?? fromVars?.duration);
      const resolvedEase = resolveActionEase(vars.ease ?? fromVars?.ease, rawDur);

      const specs = Object.create(null);
      const adapterCache = Object.create(null);
      let suggestedDur = resolvedEase.duration;

      for (const k of keys) {
        adapterCache[k] = resolveAdapterEntry(tgt, k);
        const endRaw = typeof vars[k] === 'function' ? vars[k](tgt, i, targets) : vars[k];
        const fromRaw = kind === 'fromTo' && fromVars && k in fromVars
          ? (typeof fromVars[k] === 'function' ? fromVars[k](tgt, i, targets) : fromVars[k])
          : undefined;
        const spec = compilePropSpec(k, fromRaw, endRaw, resolvedEase.fn, resolvedEase.duration, colorSpace);
        specs[k] = spec;
        if (suggestedDur === undefined && spec.suggestedDuration !== undefined) {
          suggestedDur = spec.suggestedDuration;
        }
      }

      const iterDuration = Math.max(0, suggestedDur ?? 0.5);
      const totalDuration =
        iterCount === Infinity
          ? Infinity
          : iterDuration <= 0
            ? 0
            : iterCount * iterDuration + (iterCount - 1) * loopDelay;
      const spanEnd = Number.isFinite(totalDuration) ? start + totalDuration : start + iterDuration;

      if (start < groupFirstStart) groupFirstStart = start;
      if (spanEnd > groupLastEnd) groupLastEnd = spanEnd;
      if (spanEnd > this._endTime) this._endTime = spanEnd;

      this.#addAction({
        kind,
        target: tgt,
        keys,
        specs,
        adapterCache,
        composition,
        modifier,
        ease: resolvedEase.fn,
        start,
        end: spanEnd,
        duration: iterDuration,
        iterDuration,
        iterCount,
        alternate,
        loopDelay,
        totalDuration,
        onStart: i === 0 ? vars.onStart : undefined,
        onUpdate: i === 0 ? vars.onUpdate : undefined,
        onComplete: i === 0 ? vars.onComplete : undefined,
        order: this._order++,
      });
    }

    if (groupFirstStart < Infinity) this._lastStart = groupFirstStart;
    if (groupLastEnd > -Infinity) this._lastEnd = groupLastEnd;
    return this;
  }

  to(target, vars = {}, position) {
    return this.#scheduleTween('to', target, null, vars, position);
  }

  add(target, vars = {}, position) {
    return this.#scheduleTween('to', target, null, vars, position);
  }

  staggerTo(targets, vars = {}, position) {
    return this.#scheduleTween('to', targets, null, vars, position);
  }

  fromTo(target, fromVars = {}, toVars = {}, position) {
    return this.#scheduleTween('fromTo', target, fromVars, toVars, position);
  }

  set(target, vars = {}, position) {
    const targets = Array.isArray(target) ? target : [target];
    const basePos = this.#resolvePos(position);
    const keys = Object.keys(vars || {}).filter((k) => !RESERVED.has(k));

    let groupFirstStart = Infinity;
    for (let i = 0; i < targets.length; i++) {
      const tgt = targets[i];
      if (!tgt || typeof tgt !== 'object') continue;
      this.#capture(tgt, keys);

      const rawDelay = typeof vars.delay === 'function' ? vars.delay(tgt, i, targets) : (vars.delay ?? 0);
      const start = basePos + (Number(rawDelay) || 0);
      const values = Object.create(null);
      const adapterCache = Object.create(null);
      for (const k of keys) {
        adapterCache[k] = resolveAdapterEntry(tgt, k);
        values[k] = typeof vars[k] === 'function' ? vars[k](tgt, i, targets) : vars[k];
      }

      if (start < groupFirstStart) groupFirstStart = start;
      if (start > this._endTime) this._endTime = start;

      this.#addAction({
        kind: 'set',
        target: tgt,
        keys,
        values,
        adapterCache,
        composition: 'replace',
        start,
        end: start,
        duration: 0,
        iterDuration: 0,
        iterCount: 1,
        alternate: false,
        loopDelay: 0,
        totalDuration: 0,
        order: this._order++,
      });
    }
    if (groupFirstStart < Infinity) {
      this._lastStart = groupFirstStart;
      this._lastEnd = groupFirstStart;
    }
    return this;
  }

  addLabel(name, position) {
    const t = this.#resolvePos(position);
    this._labels.set(name, t);
    if (t > this._endTime) this._endTime = t;
    return this;
  }

  call(fn, position) {
    const t = this.#resolvePos(position);
    this._lastStart = t;
    this._lastEnd = t;
    if (t > this._endTime) this._endTime = t;
    return this.#addAction({
      kind: 'call',
      fn,
      start: t,
      end: t,
      duration: 0,
      order: this._order++,
    });
  }

  seek(t) {
    if (this._chainsDirty) this.#rebuildChains();
    const prevT = this._time;

    // 1. Restore pre-timeline snapshots cleanly
    for (const [target, snap] of this._snapshots) {
      for (const [k, info] of snap) {
        setPropValue(target, k, info.value, info.entry);
      }
    }

    const blendActions = [];

    // 2. Evaluate 'replace', 'set', and 'call' actions chronologically with exact cut-time takeover caps
    for (const act of this._actions) {
      if (t < act.start) break;

      if (act.kind === 'call') {
        const crossed = (prevT < act.start && t >= act.start) || (act.start === 0 && prevT < 0 && t >= 0);
        if (crossed) act.fn?.(t);
        continue;
      }

      if (act.composition === 'blend') {
        blendActions.push(act);
        continue;
      }

      if (act.kind === 'set' || act.iterDuration <= 0) {
        for (const k of act.keys) {
          setPropValue(act.target, k, act.values[k], act.adapterCache[k]);
        }
        continue;
      }

      if (act.onStart && prevT < act.start && t >= act.start) act.onStart(t);

      let lastP = 1;
      for (const k of act.keys) {
        const cutAt = act.cutBy?.[k];
        const evalT = cutAt !== undefined && t >= cutAt ? Math.min(t, cutAt) : t;
        const linearU = evalIterationU(act, evalT);
        const easedP = linearU >= 1 ? 1 : linearU <= 0 ? 0 : act.ease(linearU);
        lastP = easedP;

        const cacheEntry = act.adapterCache[k];
        const curVal = getPropValue(act.target, k, cacheEntry);
        let nextVal = evalSpec(act.specs[k], curVal, linearU, easedP);
        if (act.modifier && typeof nextVal === 'number') nextVal = act.modifier(nextVal);
        setPropValue(act.target, k, nextVal, cacheEntry);
      }

      act.onUpdate?.(lastP, t);
      if (act.onComplete && prevT < act.end && t >= act.end) act.onComplete(t);
    }

    // 3. Layer 'blend' (additive) actions deterministically on top of resolved base properties
    for (const act of blendActions) {
      if (act.onStart && prevT < act.start && t >= act.start) act.onStart(t);
      const linearU = evalIterationU(act, t);
      const easedP = linearU >= 1 ? 1 : linearU <= 0 ? 0 : act.ease(linearU);

      for (const k of act.keys) {
        const cacheEntry = act.adapterCache[k];
        const baseVal = getPropValue(act.target, k, cacheEntry);
        if (typeof baseVal !== 'number') continue;
        let delta = evalSpec(act.specs[k], 0, linearU, easedP);
        if (typeof delta === 'number') {
          if (act.modifier) delta = act.modifier(delta);
          setPropValue(act.target, k, baseVal + delta, cacheEntry);
        }
      }

      act.onUpdate?.(easedP, t);
      if (act.onComplete && prevT < act.end && t >= act.end) act.onComplete(t);
    }

    this._time = t;
    return this;
  }

  duration() {
    return Math.max(0, this._endTime);
  }
}

export function createTimeline(opts = {}) {
  return new Timeline(opts);
}

export const timeline = createTimeline;

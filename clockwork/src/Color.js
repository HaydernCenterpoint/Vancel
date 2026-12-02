/**
 * Clockwork Color Parsing & Perceptual / Pseudo-Linear Blending (Pure ESM, Browser + Node)
 * Supports #hex, rgb/rgba, hsl/hsla, oklab, oklch, color(srgb | srgb-linear | display-p3).
 */

import { clamp, lerp } from './utils/math.js';

const TAU = Math.PI * 2;
const HEX_RGX = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const FN_RGX = /^(?:color\(\s*(srgb-linear|srgb|display-p3)|(rgba?|hsla?|oklab|oklch)\()\s*([^)]+)\)$/i;

export function isColorString(val) {
  if (typeof val !== 'string') return false;
  const s = val.trim();
  return HEX_RGX.test(s) || FN_RGX.test(s);
}

function hexToRgba(hex) {
  const len = hex.length;
  const short = len === 4 || len === 5;
  const r = parseInt(short ? hex[1] + hex[1] : hex.slice(1, 3), 16);
  const g = parseInt(short ? hex[2] + hex[2] : hex.slice(3, 5), 16);
  const b = parseInt(short ? hex[3] + hex[3] : hex.slice(5, 7), 16);
  let a = 1;
  if (len === 5) a = parseInt(hex[4] + hex[4], 16) / 255;
  else if (len === 9) a = parseInt(hex.slice(7, 9), 16) / 255;
  return [r, g, b, Number(a.toFixed(4))];
}

function srgbToLinear01(c) {
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linear01ToSrgbChannel(lin) {
  const c = clamp(lin, 0, 1);
  const encoded = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  return Math.round(clamp(encoded, 0, 1) * 255);
}

function hue2rgb(p, q, t) {
  let u = t;
  if (u < 0) u += 1;
  if (u > 1) u -= 1;
  if (u < 1 / 6) return p + (q - p) * 6 * u;
  if (u < 1 / 2) return q;
  if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
  return p;
}

function hslToRgba(h, s, l, alpha) {
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    alpha,
  ];
}

function oklabToRgba(L, a, b, alpha) {
  const l = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3);
  const m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3);
  const s = Math.pow(L - 0.0894841775 * a - 1.291485548 * b, 3);
  return [
    linear01ToSrgbChannel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    linear01ToSrgbChannel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    linear01ToSrgbChannel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    alpha,
  ];
}

function rgbaToOklab([r, g, b, alpha]) {
  const rl = srgbToLinear01(clamp(r / 255, 0, 1));
  const gl = srgbToLinear01(clamp(g / 255, 0, 1));
  const bl = srgbToLinear01(clamp(b / 255, 0, 1));
  const l = Math.cbrt(0.4122214708 * rl + 0.5363325363 * gl + 0.0514459929 * bl);
  const m = Math.cbrt(0.2119034982 * rl + 0.6806995451 * gl + 0.1073969566 * bl);
  const s = Math.cbrt(0.0883024619 * rl + 0.2817188376 * gl + 0.6299787005 * bl);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    alpha,
  ];
}

function parseChannel(token, pctRef) {
  if (!token || token === 'none') return 0;
  const s = token.trim();
  const v = parseFloat(s);
  if (!Number.isFinite(v)) return 0;
  return s.endsWith('%') ? (v / 100) * pctRef : v;
}

function parseHueTurns(token) {
  const s = String(token || '0').trim().toLowerCase();
  const deg = parseChannel(s, 360);
  if (s.endsWith('turn')) return deg;
  if (s.endsWith('grad')) return deg / 400;
  if (s.endsWith('rad')) return deg / TAU;
  return deg / 360;
}

export function parseColor(input) {
  if (Array.isArray(input) && input.length >= 3) {
    return [
      clamp(Math.round(input[0]), 0, 255),
      clamp(Math.round(input[1]), 0, 255),
      clamp(Math.round(input[2]), 0, 255),
      input[3] !== undefined ? clamp(input[3], 0, 1) : 1,
    ];
  }
  const s = String(input ?? '').trim();
  if (HEX_RGX.test(s)) return hexToRgba(s);

  const m = FN_RGX.exec(s);
  if (!m) return [0, 0, 0, 1];

  const colorSpace = m[1]?.toLowerCase();
  const fnName = (m[2] || '').toLowerCase();
  const parts = m[3].replace(/\s*\/\s*/, ' ').split(/[\s,]+/).filter(Boolean);
  const t0 = parts[0] ?? '0';
  const t1 = parts[1] ?? '0';
  const t2 = parts[2] ?? '0';
  const alpha = parts[3] !== undefined ? clamp(parseChannel(parts[3], 1), 0, 1) : 1;

  if (fnName.startsWith('rgb')) {
    return [
      Math.round(clamp(parseChannel(t0, 255), 0, 255)),
      Math.round(clamp(parseChannel(t1, 255), 0, 255)),
      Math.round(clamp(parseChannel(t2, 255), 0, 255)),
      alpha,
    ];
  }
  if (fnName.startsWith('hsl')) {
    return hslToRgba(
      parseHueTurns(t0),
      clamp(parseChannel(t1, 100) / 100, 0, 1),
      clamp(parseChannel(t2, 100) / 100, 0, 1),
      alpha
    );
  }
  if (fnName === 'oklab') {
    return oklabToRgba(parseChannel(t0, 1), parseChannel(t1, 0.4), parseChannel(t2, 0.4), alpha);
  }
  if (fnName === 'oklch') {
    const chroma = parseChannel(t1, 0.4);
    const hue = parseHueTurns(t2) * TAU;
    return oklabToRgba(parseChannel(t0, 1), chroma * Math.cos(hue), chroma * Math.sin(hue), alpha);
  }
  if (colorSpace) {
    const c0 = parseChannel(t0, 1);
    const c1 = parseChannel(t1, 1);
    const c2 = parseChannel(t2, 1);
    if (colorSpace === 'srgb') {
      return [Math.round(clamp(c0, 0, 1) * 255), Math.round(clamp(c1, 0, 1) * 255), Math.round(clamp(c2, 0, 1) * 255), alpha];
    }
    if (colorSpace === 'srgb-linear') {
      return [linear01ToSrgbChannel(c0), linear01ToSrgbChannel(c1), linear01ToSrgbChannel(c2), alpha];
    }
    if (colorSpace === 'display-p3') {
      const r = srgbToLinear01(c0);
      const g = srgbToLinear01(c1);
      const b = srgbToLinear01(c2);
      return [
        linear01ToSrgbChannel(1.2249401762805 * r - 0.2249401762805 * g),
        linear01ToSrgbChannel(-0.042056954709 * r + 1.042056954709 * g),
        linear01ToSrgbChannel(-0.01963755459 * r - 0.07863604555 * g + 1.09827360014 * b),
        alpha,
      ];
    }
  }
  return [0, 0, 0, 1];
}

export function formatRgba([r, g, b, a = 1]) {
  const rr = Math.round(clamp(r, 0, 255));
  const gg = Math.round(clamp(g, 0, 255));
  const bb = Math.round(clamp(b, 0, 255));
  const aa = Number(clamp(a, 0, 1).toFixed(4));
  return aa >= 0.9999 ? `rgb(${rr}, ${gg}, ${bb})` : `rgba(${rr}, ${gg}, ${bb}, ${aa})`;
}

export function formatHex([r, g, b, a = 1]) {
  const hex2 = (n) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  const base = `#${hex2(r)}${hex2(g)}${hex2(b)}`;
  return a < 0.999 ? `${base}${hex2(a * 255)}` : base;
}

/**
 * Interpolate two colors in pseudo-linear RGB (Anime.js v5 default: sqrt(c0^2*(1-t) + c1^2*t)),
 * perceptual OKLAB ('oklab'), or direct sRGB ('srgb').
 */
export function lerpColor(fromColor, toColor, t, { space = 'linear', format = 'rgba' } = {}) {
  const c0 = parseColor(fromColor);
  const c1 = parseColor(toColor);
  let out;

  if (space === 'oklab') {
    const lab0 = rgbaToOklab(c0);
    const lab1 = rgbaToOklab(c1);
    out = oklabToRgba(
      lerp(lab0[0], lab1[0], t),
      lerp(lab0[1], lab1[1], t),
      lerp(lab0[2], lab1[2], t),
      clamp(lerp(lab0[3], lab1[3], t), 0, 1)
    );
  } else if (space === 'srgb') {
    out = [
      clamp(lerp(c0[0], c1[0], t), 0, 255),
      clamp(lerp(c0[1], c1[1], t), 0, 255),
      clamp(lerp(c0[2], c1[2], t), 0, 255),
      clamp(lerp(c0[3], c1[3], t), 0, 1),
    ];
  } else {
    // Pseudo-linear GPU Gems gamma-2.0 blend matching Anime.js v5
    const rem = 1 - t;
    out = [
      Math.sqrt(clamp(c0[0] * c0[0] * rem + c1[0] * c1[0] * t, 0, 65025)),
      Math.sqrt(clamp(c0[1] * c0[1] * rem + c1[1] * c1[1] * t, 0, 65025)),
      Math.sqrt(clamp(c0[2] * c0[2] * rem + c1[2] * c1[2] * t, 0, 65025)),
      clamp(lerp(c0[3], c1[3], t), 0, 1),
    ];
  }

  return format === 'array' ? out : format === 'hex' ? formatHex(out) : formatRgba(out);
}

/**
 * Physical sound core — public API.
 * Modal synthesis + contact/friction/rolling excitation + aeroacoustics + procedural rooms.
 * Dependency-free, deterministic, browser + Node.
 */
import { applyRoom } from './room.js';
import { createStereo, placeMono, type StereoBuffer } from './core.js';

export * from './core.js';
export * from './modal.js';
export * from './excite.js';
export * from './room.js';
export * from './aero.js';
export * from './foley.js';

export interface FinishOptions {
  sr: number;
  pan?: number;
  gain?: number;
  /** Room preset name (booth | studio | room | hall) or null for dry. */
  room?: string | null;
  wet?: number;
  seed?: number;
}

/** Place a mono source in stereo (ITD/ILD/head shadow) and in a room. */
export function finish(src: Float32Array | StereoBuffer, o: FinishOptions): StereoBuffer {
  let st: StereoBuffer;
  if (src instanceof Float32Array) {
    st = createStereo(src.length / o.sr, o.sr);
    placeMono(st, src, { pan: o.pan ?? 0, gain: o.gain ?? 1 });
  } else {
    st = src;
  }
  if (o.room) st = applyRoom(st, { preset: o.room, wet: o.wet ?? 0.14, seed: o.seed ?? 1 });
  return st;
}

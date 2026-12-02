/**
 * Clockwork <-> @clockwork/geo-sound Bridge (`clockwork/src/sfx/geoSound.js`)
 * Lets any Clockwork scene schedule procedural 3D/2D geometry sound events
 * onto a Clockwork Timeline or render them deterministically to WAV.
 */
import {
  GeoSoundEngine,
  encodeWav,
  auditBuffer,
  NAMED_PRESETS,
  STYLE_PRESETS,
  MATERIALS,
} from '../../../geo-sound/dist/index.js';

export { GeoSoundEngine, encodeWav, auditBuffer, NAMED_PRESETS, STYLE_PRESETS, MATERIALS };

/**
 * Attaches a GeoSoundEngine event cue onto a Clockwork Timeline (or Player) at `at` seconds.
 */
export function geoSfx(target, eventOrPreset, at = 0, overrides = {}) {
  const t0 = target?._t0 ?? 0;
  const absAt = Math.max(0, t0 + at);
  const payload =
    typeof eventOrPreset === 'string'
      ? { presetName: eventOrPreset, ...overrides, time: absAt }
      : { ...eventOrPreset, ...overrides, time: absAt };

  if (target && Array.isArray(target._geoSfxCues)) {
    target._geoSfxCues.push(payload);
  } else if (target) {
    target._geoSfxCues = [payload];
  }
  return payload;
}

/**
 * Evaluates a serialized array of `@clockwork/geo-sound` cues into a 48 kHz stereo mix.
 */
export function renderGeoCues(cues = [], durationSec, engineOpts = {}) {
  const engine = new GeoSoundEngine({
    realtime: false,
    sampleRate: 48000,
    maxVoicesPerWindow: 64,
    cooldownMs: 30,
    reverbWet: 0.24,
    ...engineOpts,
  });
  const ordered = [...(cues || [])].sort((a, b) => (a.time ?? 0) - (b.time ?? 0));
  for (const cue of ordered) {
    if (cue.preset && cue.preset !== engine.getPreset()) {
      engine.setPreset(cue.preset);
    }
    if (cue.scale) {
      engine.setScale(cue.scale, cue.rootNote);
    }
    if (typeof cue.quantize === 'boolean') {
      engine.setQuantize(cue.quantize);
    }
    if (typeof cue.reverbWet === 'number') {
      engine.setReverbWet(cue.reverbWet);
    }
    if (cue.presetName) {
      engine.triggerPreset(cue.presetName, cue);
    } else {
      engine.trigger(cue);
    }
  }
  return engine.renderOffline({ duration: durationSec });
}

/**
 * Evaluates all `geoSfx` / `geoCue` cues collected on a Clockwork Timeline into a 48 kHz offline mix.
 */
export function renderClockworkGeoAudio(tl, durationSec, engineOpts = {}) {
  return renderGeoCues(tl?._geoSfxCues ?? [], durationSec, engineOpts);
}

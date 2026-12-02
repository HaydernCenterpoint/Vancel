export type {
  AcousticAudit,
  GeoSoundEngineOptions,
  GeometrySoundEvent,
  InteractionType,
  ListenerPose,
  MaterialId,
  MaterialProfile,
  ModalModelKind,
  NamedPreset,
  OfflineRenderOptions,
  OfflineRenderOutput,
  PresetStyle,
  RecordedSoundEvent,
  ScaleName,
  StylePresetConfig,
  SynthMeta,
  SynthResult,
  TriggerResult,
  Vec3,
} from './types.js';

export { GeoSoundEngine } from './engine.js';
export { MATERIALS, MATERIAL_IDS, blendMaterials } from './materials.js';
export { STYLE_PRESETS, NAMED_PRESETS, getPreset, listPresets } from './presets.js';
export {
  PENTATONIC_SCALES,
  clamp,
  lerp,
  mulberry32,
  noteToHz,
  noteToMidi,
  midiToHz,
  hzToMidi,
  sizeToPitchHz,
  quantizeToScale,
  forceToGain,
} from './scales.js';
export { CooldownController } from './cooldown.js';
export { synthesizeInteraction } from './synth/interactionSynth.js';
export {
  synthModalResonance,
  synthCollisionLayer,
  prewarmCollisionSynthBlob,
  resampleMono,
} from './synth/modalAdapter.js';
export {
  synthZzfx,
  zzfxCartoonBounce,
  zzfxSnap,
  zzfxStretch,
  zzfxMerge,
  zzfxSparkle,
} from './synth/zzfxAdapter.js';
export { ToneAudioGraph } from './audio/toneGraph.js';
export {
  computeSpatialGainPan,
  encodeWav,
  auditBuffer,
  renderOfflineTimeline,
} from './audio/offlineRenderer.js';
export { RapierSoundBridge, type PhysicsBodySoundMeta } from './integrations/rapierBridge.js';
export {
  createSoundTimeline,
  animeVersion,
  spring,
  createSpring,
  stagger,
  registerAdapter,
  threeAdapter,
  commitChanges,
  getInstances,
  type SoundTimelineHandle,
} from './integrations/animeBridge.js';
export * as physical from './physical/index.js';

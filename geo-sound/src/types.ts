export type MaterialId =
  | 'wood'
  | 'metal'
  | 'glass'
  | 'plastic'
  | 'rubber'
  | 'stone'
  | 'cartoon';

export type InteractionType =
  | 'collision'
  | 'bounce'
  | 'rolling'
  | 'friction'
  | 'breaking'
  | 'merging'
  | 'stretching'
  | 'snapping';

export type PresetStyle =
  | 'satisfying'
  | 'musical'
  | 'minimalist'
  | 'realistic';

export type ScaleName =
  | 'majorPentatonic'
  | 'minorPentatonic'
  | 'suspendedPentatonic'
  | 'hirajoshi'
  | 'lydianPentatonic';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface ListenerPose {
  position: Vec3;
  forward: Vec3;
  up?: Vec3;
}

export interface GeometrySoundEvent {
  interaction: InteractionType;
  material: MaterialId;
  secondaryMaterial?: MaterialId;
  /** Normalized impact force / intensity in [0, 1]. */
  force?: number;
  /** Characteristic object radius/extent in meters (typically 0.05 .. 10). */
  size?: number;
  /** Linear or angular speed (used for rolling / bounce). */
  velocity?: number;
  /** Tangential slip speed (used for friction). */
  slipSpeed?: number;
  /** Stretch / deformation strain ratio >= 0 (used for stretching). */
  strain?: number;
  /** World-space 3D position for spatialization. */
  position?: Vec3;
  /** Explicit timeline timestamp in seconds (used for offline rendering). */
  time?: number;
  /** Object identifier for cooldown & tracking. */
  id?: string;
  /** Collision pair identifier for per-pair cooldown gating. */
  pairId?: string;
  /** Optional explicit deterministic seed override. */
  seed?: number;
  /** Override engine-level pentatonic quantization. */
  quantize?: boolean;
  /** Optional explicit musical note (e.g. "D4", "A5") overriding size->pitch. */
  note?: string;
  /** Optional explicit frequency in Hz overriding size->pitch. */
  frequency?: number;
  /** Optional target sound duration in seconds. */
  duration?: number;
  /** Override active style preset for this event. */
  preset?: PresetStyle;
  /** Optional explicit stereo pan [-1, 1] when no 3D position is passed. */
  pan?: number;
}

export type ModalModelKind =
  | 'bar'
  | 'plate'
  | 'membrane'
  | 'string'
  | 'tube-open'
  | 'tube-closed';

export interface MaterialProfile {
  id: MaterialId;
  label: string;
  modalModel: ModalModelKind;
  nmodes: number;
  t60: number;
  damping: number;
  inharmonicity: number;
  /** 0..1 stiffness / metallic sheen for collision-synth & harmonic brightness. */
  metalness: number;
  /** 0..1 high-frequency brightness factor. */
  brightness: number;
  /** 0..1 surface roughness (drives rolling / friction texture). */
  roughness: number;
  /** 0..1 elasticity (drives bounce pitch bend & stretch spring). */
  elasticity: number;
  /** Base frequency multiplier relative to size->pitch mapping. */
  pitchScale: number;
  /** Characteristic modal ratios for fallback / supplemental harmonics. */
  ratios: number[];
  noiseType: 'pink' | 'brown' | 'white';
  zzfxShape: number;
  zzfxSlide: number;
}

export interface StylePresetConfig {
  id: PresetStyle;
  label: string;
  description: string;
  quantizeDefault: boolean;
  scale: ScaleName;
  rootNote: string;
  reverbWet: number;
  compression: boolean;
  decayScale: number;
  brightnessBias: number;
  zzfxBlend: number;
  modalBlend: number;
  collisionSynthBlend: number;
  pitchJitterCents: number;
  cooldownMs: number;
}

export interface NamedPreset {
  name: string;
  description: string;
  style: PresetStyle;
  event: GeometrySoundEvent;
}

export interface SynthMeta {
  interaction: InteractionType;
  material: MaterialId;
  secondaryMaterial?: MaterialId;
  preset: PresetStyle;
  frequencyHz: number;
  gain: number;
  pan: number;
  dur_s: number;
  seed: number;
  quantized: boolean;
}

export interface SynthResult {
  left: Float32Array;
  right: Float32Array;
  sr: number;
  meta: SynthMeta;
}

export interface RecordedSoundEvent {
  time: number;
  event: GeometrySoundEvent;
  frequencyHz: number;
  gain: number;
  pan: number;
  seed: number;
  preset: PresetStyle;
}

export interface TriggerResult {
  played: boolean;
  reason?: 'cooldown' | 'polyphony' | 'zero-force';
  frequencyHz: number;
  gain: number;
  pan: number;
  seed: number;
  buffer?: SynthResult;
  record?: RecordedSoundEvent;
}

export interface OfflineRenderOptions {
  duration: number;
  events?: RecordedSoundEvent[];
  reverbWet?: number;
  compression?: boolean;
  ceilingDb?: number;
  spatial?: boolean;
  listener?: ListenerPose;
}

export interface AcousticAudit {
  dur_s: number;
  onset_s: number;
  apex_s: number;
  end_s: number;
  peak_dbfs: number;
  lufs_i: number;
  dc_db: number;
  edge_db: number;
  clip_runs: number;
  pass: boolean;
}

export interface OfflineRenderOutput {
  left: Float32Array;
  right: Float32Array;
  sr: number;
  wav: Uint8Array;
  audit: AcousticAudit;
  eventCount: number;
}

export interface GeoSoundEngineOptions {
  preset?: PresetStyle;
  scale?: ScaleName;
  rootNote?: string;
  quantizePitch?: boolean;
  sampleRate?: number;
  seed?: number;
  cooldownMs?: number;
  reverbWet?: number;
  compression?: boolean;
  spatial?: boolean;
  realtime?: boolean;
  maxVoicesPerWindow?: number;
}

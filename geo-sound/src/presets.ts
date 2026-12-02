import type { NamedPreset, PresetStyle, StylePresetConfig } from './types.js';

export const STYLE_PRESETS: Record<PresetStyle, StylePresetConfig> = {
  satisfying: {
    id: 'satisfying',
    label: 'Satisfying',
    description: 'Crisp tactile transients, warm sub-body, subtle pentatonic polish.',
    quantizeDefault: true,
    scale: 'majorPentatonic',
    rootNote: 'D4',
    reverbWet: 0.20,
    compression: true,
    decayScale: 0.92,
    brightnessBias: 0.08,
    zzfxBlend: 0.25,
    modalBlend: 0.55,
    collisionSynthBlend: 0.20,
    pitchJitterCents: 12,
    cooldownMs: 42,
  },
  musical: {
    id: 'musical',
    label: 'Musical',
    description: 'Strictly pentatonic quantized pitched resonators with lush chime tails.',
    quantizeDefault: true,
    scale: 'majorPentatonic',
    rootNote: 'D4',
    reverbWet: 0.32,
    compression: true,
    decayScale: 1.35,
    brightnessBias: 0.14,
    zzfxBlend: 0.12,
    modalBlend: 0.68,
    collisionSynthBlend: 0.20,
    pitchJitterCents: 4,
    cooldownMs: 36,
  },
  minimalist: {
    id: 'minimalist',
    label: 'Minimalist',
    description: 'Dry, focused Obsidian-style clean modal plucks and soft foley.',
    quantizeDefault: true,
    scale: 'suspendedPentatonic',
    rootNote: 'D4',
    reverbWet: 0.08,
    compression: true,
    decayScale: 0.65,
    brightnessBias: -0.10,
    zzfxBlend: 0.05,
    modalBlend: 0.80,
    collisionSynthBlend: 0.15,
    pitchJitterCents: 6,
    cooldownMs: 55,
  },
  realistic: {
    id: 'realistic',
    label: 'Realistic',
    description: 'Unquantized physical collision-synth + modal resonance + room air.',
    quantizeDefault: false,
    scale: 'minorPentatonic',
    rootNote: 'D4',
    reverbWet: 0.24,
    compression: true,
    decayScale: 1.0,
    brightnessBias: 0.0,
    zzfxBlend: 0.02,
    modalBlend: 0.52,
    collisionSynthBlend: 0.46,
    pitchJitterCents: 22,
    cooldownMs: 48,
  },
};

export const NAMED_PRESETS: Record<string, NamedPreset> = {
  'marimba-drop': {
    name: 'marimba-drop',
    description: 'Warm tuned wooden bar drop in D major pentatonic.',
    style: 'musical',
    event: { interaction: 'collision', material: 'wood', force: 0.72, size: 0.42, quantize: true },
  },
  'crystal-chime': {
    name: 'crystal-chime',
    description: 'Pure shimmering glass ping with musical decay.',
    style: 'musical',
    event: { interaction: 'collision', material: 'glass', force: 0.68, size: 0.25, quantize: true },
  },
  'anvil-clang': {
    name: 'anvil-clang',
    description: 'Heavy realistic steel-on-stone impact.',
    style: 'realistic',
    event: { interaction: 'collision', material: 'metal', secondaryMaterial: 'stone', force: 0.92, size: 1.1 },
  },
  'rubber-bounce': {
    name: 'rubber-bounce',
    description: 'Elastic hollow rubber ball bounce.',
    style: 'satisfying',
    event: { interaction: 'bounce', material: 'rubber', force: 0.78, size: 0.35 },
  },
  'comic-boing': {
    name: 'comic-boing',
    description: 'Playful ZzFX-powered cartoon spring bounce.',
    style: 'satisfying',
    event: { interaction: 'bounce', material: 'cartoon', force: 0.85, size: 0.30 },
  },
  'kinetic-snap': {
    name: 'kinetic-snap',
    description: 'Crisp minimalist geometric magnetic snap.',
    style: 'minimalist',
    event: { interaction: 'snapping', material: 'plastic', force: 0.75, size: 0.22 },
  },
  'magnetic-merge': {
    name: 'magnetic-merge',
    description: 'Smooth harmonic fifth lock-in when two shapes merge.',
    style: 'satisfying',
    event: { interaction: 'merging', material: 'glass', force: 0.76, size: 0.45, quantize: true },
  },
  'elastic-stretch': {
    name: 'elastic-stretch',
    description: 'Strain-driven elastic pitch rise for rubber/cartoon stretching.',
    style: 'satisfying',
    event: { interaction: 'stretching', material: 'rubber', force: 0.70, size: 0.40, strain: 1.4 },
  },
  'glass-shatter': {
    name: 'glass-shatter',
    description: 'Multi-shard crystalline glass fracture cascade.',
    style: 'realistic',
    event: { interaction: 'breaking', material: 'glass', force: 0.90, size: 0.55 },
  },
  'stone-impact': {
    name: 'stone-impact',
    description: 'Dense grounded stone thud with gritty debris.',
    style: 'realistic',
    event: { interaction: 'collision', material: 'stone', force: 0.88, size: 0.95 },
  },
  'marble-roll': {
    name: 'marble-roll',
    description: 'Continuous smooth glass marble rolling texture.',
    style: 'realistic',
    event: { interaction: 'rolling', material: 'glass', force: 0.55, size: 0.20, velocity: 2.8 },
  },
  'chalk-friction': {
    name: 'chalk-friction',
    description: 'Minimalist stick-slip chalk/stone sliding friction.',
    style: 'minimalist',
    event: { interaction: 'friction', material: 'stone', force: 0.52, size: 0.35, slipSpeed: 2.2 },
  },
};

export function getPreset(name: string): NamedPreset | undefined {
  return NAMED_PRESETS[name];
}

export function listPresets(): NamedPreset[] {
  return Object.values(NAMED_PRESETS);
}

import type {
  GeoSoundEngineOptions,
  GeometrySoundEvent,
  ListenerPose,
  OfflineRenderOptions,
  OfflineRenderOutput,
  PresetStyle,
  RecordedSoundEvent,
  ScaleName,
  TriggerResult,
} from './types.js';
import { MATERIALS } from './materials.js';
import { STYLE_PRESETS, getPreset } from './presets.js';
import { CooldownController } from './cooldown.js';
import {
  clamp,
  forceToGain,
  noteToHz,
  quantizeToScale,
  sizeToPitchHz,
} from './scales.js';
import { synthesizeInteraction } from './synth/interactionSynth.js';
import { ToneAudioGraph } from './audio/toneGraph.js';
import { computeSpatialGainPan, renderOfflineTimeline } from './audio/offlineRenderer.js';

export class GeoSoundEngine {
  private preset: PresetStyle;
  private scale: ScaleName;
  private rootNote: string;
  private quantizePitch: boolean;
  private sampleRate: number;
  private reverbWet: number;
  private compression: boolean;
  private spatial: boolean;
  private realtime: boolean;
  private cooldown: CooldownController;
  private toneGraph: ToneAudioGraph;
  private recordedEvents: RecordedSoundEvent[] = [];
  private listener: ListenerPose = {
    position: { x: 0, y: 2.2, z: 7.5 },
    forward: { x: 0, y: -0.25, z: -1 },
    up: { x: 0, y: 1, z: 0 },
  };
  private internalClockStartMs = Date.now();

  constructor(opts: GeoSoundEngineOptions = {}) {
    this.preset = opts.preset ?? 'satisfying';
    const cfg = STYLE_PRESETS[this.preset];
    this.scale = opts.scale ?? cfg.scale;
    this.rootNote = opts.rootNote ?? cfg.rootNote;
    this.quantizePitch = opts.quantizePitch ?? cfg.quantizeDefault;
    this.sampleRate = opts.sampleRate ?? 48000;
    this.reverbWet = opts.reverbWet ?? cfg.reverbWet;
    this.compression = opts.compression ?? cfg.compression;
    this.spatial = opts.spatial ?? true;
    this.realtime = opts.realtime ?? true;

    this.cooldown = new CooldownController({
      cooldownMs: opts.cooldownMs ?? cfg.cooldownMs,
      maxVoicesPerWindow: opts.maxVoicesPerWindow ?? 14,
      seed: opts.seed ?? 1337,
    });

    this.toneGraph = new ToneAudioGraph();
    this.toneGraph.setReverbWet(this.reverbWet);
    this.toneGraph.setCompression(this.compression);
    this.toneGraph.setSpatial(this.spatial);
  }

  async start(): Promise<boolean> {
    if (!this.realtime) return false;
    return this.toneGraph.start();
  }

  getPreset(): PresetStyle {
    return this.preset;
  }

  setPreset(style: PresetStyle): void {
    this.preset = style;
    const cfg = STYLE_PRESETS[style];
    this.scale = cfg.scale;
    this.rootNote = cfg.rootNote;
    this.quantizePitch = cfg.quantizeDefault;
    this.setReverbWet(cfg.reverbWet);
    this.setCompression(cfg.compression);
    this.cooldown.setCooldownMs(cfg.cooldownMs);
  }

  setScale(scale: ScaleName, rootNote = this.rootNote): void {
    this.scale = scale;
    this.rootNote = rootNote;
  }

  setQuantize(enabled: boolean): void {
    this.quantizePitch = enabled;
  }

  setReverbWet(wet: number): void {
    this.reverbWet = clamp(wet, 0, 1);
    this.toneGraph.setReverbWet(this.reverbWet);
  }

  setCompression(enabled: boolean): void {
    this.compression = enabled;
    this.toneGraph.setCompression(enabled);
  }

  setSpatial(enabled: boolean): void {
    this.spatial = enabled;
    this.toneGraph.setSpatial(enabled);
  }

  setCooldown(ms: number): void {
    this.cooldown.setCooldownMs(ms);
  }

  setListener(position: ListenerPose['position'], forward: ListenerPose['forward']): void {
    this.listener = { position, forward, up: { x: 0, y: 1, z: 0 } };
    this.toneGraph.setListener(this.listener);
  }

  clearTimeline(): void {
    this.recordedEvents = [];
    this.cooldown.reset();
    this.internalClockStartMs = Date.now();
  }

  getTimelineEvents(): RecordedSoundEvent[] {
    return [...this.recordedEvents];
  }

  /**
   * Computes final pitch (Hz), gain, pan, and synthesized audio for a geometry interaction event.
   */
  trigger(event: GeometrySoundEvent): TriggerResult {
    const activeStyle = event.preset ?? this.preset;
    const styleCfg = STYLE_PRESETS[activeStyle] ?? STYLE_PRESETS.satisfying;
    const mat = MATERIALS[event.material] ?? MATERIALS.wood;
    const force = clamp(event.force ?? 0.65, 0, 1);
    const gain = forceToGain(force);

    if (gain <= 0.005) {
      return { played: false, reason: 'zero-force', frequencyHz: 440, gain: 0, pan: 0, seed: 0 };
    }

    const eventTime = event.time ?? (Date.now() - this.internalClockStartMs) / 1000;
    const cooldownKey = `${event.pairId ?? event.id ?? event.material}:${event.interaction}`;
    const gate = this.cooldown.acquire(
      cooldownKey,
      event.interaction,
      eventTime,
      styleCfg.pitchJitterCents,
      event.seed
    );

    // Map size -> pitch, explicit note/frequency overrides, and optional pentatonic quantization
    let baseHz =
      event.frequency ??
      (event.note ? noteToHz(event.note) : sizeToPitchHz(event.size ?? 0.45) * mat.pitchScale);

    const shouldQuantize = event.quantize ?? this.quantizePitch;
    if (shouldQuantize && !event.frequency && !event.note) {
      baseHz = quantizeToScale(baseHz, this.scale, this.rootNote);
    }

    // Subtle controlled pitch randomization (kept tighter when quantized)
    const jitterRatio = shouldQuantize
      ? 1 + (gate.variation.pitchFactor - 1) * 0.35
      : gate.variation.pitchFactor;
    const freqHz = clamp(baseHz * jitterRatio, 45, 5200);

    let pan = clamp(event.pan ?? 0, -1, 1);
    let atten = 1;
    if (this.spatial && event.position) {
      const sp = computeSpatialGainPan(event.position, this.listener);
      pan = sp.pan;
      atten = sp.atten;
    }

    if (!gate.allowed) {
      return {
        played: false,
        reason: gate.reason,
        frequencyHz: freqHz,
        gain: gain * atten,
        pan,
        seed: gate.variation.seed,
      };
    }

    const synth = synthesizeInteraction({
      event,
      freqHz,
      gain: gain * atten,
      pan,
      sr: this.sampleRate,
      seed: gate.variation.seed,
      strikeOffset: gate.variation.strikeOffset,
      dampingFactor: gate.variation.dampingFactor,
      presetStyle: activeStyle,
      quantized: shouldQuantize,
    });

    if (this.realtime) {
      this.toneGraph.playBuffer(synth, {
        gain: gain * atten,
        pan,
        position: event.position,
      });
    }

    const record: RecordedSoundEvent = {
      time: Math.max(0, eventTime),
      event: { ...event },
      frequencyHz: freqHz,
      gain,
      pan,
      seed: gate.variation.seed,
      preset: activeStyle,
    };
    this.recordedEvents.push(record);

    return {
      played: true,
      frequencyHz: freqHz,
      gain: gain * atten,
      pan,
      seed: gate.variation.seed,
      buffer: synth,
      record,
    };
  }

  triggerPreset(presetName: string, overrides: Partial<GeometrySoundEvent> = {}): TriggerResult {
    const preset = getPreset(presetName);
    if (!preset) {
      throw new Error(`Unknown geo-sound preset: "${presetName}"`);
    }
    return this.trigger({
      ...preset.event,
      preset: overrides.preset ?? preset.style,
      ...overrides,
    });
  }

  renderOffline(opts: OfflineRenderOptions): OfflineRenderOutput {
    return renderOfflineTimeline(
      opts.events ?? this.recordedEvents,
      {
        duration: opts.duration,
        reverbWet: opts.reverbWet ?? this.reverbWet,
        compression: opts.compression ?? this.compression,
        ceilingDb: opts.ceilingDb ?? -2.0,
        spatial: opts.spatial ?? this.spatial,
        listener: opts.listener ?? this.listener,
      },
      this.sampleRate
    );
  }

  dispose(): void {
    this.toneGraph.dispose();
  }
}

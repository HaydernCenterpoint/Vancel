import * as Tone from 'tone';
import type { ListenerPose, SynthResult, Vec3 } from '../types.js';
import { clamp } from '../scales.js';

export class ToneAudioGraph {
  private initialized = false;
  private started = false;
  private masterGain: Tone.Gain | null = null;
  private dryGain: Tone.Gain | null = null;
  private wetGain: Tone.Gain | null = null;
  private reverb: Tone.Reverb | null = null;
  private compressor: Tone.Compressor | null = null;
  private limiter: Tone.Limiter | null = null;
  private reverbWet = 0.22;
  private compressionEnabled = true;
  private spatialEnabled = true;
  private activeVoices = 0;
  private maxVoices = 24;

  private isBrowserAudioAvailable(): boolean {
    return (
      typeof window !== 'undefined' &&
      (typeof window.AudioContext !== 'undefined' ||
        typeof (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !== 'undefined')
    );
  }

  private ensureGraph(): boolean {
    if (!this.isBrowserAudioAvailable()) return false;
    if (this.initialized) return true;

    this.limiter = new Tone.Limiter(-1).toDestination();
    this.compressor = new Tone.Compressor({
      threshold: -18,
      ratio: 3.5,
      attack: 0.008,
      release: 0.16,
    }).connect(this.limiter);

    this.masterGain = new Tone.Gain(0.95).connect(
      this.compressionEnabled ? this.compressor : this.limiter
    );
    this.dryGain = new Tone.Gain(1).connect(this.masterGain);
    this.wetGain = new Tone.Gain(this.reverbWet).connect(this.masterGain);
    this.reverb = new Tone.Reverb({ decay: 1.6, preDelay: 0.014, wet: 1 }).connect(this.wetGain);

    this.initialized = true;
    return true;
  }

  async start(): Promise<boolean> {
    if (!this.isBrowserAudioAvailable()) return false;
    await Tone.start();
    this.ensureGraph();
    this.started = true;
    return true;
  }

  isStarted(): boolean {
    return this.started;
  }

  setReverbWet(wet: number): void {
    this.reverbWet = clamp(wet, 0, 1);
    if (this.wetGain) {
      this.wetGain.gain.rampTo(this.reverbWet, 0.04);
    }
  }

  setCompression(enabled: boolean): void {
    this.compressionEnabled = enabled;
    if (!this.masterGain || !this.compressor || !this.limiter) return;
    this.masterGain.disconnect();
    this.masterGain.connect(enabled ? this.compressor : this.limiter);
  }

  setSpatial(enabled: boolean): void {
    this.spatialEnabled = enabled;
  }

  setListener(pose: ListenerPose): void {
    if (!this.isBrowserAudioAvailable() || !this.initialized) return;
    try {
      const l = Tone.getListener();
      l.positionX.value = pose.position.x;
      l.positionY.value = pose.position.y;
      l.positionZ.value = pose.position.z;
      l.forwardX.value = pose.forward.x;
      l.forwardY.value = pose.forward.y;
      l.forwardZ.value = pose.forward.z;
      const up = pose.up ?? { x: 0, y: 1, z: 0 };
      l.upX.value = up.x;
      l.upY.value = up.y;
      l.upZ.value = up.z;
    } catch {
      // Ignore if AudioContext listener parameters are unsupported
    }
  }

  playBuffer(
    synth: SynthResult,
    opts: { gain: number; pan: number; position?: Vec3 }
  ): void {
    if (!this.isBrowserAudioAvailable()) return;
    if (!this.ensureGraph() || !this.dryGain || !this.reverb) return;
    if (!this.started && Tone.getContext().state !== 'running') return;
    if (this.activeVoices >= this.maxVoices) return;

    const ctx = Tone.getContext().rawContext;
    const rawBuffer = ctx.createBuffer(2, synth.left.length, synth.sr);
    rawBuffer.copyToChannel(new Float32Array(synth.left), 0);
    rawBuffer.copyToChannel(new Float32Array(synth.right), 1);

    const toneBuf = new Tone.ToneAudioBuffer(rawBuffer);
    const source = new Tone.ToneBufferSource(toneBuf);
    const voiceGain = new Tone.Gain(clamp(opts.gain, 0, 1.5));

    let panNode: Tone.Panner | Tone.Panner3D;
    if (this.spatialEnabled && opts.position) {
      panNode = new Tone.Panner3D({
        panningModel: 'HRTF',
        distanceModel: 'inverse',
        refDistance: 2.5,
        maxDistance: 40,
        rolloffFactor: 0.9,
        positionX: opts.position.x,
        positionY: opts.position.y,
        positionZ: opts.position.z,
      });
    } else {
      panNode = new Tone.Panner(clamp(opts.pan, -1, 1));
    }

    source.connect(voiceGain);
    voiceGain.connect(panNode);
    panNode.connect(this.dryGain);
    panNode.connect(this.reverb);

    this.activeVoices += 1;
    source.onended = () => {
      this.activeVoices = Math.max(0, this.activeVoices - 1);
      try {
        source.dispose();
        voiceGain.dispose();
        panNode.dispose();
        toneBuf.dispose();
      } catch {
        // Safe cleanup
      }
    };

    source.start();
  }

  dispose(): void {
    try {
      this.reverb?.dispose();
      this.wetGain?.dispose();
      this.dryGain?.dispose();
      this.masterGain?.dispose();
      this.compressor?.dispose();
      this.limiter?.dispose();
    } catch {
      // Safe cleanup
    }
    this.initialized = false;
    this.started = false;
  }
}

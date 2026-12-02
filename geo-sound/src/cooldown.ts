import type { InteractionType } from './types.js';
import { mulberry32 } from './scales.js';

export interface VariationSample {
  seed: number;
  pitchFactor: number;
  strikeOffset: number;
  dampingFactor: number;
}

export interface CooldownCheckResult {
  allowed: boolean;
  reason?: 'cooldown' | 'polyphony';
  variation: VariationSample;
}

export class CooldownController {
  private cooldownMs: number;
  private maxVoicesPerWindow: number;
  private windowMs: number;
  private baseSeed: number;
  private lastTriggerByKey = new Map<string, number>();
  private recentTimestamps: number[] = [];
  private triggerCount = 0;

  constructor(opts: {
    cooldownMs?: number;
    maxVoicesPerWindow?: number;
    windowMs?: number;
    seed?: number;
  } = {}) {
    this.cooldownMs = opts.cooldownMs ?? 45;
    this.maxVoicesPerWindow = opts.maxVoicesPerWindow ?? 14;
    this.windowMs = opts.windowMs ?? 120;
    this.baseSeed = opts.seed ?? 1337;
  }

  setCooldownMs(ms: number): void {
    this.cooldownMs = Math.max(0, ms);
  }

  reset(): void {
    this.lastTriggerByKey.clear();
    this.recentTimestamps = [];
    this.triggerCount = 0;
  }

  /**
   * Checks per-pair/interaction cooldown & polyphony budget at `timeSec` (seconds),
   * and returns deterministic anti-repetition synthesis micro-variations.
   */
  acquire(
    key: string,
    interaction: InteractionType,
    timeSec: number,
    jitterCents = 12,
    explicitSeed?: number
  ): CooldownCheckResult {
    const timeMs = timeSec * 1000;
    const minGap =
      interaction === 'rolling' || interaction === 'friction'
        ? Math.max(this.cooldownMs, 175)
        : interaction === 'bounce'
          ? Math.max(24, this.cooldownMs * 0.75)
          : this.cooldownMs;

    const prevMs = this.lastTriggerByKey.get(key);
    if (prevMs !== undefined && timeMs - prevMs < minGap && timeMs >= prevMs) {
      return {
        allowed: false,
        reason: 'cooldown',
        variation: { seed: this.baseSeed, pitchFactor: 1, strikeOffset: 0.35, dampingFactor: 1 },
      };
    }

    // Prune polyphony sliding window
    const cutoff = timeMs - this.windowMs;
    while (this.recentTimestamps.length > 0 && this.recentTimestamps[0] < cutoff) {
      this.recentTimestamps.shift();
    }
    if (this.recentTimestamps.length >= this.maxVoicesPerWindow) {
      return {
        allowed: false,
        reason: 'polyphony',
        variation: { seed: this.baseSeed, pitchFactor: 1, strikeOffset: 0.35, dampingFactor: 1 },
      };
    }

    this.lastTriggerByKey.set(key, timeMs);
    this.recentTimestamps.push(timeMs);
    this.triggerCount += 1;

    const seed = explicitSeed ?? ((this.baseSeed + this.triggerCount * 7919) >>> 0);
    const rng = mulberry32(seed);
    const cents = rng.bipolar() * jitterCents;

    return {
      allowed: true,
      variation: {
        seed,
        pitchFactor: Math.pow(2, cents / 1200),
        strikeOffset: 0.22 + rng.uniform() * 0.52,
        dampingFactor: 0.88 + rng.uniform() * 0.24,
      },
    };
  }
}

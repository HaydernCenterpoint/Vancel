import {
  createTimeline,
  spring,
  stagger,
  version as animeVersion,
  type Timeline,
  type TimelineParams,
  type AnimationParams,
  type TargetsParam,
  type TimelinePosition,
  type StaggerParams,
  type Target,
} from 'animejs';
import { registerAdapter } from 'animejs/adapters';
import { threeAdapter, commitChanges, getInstances } from 'animejs/adapters/three';
import type { GeoSoundEngine } from '../engine.js';
import type { GeometrySoundEvent } from '../types.js';

export { animeVersion, spring, spring as createSpring, stagger, registerAdapter, threeAdapter, commitChanges, getInstances };

export interface SoundTimelineHandle {
  timeline: Timeline;
  /**
   * Schedules a procedural geometry sound at `atMs` (milliseconds) on the Anime.js v5 timeline
   * and records the exact timestamp (`atMs / 1000`) for deterministic offline rendering.
   */
  addGeoSound: (atMs: number, event: GeometrySoundEvent) => SoundTimelineHandle;
  /**
   * Animates a target (DOM / Three.js Object3D / Material / UniformNode / plain state) and binds a paired geometry sound cue.
   */
  animateWithSound: (
    targets: TargetsParam,
    animParams: AnimationParams,
    event: GeometrySoundEvent,
    position?: TimelinePosition
  ) => SoundTimelineHandle;
  /**
   * Animates multiple targets with Anime.js v5 spatial stagger (supports `grid: [cols, rows, depth]`,
   * `grid: true`, `axis`, `jitter`, and `seed`) and schedules a synchronized geometry sound per target.
   */
  staggerWithSound: (
    targets: TargetsParam,
    animParams: AnimationParams,
    eventOrFactory:
      | GeometrySoundEvent
      | ((target: Target, index: number, total: number, delayMs: number) => GeometrySoundEvent),
    staggerOpts?: StaggerParams & { stepMs?: number | [number, number] },
    position?: TimelinePosition
  ) => SoundTimelineHandle;
  /**
   * Seeks the Anime.js timeline cleanly to `timeMs` (for deterministic frame stepping).
   */
  seek: (timeMs: number) => void;
  /**
   * Plays live in browser.
   */
  play: () => void;
  pause: () => void;
  getScheduledEvents: () => GeometrySoundEvent[];
}

export function createSoundTimeline(
  engine: GeoSoundEngine,
  params: TimelineParams = { autoplay: false }
): SoundTimelineHandle {
  const tl = createTimeline(params);
  const scheduled: GeometrySoundEvent[] = [];

  const handle: SoundTimelineHandle = {
    timeline: tl,

    addGeoSound(atMs: number, event: GeometrySoundEvent) {
      const timeSec = Math.max(0, atMs / 1000);
      const fullEvent: GeometrySoundEvent = { ...event, time: timeSec };
      scheduled.push(fullEvent);

      tl.call(() => {
        engine.trigger({ ...fullEvent, time: timeSec });
      }, atMs);

      return handle;
    },

    animateWithSound(
      targets: TargetsParam,
      animParams: AnimationParams,
      event: GeometrySoundEvent,
      position?: TimelinePosition
    ) {
      const prevDuration = tl.duration;
      tl.add(targets, animParams, position);
      const startMs =
        typeof position === 'number'
          ? position
          : prevDuration;
      handle.addGeoSound(startMs, event);
      return handle;
    },

    staggerWithSound(
      targets: TargetsParam,
      animParams: AnimationParams,
      eventOrFactory,
      staggerOpts = {},
      position?: TimelinePosition
    ) {
      const prevDuration = tl.duration;
      const baseStartMs = typeof position === 'number' ? position : prevDuration;
      const { stepMs = 45, ...v5StaggerParams } = staggerOpts;
      const staggerDelayFn = stagger(stepMs as number, v5StaggerParams);

      tl.add(
        targets,
        {
          ...animParams,
          delay: staggerDelayFn,
        },
        position
      );

      const targetList = Array.isArray(targets)
        ? (targets as Target[])
        : targets && typeof targets === 'object'
          ? [targets as Target]
          : [];

      const total = targetList.length;
      for (let i = 0; i < total; i++) {
        const tgt = targetList[i];
        const rawDelay = staggerDelayFn(tgt, i, targetList as unknown as Target[]);
        const delayMs = typeof rawDelay === 'number' && Number.isFinite(rawDelay) ? rawDelay : 0;
        const ev =
          typeof eventOrFactory === 'function'
            ? eventOrFactory(tgt, i, total, delayMs)
            : eventOrFactory;
        handle.addGeoSound(baseStartMs + delayMs, ev);
      }

      return handle;
    },

    seek(timeMs: number) {
      tl.seek(timeMs);
    },

    play() {
      tl.play();
    },

    pause() {
      tl.pause();
    },

    getScheduledEvents() {
      return [...scheduled];
    },
  };

  return handle;
}

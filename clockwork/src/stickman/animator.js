/**
 * Clockwork Stickman Track Sequencer, Deterministic Blend Evaluation & Auto-Audio Extractor.
 */

import { geoCue, sfx } from '../layers/AudioLayer.js';
import { clamp, lerp, parseEase } from '../utils/math.js';
import { applyLookAt, blendPoses, clonePose, evalPose } from './poses.js';
import { getSocketTransform } from './props.js';
import { applyHitStop, drawDustPuff, drawImpactBurst, drawSmearArc } from './vfx.js';

function applyClipSpatialState(sm, clip, progress) {
  const easeFn = typeof clip.ease === 'function' ? clip.ease : parseEase(clip.ease ?? 'linear');
  const k = easeFn(clamp(progress, 0, 1));
  if (clip.fromX !== undefined || clip.toX !== undefined) {
    const x0 = clip.fromX ?? clip.x ?? sm.x;
    const x1 = clip.toX ?? clip.x ?? sm.x;
    sm.x = lerp(x0, x1, k);
  } else if (clip.x !== undefined) {
    sm.x = clip.x;
  }

  if (clip.fromY !== undefined || clip.toY !== undefined) {
    const y0 = clip.fromY ?? clip.y ?? sm.y;
    const y1 = clip.toY ?? clip.y ?? sm.y;
    sm.y = lerp(y0, y1, k);
  } else if (clip.y !== undefined) {
    sm.y = clip.y;
  }

  if (clip.facing !== undefined) {
    sm.facing = clip.facing;
  } else if (clip.fromX !== undefined && clip.toX !== undefined && Math.abs(clip.toX - clip.fromX) > 2) {
    sm.facing = clip.toX >= clip.fromX ? 1 : -1;
  }
}

function getClipSmearTarget(pose, smearCfg, facing, scale) {
  if (!pose) return { x: 0, y: 0 };
  const target = typeof smearCfg === 'string' ? smearCfg : smearCfg?.socket ?? 'handR';
  if (target === 'propTip') {
    const xf = getSocketTransform(pose, smearCfg?.propSocket ?? 'handR', facing);
    const tipDist = (smearCfg?.length ?? 78) * scale;
    return {
      x: xf.x + Math.cos(xf.angle) * tipDist,
      y: xf.y + Math.sin(xf.angle) * tipDist,
    };
  }
  const xf = getSocketTransform(pose, target, facing);
  return { x: xf.x, y: xf.y };
}

/**
 * Create a declarative timeline track driving a `Stickman` across blended clips, props, VFX, and auto-SFX.
 */
export function createStickmanTrack(stickman, clips = [], opts = {}) {
  const ordered = [...(clips || [])].sort((a, b) => a.start - b.start);
  const hitStops = opts.hitStops ?? [];

  function findClipState(evalTime) {
    if (ordered.length === 0) {
      return { clip: null, prevClip: null, localT: evalTime, dur: 1, progress: 0 };
    }
    let idx = 0;
    for (let i = 0; i < ordered.length; i++) {
      if (evalTime >= ordered[i].start) idx = i;
      else break;
    }
    const clip = ordered[idx];
    const prevClip = idx > 0 ? ordered[idx - 1] : null;
    const dur = Math.max(1e-4, (clip.end ?? clip.start + 1) - clip.start);
    const rawLocal = evalTime - clip.start;
    const localT = clamp(rawLocal, 0, dur);
    const progress = clamp(localT / dur, 0, 1);
    return { clip, prevClip, localT, dur, progress, index: idx };
  }

  function evalPoseRaw(evalTime) {
    const state = findClipState(evalTime);
    const { clip, prevClip, localT, dur, progress } = state;
    if (!clip) {
      return { pose: stickman.idle(evalTime), ...state };
    }

    applyClipSpatialState(stickman, clip, progress);
    let current = clonePose(evalPose(stickman, clip.action, localT, dur, clip.opts || {}));

    if (clip.lookAt) {
      const tx = typeof clip.lookAt === 'function' ? clip.lookAt(evalTime).x : clip.lookAt.x;
      const ty = typeof clip.lookAt === 'function' ? clip.lookAt(evalTime).y : clip.lookAt.y;
      current = applyLookAt(current, tx, ty, stickman, clip.lookAt.strength ?? 0.65);
    }

    const blendIn = clip.blendIn ?? opts.defaultBlendIn ?? 0.14;
    if (prevClip && blendIn > 1e-4 && localT < blendIn) {
      const prevDur = Math.max(1e-4, (prevClip.end ?? prevClip.start + 1) - prevClip.start);
      // Evaluate preceding clip at its final instant cleanly
      const savedX = stickman.x;
      const savedY = stickman.y;
      const savedFacing = stickman.facing;
      applyClipSpatialState(stickman, prevClip, 1.0);
      let prevPose = clonePose(evalPose(stickman, prevClip.action, prevDur, prevDur, prevClip.opts || {}));
      if (prevClip.lookAt) {
        const px = typeof prevClip.lookAt === 'function' ? prevClip.lookAt(prevClip.end).x : prevClip.lookAt.x;
        const py = typeof prevClip.lookAt === 'function' ? prevClip.lookAt(prevClip.end).y : prevClip.lookAt.y;
        prevPose = applyLookAt(prevPose, px, py, stickman, prevClip.lookAt.strength ?? 0.65);
      }
      stickman.x = savedX;
      stickman.y = savedY;
      stickman.facing = savedFacing;

      current = blendPoses(prevPose, current, localT / blendIn, clip.blendEase ?? 'power2.inOut');
    }

    stickman.pose = current;
    return { pose: current, ...state };
  }

  function evaluate(t, evalOpts = {}) {
    const activeStops = evalOpts.hitStops ?? hitStops;
    const hs = applyHitStop(t, activeStops);
    const evalTime = hs.time;

    const main = evalPoseRaw(evalTime);
    const prevX = stickman.x;
    const prevY = stickman.y;
    const dtStep = 1 / 60;
    const earlier = evalPoseRaw(Math.max(0, evalTime - dtStep));
    const vx = (prevX - stickman.x) / dtStep;
    const vy = (prevY - stickman.y) / dtStep;

    // Restore stickman at actual evalTime
    const finalState = evalPoseRaw(evalTime);

    return {
      ...finalState,
      evalTime,
      frozen: hs.frozen,
      activeImpact: hs.activeImpact,
      vx,
      vy,
    };
  }

  function draw(ctx, t, renderOpts = {}) {
    const res = evaluate(t, renderOpts);
    const { clip, localT, dur, progress, evalTime, vx, vy } = res;
    if (!clip || stickman.opacity <= 0) return res;

    // Deterministic trailing smear arc sampled cleanly over past substeps
    if (clip.smear && localT >= 0.04) {
      const smearPts = [];
      const steps = 6;
      const dt = 0.014;
      const savedX = stickman.x;
      const savedY = stickman.y;
      const savedFacing = stickman.facing;
      for (let k = steps; k >= 0; k--) {
        const sTime = Math.max(clip.start, evalTime - k * dt);
        const stEval = evalPoseRaw(sTime);
        smearPts.push(getClipSmearTarget(stEval.pose, clip.smear, stickman.facing, stickman.scale));
      }
      stickman.x = savedX;
      stickman.y = savedY;
      stickman.facing = savedFacing;
      stickman.pose = res.pose;

      const smearColor =
        typeof clip.smear === 'object' && clip.smear.color
          ? clip.smear.color
          : renderOpts.smearColor ?? '#f8fafc';
      drawSmearArc(ctx, smearPts, {
        color: smearColor,
        width: (typeof clip.smear === 'object' ? clip.smear.width : 15) ?? 15,
        glow: smearColor,
      });
    }

    // Automatic dust clouds on slide, land, or sprint bursts
    if (clip.dust !== false && (clip.action === 'slide' || clip.action === 'land' || clip.dust === true)) {
      const dustP = clip.action === 'land' ? progress : clamp(localT / Math.min(0.65, dur), 0, 1);
      if (dustP > 0 && dustP < 1) {
        drawDustPuff(ctx, stickman.x, stickman.y, dustP, -stickman.facing, { scale: stickman.scale });
      }
    }

    stickman.draw(ctx, res.pose, {
      prop: clip.prop ?? stickman.prop,
      scarf: clip.scarf ?? stickman.scarf,
      time: t,
      vx,
      vy,
    });

    // Optional burst overlay right on clip.hit timestamp (uses real clock time `t` so it animates through hit-stop!)
    if (clip.hit && clip.hit.at !== undefined) {
      const burstDur = clip.hit.burstDur ?? 0.34;
      const bAge = t - clip.hit.at;
      if (bAge >= 0 && bAge < burstDur) {
        const bx = clip.hit.x ?? stickman.x + stickman.facing * 52 * stickman.scale;
        const by = clip.hit.y ?? stickman.y - 84 * stickman.scale;
        drawImpactBurst(ctx, bx, by, bAge / burstDur, {
          color: clip.hit.color ?? '#fbbf24',
          radius: (clip.hit.radius ?? 95) * stickman.scale,
        });
      }
    }

    return res;
  }

  /**
   * Extract deterministic SoundForge + `@clockwork/geo-sound` cues aligned to footsteps, strikes, slides, and landings.
   */
  function extractActionEvents() {
    const events = [];
    for (const clip of ordered) {
      const dur = Math.max(1e-4, (clip.end ?? clip.start + 1) - clip.start);
      const midX = ((clip.fromX ?? clip.x ?? stickman.x) + (clip.toX ?? clip.x ?? stickman.x)) * 0.5;
      const panPos = clamp((midX - 960) / 220, -4.5, 4.5);
      const groundMat = clip.groundMaterial ?? opts.groundMaterial ?? 'wood';

      if (clip.action === 'walk' || clip.action === 'run') {
        const freq = clip.opts?.freq ?? (clip.action === 'run' ? 2.35 : 1.4);
        const stride = clip.action === 'run' ? (clip.opts?.speed ?? 1) * 1.15 : (clip.opts?.stride ?? 1);
        const contacts = stickman.getFootContactEvents(0, dur, stride, { freq });
        for (const ev of contacts) {
          const at = Number((clip.start + ev.t).toFixed(4));
          const xAt = lerp(clip.fromX ?? stickman.x, clip.toX ?? stickman.x, clamp(ev.t / dur, 0, 1));
          const xPan = clamp((xAt - 960) / 220, -4.5, 4.5);
          events.push({
            t: at,
            sfx: { name: 'step', volume: 0.38 * ev.strength, seed: ev.foot === 'L' ? 1 : 2 },
            geo: {
              interaction: 'collision',
              material: groundMat,
              preset: 'realistic',
              quantize: false,
              force: clamp(0.18 * ev.strength, 0.12, 0.42),
              size: 0.72,
              position: { x: xPan, y: -1, z: 0 },
            },
          });
        }
      } else if (clip.action === 'jump' || clip.action === 'flip') {
        events.push({
          t: clip.start + 0.04,
          sfx: { name: 'jump', volume: 0.50 },
          geo: {
            interaction: 'bounce',
            material: groundMat,
            preset: 'satisfying',
            force: 0.44,
            size: 0.52,
            position: { x: panPos, y: 0, z: 0 },
          },
        });
        if (clip.action === 'flip') {
          events.push({
            t: clip.start + dur * 0.45,
            sfx: { name: 'whoosh', volume: 0.58, dur: 0.36, align: 'apex' },
          });
        }
        events.push({
          t: clip.start + dur * 0.88,
          sfx: { name: 'land', volume: 0.54 },
          geo: {
            interaction: 'collision',
            material: groundMat,
            preset: 'satisfying',
            force: 0.55,
            size: 0.65,
            position: { x: panPos, y: -1, z: 0 },
          },
        });
      } else if (clip.action === 'slide') {
        events.push({
          t: clip.start + 0.02,
          sfx: { name: 'swish', volume: 0.52 },
          geo: {
            interaction: 'friction',
            material: groundMat,
            preset: 'realistic',
            quantize: false,
            force: 0.28,
            size: 0.64,
            position: { x: panPos, y: -1, z: 0 },
          },
        });
      } else if (clip.action === 'land') {
        events.push({
          t: clip.start,
          sfx: { name: 'land', volume: 0.56 },
          geo: {
            interaction: 'collision',
            material: groundMat,
            preset: 'satisfying',
            force: 0.54,
            size: 0.68,
            position: { x: panPos, y: -1, z: 0 },
          },
        });
      } else if (clip.action === 'punch' || clip.action === 'kick' || clip.action === 'uppercut') {
        const apexT = clip.start + dur * 0.38;
        events.push({
          t: apexT,
          sfx: { name: 'whoosh', volume: 0.64, dur: 0.32, align: 'apex' },
        });
        if (clip.hit) {
          const hitT = clip.hit.at ?? apexT + 0.02;
          events.push({
            t: hitT,
            sfx: { name: 'hammer-hit', volume: clip.hit.volume ?? 0.72 },
            geo: {
              interaction: 'collision',
              material: clip.hit.material ?? 'metal',
              secondaryMaterial: 'cartoon',
              preset: 'satisfying',
              force: clip.hit.force ?? 0.78,
              size: 0.42,
              position: { x: panPos, y: 0.2, z: 0 },
            },
          });
        }
      } else if (clip.action === 'hitReact' || clip.action === 'knockdown') {
        events.push({
          t: clip.start + 0.02,
          sfx: { name: 'sub-drop', volume: 0.48 },
          geo: {
            interaction: 'breaking',
            material: 'cartoon',
            preset: 'satisfying',
            force: 0.45,
            size: 0.50,
            position: { x: panPos, y: 0, z: 0 },
          },
        });
      }
    }
    return events.sort((a, b) => a.t - b.t);
  }

  function bindAudio(tl) {
    const events = extractActionEvents();
    for (const ev of events) {
      if (ev.sfx) {
        sfx(tl, ev.sfx.name, ev.t, ev.sfx);
      }
      if (ev.geo) {
        geoCue(tl, ev.geo, ev.t);
      }
    }
    return events;
  }

  return {
    stickman,
    clips: ordered,
    evaluate,
    draw,
    extractActionEvents,
    bindAudio,
  };
}

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Clock } from '../src/Clock.js';
import { Timeline, createTimeline } from '../src/Timeline.js';
import { Camera } from '../src/Camera.js';
import { Player } from '../src/Player.js';
import { parseEase, steps, linearEase, createIrregularEase } from '../src/utils/math.js';
import { Spring, createSpring, SPRING_PRESETS } from '../src/Spring.js';
import { isColorString, parseColor, lerpColor } from '../src/Color.js';
import { stagger } from '../src/Stagger.js';
import { registerAdapter, getPropValue, setPropValue } from '../src/Adapter.js';
import { Mobject, MobjectGroup } from '../src/mobject/Mobject.js';
import { scrambleTextAt } from '../src/effects/text.js';
import { bentPath, dimHexColor } from '../src/stickman/brush.js';
import { Stickman, solveIK2Bone } from '../src/stickman/Stickman.js';
import { POSE_LIBRARY, blendPoses, evalPose } from '../src/stickman/poses.js';
import { getSocketTransform } from '../src/stickman/props.js';
import { applyHitStop } from '../src/stickman/vfx.js';
import { createStickmanTrack } from '../src/stickman/animator.js';
import { createMorph, morphPoints, resamplePolyline, alignRing, drawMorph } from '../src/mobject/Morph.js';
import { drawOdometer } from '../src/effects/text.js';
import { AudioLayer, sfx } from '../src/layers/AudioLayer.js';
import { renderSound } from '../src/sfx/SoundBank.js';

function assertAllPointsFinite(pts, label = 'points') {
  assert.ok(Array.isArray(pts) && pts.length > 0, `${label} should be a non-empty array`);
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    assert.ok(Number.isFinite(p.x), `${label}[${i}].x must be finite, got ${p.x}`);
    assert.ok(Number.isFinite(p.y), `${label}[${i}].y must be finite, got ${p.y}`);
  }
}

function assertObjectFinite(obj, label = 'pose') {
  for (const [k, v] of Object.entries(obj)) {
    if (v && typeof v === 'object') {
      assertObjectFinite(v, `${label}.${k}`);
    } else if (typeof v === 'number') {
      assert.ok(Number.isFinite(v), `${label}.${k} must be finite, got ${v}`);
    }
  }
}

describe('Clock', () => {
  it('supports start, tick, speed, setTime, stop, and reset', () => {
    const clock = new Clock();
    assert.equal(clock.time, 0);
    assert.equal(clock.dt, 0);
    assert.equal(clock.running, false);
    assert.equal(clock.speed, 1);

    clock.start(1000);
    assert.equal(clock.running, true);

    clock.tick(1020);
    assert.ok(Math.abs(clock.dt - 0.02) < 1e-6, `expected dt ~ 0.02, got ${clock.dt}`);
    assert.ok(Math.abs(clock.time - 0.02) < 1e-6, `expected time ~ 0.02, got ${clock.time}`);

    clock.speed = 2;
    clock.tick(1045);
    assert.ok(Math.abs(clock.dt - 0.05) < 1e-6, `expected scaled dt ~ 0.05, got ${clock.dt}`);
    assert.ok(Math.abs(clock.time - 0.07) < 1e-6, `expected time ~ 0.07, got ${clock.time}`);

    clock.stop();
    assert.equal(clock.running, false);
    clock.tick(1200);
    assert.ok(Math.abs(clock.time - 0.07) < 1e-6, 'tick while stopped should not advance time');

    clock.setTime(4.25);
    assert.equal(clock.time, 4.25);

    clock.reset();
    assert.equal(clock.time, 0);
    assert.equal(clock.dt, 0);
    assert.equal(clock.running, false);
  });
});

describe('Timeline & Eases', () => {
  it('evaluates power2.out, back.out(3), and cubic-bezier eases accurately', () => {
    const p2 = parseEase('power2.out');
    assert.equal(p2(0), 0);
    assert.ok(Math.abs(p2(0.5) - 0.75) < 1e-6);
    assert.equal(p2(1), 1);

    const back3 = parseEase('back.out(3)');
    assert.ok(Math.abs(back3(0)) < 1e-6);
    assert.ok(back3(0.4) > 1, `back.out(3) should overshoot > 1 at t=0.4, got ${back3(0.4)}`);
    assert.ok(Math.abs(back3(1) - 1) < 1e-6);

    const cb = parseEase('cubic-bezier(0.25, 0.1, 0.25, 1)');
    assert.ok(Math.abs(cb(0)) < 1e-6);
    assert.ok(cb(0.5) > 0.5 && cb(0.5) < 1, `expected ease-out midpoint > 0.5, got ${cb(0.5)}`);
    assert.ok(Math.abs(cb(1) - 1) < 1e-6);
  });

  it('is 100% deterministic across forward, backward, and random-access seeks', () => {
    const target = { x: 0, y: 100, alpha: 0 };
    let called = 0;

    const tl = createTimeline();
    tl.to(target, { x: 200, duration: 1.0, ease: 'power2.out' }, 0)
      .fromTo(target, { y: 50 }, { y: 300, duration: 1.0, ease: 'cubic-bezier(0.22, 1, 0.36, 1)' }, 0.5)
      .set(target, { alpha: 1 }, 1.2)
      .addLabel('mid', 1.0)
      .to(target, { x: 400, duration: 0.5, ease: 'back.out(3)' }, 'mid+=0.5')
      .call(() => { called++; }, 1.6);

    assert.ok(Math.abs(tl.duration() - 2.0) < 1e-6);

    const sampleTimes = [0, 0.25, 0.5, 0.75, 1.0, 1.2, 1.5, 1.75, 2.0];
    const forward = sampleTimes.map((t) => {
      tl.seek(t);
      return { x: target.x, y: target.y, alpha: target.alpha };
    });

    // Seek backward in reverse order
    for (let i = sampleTimes.length - 1; i >= 0; i--) {
      tl.seek(sampleTimes[i]);
      assert.ok(Math.abs(target.x - forward[i].x) < 1e-9, `backward x mismatch at t=${sampleTimes[i]}`);
      assert.ok(Math.abs(target.y - forward[i].y) < 1e-9, `backward y mismatch at t=${sampleTimes[i]}`);
      assert.equal(target.alpha, forward[i].alpha, `backward alpha mismatch at t=${sampleTimes[i]}`);
    }

    // Random-access seeks
    const randomOrder = [6, 1, 8, 3, 0, 5, 2, 7, 4];
    for (const idx of randomOrder) {
      tl.seek(sampleTimes[idx]);
      assert.ok(Math.abs(target.x - forward[idx].x) < 1e-9, `random x mismatch at t=${sampleTimes[idx]}`);
      assert.ok(Math.abs(target.y - forward[idx].y) < 1e-9, `random y mismatch at t=${sampleTimes[idx]}`);
      assert.equal(target.alpha, forward[idx].alpha, `random alpha mismatch at t=${sampleTimes[idx]}`);
    }

    assert.ok(called > 0, 'callback should fire when seeking past its time');
  });
});

describe('Camera', () => {
  it('supports moveTo, zoomTo, follow, and deterministic shake', () => {
    const cam = new Camera({ width: 1920, height: 1080 });
    assert.equal(cam.x, 960);
    assert.equal(cam.y, 540);
    assert.equal(cam.zoom, 1);

    cam.moveTo({ x: 1200, y: 700 }, { duration: 1.0, ease: 'power2.out', at: 0 });
    cam.zoomTo(2.0, { duration: 1.0, ease: 'linear', at: 0 });

    cam.update(0.5, 1 / 60);
    assert.ok(cam.x > 960 && cam.x <= 1200, `expected cam.x moving toward 1200, got ${cam.x}`);
    assert.ok(Math.abs(cam.zoom - 1.5) < 1e-5, `expected cam.zoom ~ 1.5, got ${cam.zoom}`);

    cam.update(1.0, 1 / 60);
    assert.ok(Math.abs(cam.x - 1200) < 1e-5);
    assert.ok(Math.abs(cam.y - 700) < 1e-5);
    assert.ok(Math.abs(cam.zoom - 2.0) < 1e-5);

    // Deterministic shake
    const camA = new Camera({ width: 1920, height: 1080 });
    const camB = new Camera({ width: 1920, height: 1080 });
    camA.shake({ intensity: 16, duration: 0.3, freq: 40, at: 2.0 });
    camB.shake({ intensity: 16, duration: 0.3, freq: 40, at: 2.0 });

    camA.update(2.12, 1 / 60);
    camB.update(2.12, 1 / 60);
    assert.equal(camA.x, camB.x, 'shake x must be deterministic at identical t');
    assert.equal(camA.y, camB.y, 'shake y must be deterministic at identical t');

    // Follow target
    const target = { x: 1500, y: 800 };
    cam.follow(target, { lerp: 0.5, offset: { x: 0, y: 0 } });
    const prevX = cam.x;
    cam.update(1.5, 1 / 60);
    assert.ok(cam.x > prevX && cam.x <= 1500, `follow should move cam.x toward target, got ${cam.x}`);
  });
});

describe('bentPath', () => {
  it('handles acute bend, 90-degree bend, and exact collinear points without NaN', () => {
    const acute = bentPath({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 20, y: 15 }, 0.55, 16);
    assertAllPointsFinite(acute, 'acute');

    const rightAngle = bentPath({ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, 0.55, 16);
    assertAllPointsFinite(rightAngle, 'rightAngle');
    assert.ok(Math.abs(rightAngle[0].x - 0) < 1e-6 && Math.abs(rightAngle[0].y - 0) < 1e-6);
    const lastRight = rightAngle[rightAngle.length - 1];
    assert.ok(Math.abs(lastRight.x - 100) < 1e-6 && Math.abs(lastRight.y - 100) < 1e-6);

    const collinear = bentPath({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, 0.55, 16);
    assertAllPointsFinite(collinear, 'collinear');

    const diagonalCollinear = bentPath({ x: 10, y: 20 }, { x: 40, y: 50 }, { x: 70, y: 80 }, 0.55, 16);
    assertAllPointsFinite(diagonalCollinear, 'diagonalCollinear');

    const foldback = bentPath({ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 0, y: 0 }, 0.55, 16);
    assertAllPointsFinite(foldback, 'foldback');
  });
});

describe('Stickman IK & poses', () => {
  it('solves 2-bone IK and generates finite poses + foot contact events', () => {
    const sm = new Stickman({ x: 400, y: 600, scale: 1, profile: 'white' });

    const reachable = solveIK2Bone({ x: 0, y: 0 }, { x: 45, y: 50 }, 40, 40, 1);
    assertObjectFinite(reachable, 'ik.reachable');

    const overstretched = solveIK2Bone({ x: 0, y: 0 }, { x: 200, y: 0 }, 40, 40, -1);
    assertObjectFinite(overstretched, 'ik.overstretched');

    const collapsed = solveIK2Bone({ x: 10, y: 10 }, { x: 10, y: 10 }, 40, 40, 1);
    assertObjectFinite(collapsed, 'ik.collapsed');

    for (const t of [0, 0.25, 0.5, 0.85, 1.3]) {
      assertObjectFinite(sm.idle(t), `idle(${t})`);
      assertObjectFinite(sm.walk(t, 1.2), `walk(${t})`);
      assertObjectFinite(sm.jump(Math.min(1, t)), `jump(${t})`);
      assertObjectFinite(sm.pointAt(600, 400), `pointAt(${t})`);
      assertObjectFinite(sm.push(t, 0.35), `push(${t})`);
      assertObjectFinite(sm.think(t), `think(${t})`);
    }

    const contacts = sm.getFootContactEvents(0, 2.0, 1.0);
    assert.ok(Array.isArray(contacts) && contacts.length >= 2, 'should emit foot contact events over 2s walk');
    for (let i = 0; i < contacts.length; i++) {
      const ev = contacts[i];
      const t = typeof ev === 'number' ? ev : ev.t;
      assert.ok(Number.isFinite(t) && t >= 0 && t <= 2.0, `contact event out of range: ${JSON.stringify(ev)}`);
      if (i > 0) {
        const prevT = typeof contacts[i - 1] === 'number' ? contacts[i - 1] : contacts[i - 1].t;
        assert.ok(t >= prevT, 'foot contact events must be sorted chronologically');
      }
    }
  });

  it('evaluates all Stickman Suite v2 poses cleanly, blends poses, computes sockets & hit-stops, and binds deterministic tracks', () => {
    const sm = new Stickman({ x: 500, y: 700, scale: 1.1, profile: 'blue', backLimbDim: 0.65, groundShadow: true, taper: true });
    assert.ok(dimHexColor('#fc6c00', 0.65).startsWith('rgb('));

    for (const action of POSE_LIBRARY) {
      for (const localT of [0, 0.35, 0.75, 1.0]) {
        const pose = evalPose(sm, action, localT, 1.0, { bpm: 120, tx: 650, ty: 560 });
        assertObjectFinite(pose, `poseLibrary.${action}(${localT})`);
      }
    }

    const pWalk = sm.walk(0.3, 1);
    const pPunch = sm.punch(0.45);
    const mid = blendPoses(pWalk, pPunch, 0.5);
    assertObjectFinite(mid, 'blendPoses(0.5)');

    const holdPose = sm.holdTwoHand(580, 580);
    for (const sock of ['handR', 'handL', 'footR', 'footL', 'head', 'back', 'twoHand']) {
      const xf = getSocketTransform(holdPose, sock, 1);
      assert.ok(Number.isFinite(xf.x) && Number.isFinite(xf.y) && Number.isFinite(xf.angle), `socket ${sock} finite`);
    }

    const hsFrozen = applyHitStop(1.02, [{ at: 1.0, dur: 0.05 }]);
    assert.equal(hsFrozen.frozen, true);
    assert.equal(hsFrozen.time, 1.0);
    const hsAfter = applyHitStop(1.20, [{ at: 1.0, dur: 0.05 }]);
    assert.equal(hsAfter.frozen, false);
    assert.ok(Math.abs(hsAfter.time - 1.15) < 1e-9);

    const track = createStickmanTrack(sm, [
      { action: 'run', start: 0, end: 1.0, fromX: 300, toX: 600, groundMaterial: 'stone' },
      { action: 'slide', start: 1.0, end: 1.6, fromX: 600, toX: 700, blendIn: 0.12, groundMaterial: 'stone' },
      { action: 'kick', start: 1.6, end: 2.4, x: 700, hit: { at: 1.95, material: 'metal' } },
    ]);

    const fwd = [0.2, 0.8, 1.06, 1.4, 1.9, 2.3].map((t) => track.evaluate(t).pose.hip.x);
    const rev = [2.3, 1.9, 1.4, 1.06, 0.8, 0.2].map((t) => track.evaluate(t).pose.hip.x).reverse();
    for (let i = 0; i < fwd.length; i++) {
      assert.ok(Math.abs(fwd[i] - rev[i]) < 1e-9, `track seek determinism mismatch at index ${i}`);
    }

    const tl = createTimeline();
    const audioEvs = track.bindAudio(tl);
    assert.ok(audioEvs.length >= 4);
    assert.ok(tl._sfxCues.length >= 4);
    assert.ok(tl._geoSfxCues.length >= 3);
  });
});

describe('AudioLayer & sfx registration', () => {
  it('registers cues via sfx(tl, ...), strips .mp3, and aligns apex within ±1 ms', () => {
    const tl = createTimeline({ t0: 0 });
    sfx(tl, 'key-tap.mp3', 0.5, { volume: 0.7 });
    sfx(tl, 'whoosh.wav', 1.5, { dur: 0.45, apex: 0.3, align: 'apex', pan: -0.2 });

    assert.equal(tl._sfxCues.length, 2);
    assert.equal(tl._sfxCues[0].name, 'key-tap');
    assert.equal(tl._sfxCues[1].name, 'whoosh');

    const player = new Player({ canvas: null, width: 1920, height: 1080, fps: 60, duration: 5 });
    player.bindTimeline(tl, 1.0);

    const cues = player.collectSfxCues();
    assert.equal(cues.length, 2);
    assert.equal(cues[0].name, 'key-tap');
    assert.ok(Math.abs(cues[0].at - 1.5) < 1e-6, `expected offset at 1.5, got ${cues[0].at}`);

    const whooshCue = cues[1];
    assert.equal(whooshCue.name, 'whoosh');
    const rendered = renderSound('whoosh', { dur: 0.45, apex: 0.3, seed: whooshCue.seed });
    const expectedStart = Math.max(0, 2.5 - rendered.meta.apex_s);
    const actualStart = whooshCue.startAt ?? whooshCue.at;
    const diffMs = Math.abs(actualStart - expectedStart) * 1000;
    assert.ok(diffMs <= 1.0, `apex alignment shift off by ${diffMs.toFixed(3)} ms (expected <= 1 ms)`);

    const layer = new AudioLayer(player);
    layer.addCue('pop.mp3', 0.8, { volume: 0.9 });
    assert.equal(layer.collectCues()[0].name, 'pop');
  });
});

describe('Clockwork v5 Upgrades: Spring, Color, Stagger, Eases, Adapter, Timeline Composition', () => {
  it('evaluates 3-regime Spring solver, perceptual bounce<->stiffness, .stretch(), and Timeline auto-duration', () => {
    const under = createSpring({ bounce: 0.55, duration: 0.5 });
    const crit = createSpring({ bounce: 0.0, duration: 0.5 });
    const over = createSpring({ bounce: -0.5, duration: 0.5 });

    assert.ok(under.zeta < 1);
    assert.ok(Math.abs(crit.zeta - 1) < 0.02);
    assert.ok(over.zeta > 1);

    // Underdamped spring must overshoot > 1 mid-flight and settle at 1
    assert.equal(under.ease(0), 0);
    const maxSample = Math.max(...Array.from({ length: 100 }, (_, i) => under.ease(i / 100)));
    assert.ok(maxSample > 1.0, `Expected overshoot > 1, got maxSample=${maxSample}`);
    assert.equal(under.ease(1), 1);

    // Iso-damping .stretch() preserves zeta while hitting target settlingDuration
    const prevZeta = under.zeta;
    under.stretch(1.4);
    assert.ok(Math.abs(under.settlingDuration - 1.4) < 0.02, `Expected settling ~1.4s, got ${under.settlingDuration}`);
    assert.ok(Math.abs(under.zeta - prevZeta) < 0.01);

    // Timeline auto-uses settlingDuration when duration is omitted, or stretches without mutating shared spring
    const sp = SPRING_PRESETS.bouncy();
    const origSettle = sp.settlingDuration;
    const objA = { x: 0 };
    const objB = { x: 0 };
    const tl = createTimeline();
    tl.to(objA, { x: 100, ease: sp }, 0);
    tl.to(objB, { x: 100, ease: sp, duration: 2.2 }, 0);
    assert.ok(Math.abs(sp.settlingDuration - origSettle) < 1e-6, 'shared Spring should not be mutated');
    assert.ok(Math.abs(tl.duration() - Math.max(origSettle, 2.2)) < 1e-6);

    const tlStretched = createTimeline();
    tlStretched.to({ x: 0 }, { x: 100, ease: sp, duration: 0.9 }, 0);
    assert.ok(Math.abs(tlStretched.duration() - 0.9) < 1e-6);
  });

  it('supports extended easings: outIn, circ, steps, linearEase, seeded irregular, and camelCase v5 aliases', () => {
    const outInQ = parseEase('power2.outIn');
    assert.ok(Math.abs(outInQ(0)) < 1e-9);
    assert.ok(Math.abs(outInQ(0.5) - 0.5) < 1e-6);
    assert.ok(Math.abs(outInQ(1) - 1) < 1e-9);

    const camel = parseEase('inOutQuint');
    assert.ok(Math.abs(camel(0.5) - 0.5) < 1e-6);
    assert.ok(parseEase('outCirc')(0.5) > 0.8);

    const st = steps(4, false);
    assert.equal(st(0.24), 0);
    assert.equal(st(0.25), 0.25);
    assert.equal(st(1.0), 1.0);

    const lin = linearEase(0, '0.8 25%', 1);
    assert.ok(Math.abs(lin(0.25) - 0.8) < 1e-6);

    const irr1 = createIrregularEase(8, 1.2, 42);
    const irr2 = createIrregularEase(8, 1.2, 42);
    assert.equal(irr1(0.45), irr2(0.45));
    assert.equal(irr1(1), 1);
  });

  it('parses modern CSS color spaces and blends brighter in pseudo-linear RGB than naive sRGB', () => {
    assert.equal(isColorString('#6b8cae'), true);
    assert.equal(isColorString('oklch(0.7 0.15 240 / 0.8)'), true);
    assert.equal(isColorString('color(display-p3 1 0.5 0)'), true);
    assert.equal(isColorString('not-a-color'), false);

    const [r, g, b] = parseColor('hsl(0, 100%, 50%)');
    assert.equal(r, 255);
    assert.equal(g, 0);
    assert.equal(b, 0);

    // Pseudo-linear #000 -> #fff at 0.5 yields sqrt(255^2 * 0.5) ~ 180 > naive 128
    const midLin = lerpColor('#000000', '#ffffff', 0.5, { space: 'linear', format: 'array' });
    const midSrgb = lerpColor('#000000', '#ffffff', 0.5, { space: 'srgb', format: 'array' });
    assert.ok(midLin[0] > 175 && midLin[0] < 185, `Expected ~180, got ${midLin[0]}`);
    assert.ok(Math.abs(midSrgb[0] - 127.5) < 1.5);

    const midLab = lerpColor('#6b8cae', '#d4b46a', 0.5, { space: 'oklab', format: 'hex' });
    assert.ok(midLab.startsWith('#') && midLab.length === 7);
  });

  it('computes deterministic 3D spatial stagger, grid:true auto-positions, seed & progressive jitter', () => {
    const items = [];
    for (let z = 0; z < 2; z++) {
      for (let y = 0; y < 2; y++) {
        for (let x = 0; x < 2; x++) {
          items.push({ x: x * 10, y: y * 10, z: z * 10 });
        }
      }
    }

    const st3d = stagger(0.1, { grid: [2, 2, 2], from: 'first', axis: 'z' });
    assert.equal(st3d(items[0], 0, items), 0);
    assert.ok(Math.abs(st3d(items[4], 4, items) - 0.1) < 1e-6);

    const autoSt = stagger(0.05, { grid: true, from: 'center', jitter: [0, 0.02], seed: 99 });
    const vA = autoSt(items[2], 2, items);
    const autoSt2 = stagger(0.05, { grid: true, from: 'center', jitter: [0, 0.02], seed: 99 });
    assert.equal(vA, autoSt2(items[2], 2, items));
  });

  it('handles Timeline keyframes, color tweening, loop/alternate, takeovers, additive blend, and Adapter deterministically', () => {
    // 1. Cut-time takeover ('replace') + overlapping additive ('blend')
    const box = { x: 0, color: '#000000', nested: { y: 10 } };
    const tl = createTimeline();
    tl.to(box, { x: 100, color: '#ffffff', duration: 1.0, ease: 'linear' }, 0);
    tl.to(box, { x: 200, duration: 1.0, ease: 'linear', composition: 'replace' }, 0.4); // Cuts first x at t=0.4 (x=40 -> 200)
    tl.to(box, { x: [20, 0], duration: 0.6, ease: 'linear', composition: 'blend' }, 0.6); // Additive pulse (0 -> 20 -> 0)

    // Custom Adapter dot-path
    tl.to(box, { 'nested.y': 50, duration: 0.8, ease: 'linear' }, 0);

    // Loop + alternate + modifier
    const orb = { angle: 0 };
    tl.to(orb, { angle: 100, duration: 0.5, loop: 1, alternate: true, ease: 'linear' }, 0);

    const sampleT = [0, 0.2, 0.4, 0.75, 0.9, 1.0, 1.4];
    const forward = sampleT.map((t) => {
      tl.seek(t);
      return { x: box.x, y: box.nested.y, color: box.color, angle: orb.angle };
    });

    // At t=0.9: first tween cut at 0.4 (40), second at (0.9-0.4)/1.0 = 0.5 -> 40 + 0.5*(200-40) = 120; blend pulse at (0.9-0.6)/0.6 = 0.5 -> +20 => 140!
    assert.ok(Math.abs(forward[4].x - 140) < 1e-6, `Expected 140 at t=0.9, got ${forward[4].x}`);
    // Backward & random seeks must match forward to 1e-9
    for (const idx of [6, 2, 5, 0, 4, 1, 3]) {
      tl.seek(sampleT[idx]);
      assert.ok(Math.abs(box.x - forward[idx].x) < 1e-9);
      assert.ok(Math.abs(box.nested.y - forward[idx].y) < 1e-9);
      assert.equal(box.color, forward[idx].color);
      assert.ok(Math.abs(orb.angle - forward[idx].angle) < 1e-9);
    }

    // 2. Camera.rotateTo + MobjectGroup + scrambleTextAt + custom registerAdapter
    const cam = new Camera();
    cam.rotateTo(0.5, { duration: 1.0, ease: 'linear', at: 0 });
    cam.update(0.5);
    assert.ok(Math.abs(cam.rotation - 0.25) < 1e-6);

    const group = new MobjectGroup({}, [new Mobject({ x: 10 }), new Mobject({ x: 20 })]);
    assert.equal(group.children.length, 2);

    const midScram = scrambleTextAt('CLOCKWORK', 0.5, { seed: 42 });
    assert.equal(midScram, scrambleTextAt('CLOCKWORK', 0.5, { seed: 42 }));
    assert.equal(scrambleTextAt('CLOCKWORK', 1.0, { seed: 42 }), 'CLOCKWORK');

    class Widget { constructor() { this._v = 0; } getVal() { return this._v; } setVal(n) { this._v = n; } }
    const wAd = registerAdapter((t) => t instanceof Widget);
    wAd.registerTargetAdapter((t) => t instanceof Widget).registerProperty('val', (t) => t.getVal(), (t, v) => t.setVal(v));
    const w = new Widget();
    setPropValue(w, 'val', 77);
    assert.equal(getPropValue(w, 'val'), 77);
  });
});

describe('Morph — shape transformation', () => {
  const square = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const circle = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * 2 * Math.PI - Math.PI / 2;
    return [Math.cos(a), Math.sin(a)];
  });

  it('resamples polylines to uniform arc-length point counts', () => {
    const pts = resamplePolyline(square, 40, { closed: true });
    assert.equal(pts.length, 40);
    assertAllPointsFinite(pts);
    // Corners of the square lie on the resampled perimeter
    const maxR = Math.max(...pts.map((p) => Math.max(Math.abs(p.x), Math.abs(p.y))));
    assert.ok(Math.abs(maxR - 1) < 1e-6);
  });

  it('alignRing finds zero-cost alignment for identical shapes', () => {
    const aligned = alignRing(circle, circle.map((p) => [...p]));
    assertAllPointsFinite(aligned);
    let err = 0;
    for (let i = 0; i < circle.length; i++) {
      err += Math.hypot(aligned[i].x - circle[i][0], aligned[i].y - circle[i][1]);
    }
    assert.ok(err < 1e-6, `alignment error ${err}`);
  });

  it('interpolation is deterministic and hits exact endpoints', () => {
    const morph = createMorph(square, circle, { samples: 96 });
    assert.equal(morph.samples, 96);
    const a = morph.at(0);
    const b = morph.at(1);
    assertAllPointsFinite(a);
    assertAllPointsFinite(b);
    // endpoints of the from-shape are reproduced exactly
    for (const corner of square) {
      let best = Infinity;
      for (const p of a) best = Math.min(best, Math.hypot(p.x - corner[0], p.y - corner[1]));
      assert.ok(best < 0.15, `corner ${corner} not reproduced at t=0`);
    }
    // t=1 stays on the unit circle
    for (const p of b) {
      assert.ok(Math.abs(Math.hypot(p.x, p.y) - 1) < 0.08, `t=1 point off circle: ${p.x},${p.y}`);
    }
    // determinism
    const m2 = createMorph(square, circle, { samples: 96 });
    assert.deepEqual(morph.at(0.37), m2.at(0.37));
  });

  it('morphPoints one-shot matches createMorph interpolation', () => {
    const direct = morphPoints(square, circle, 0.5, { samples: 64 });
    const staged = createMorph(square, circle, { samples: 64 }).at(0.5);
    assert.deepEqual(direct, staged);
  });

  it('intermediate morph has bounded vertex displacement (no extreme jumps)', () => {
    const morph = createMorph(square, circle, { samples: 96 });
    let maxJump = 0;
    let prev = morph.at(0);
    for (let t = 0.02; t <= 1; t += 0.02) {
      const cur = morph.at(t);
      for (let i = 0; i < cur.length; i++) {
        maxJump = Math.max(maxJump, Math.hypot(cur[i].x - prev[i].x, cur[i].y - prev[i].y));
      }
      prev = cur;
    }
    assert.ok(maxJump < 0.25, `vertex jump ${maxJump} per 2% step too large`);
  });

  it('drawMorph treats raw point arrays as shapes (not precomputed morphs)', () => {
    // Regression: arrays have a native .at() method — must not be mistaken for
    // a createMorph result.
    const path = [];
    const ctx = {
      globalAlpha: 1,
      save() {}, restore() {},
      beginPath() {},
      moveTo(x, y) { path.push(['m', x, y]); },
      lineTo(x, y) { path.push(['l', x, y]); },
      closePath() { path.push(['z']); },
      stroke() {}, fill() {},
      strokeStyle: '', fillStyle: '', lineWidth: 1, lineCap: '', lineJoin: '', shadowColor: '', shadowBlur: 0,
    };
    drawMorph(ctx, square, circle, 0.5, { samples: 32 });
    const moveCount = path.filter((p) => p[0] === 'm').length;
    const lineCount = path.filter((p) => p[0] === 'l').length;
    assert.equal(moveCount, 1, 'exactly one moveTo for the shape start');
    assert.ok(lineCount >= 30, `expected ~31 lineTo for 32-sample shape, got ${lineCount}`);
    // midpoint of square-corner (-1,-1)->circle(-0.7,-0.7) lies between the two shapes
    const first = path[0];
    assert.ok(Math.abs(first[1]) <= 1.05 && Math.abs(first[2]) <= 1.05);
  });
});

describe('AudioLayer anti-repetition lifecycle', () => {
  it('clear() resets variation counters so rebuilt scenes reuse deterministic seeds', () => {
    const layer = new AudioLayer();
    const c1 = layer.addCue('pop', 0.1);
    const c2 = layer.addCue('pop', 0.2);
    assert.equal(c1.seed, 1);
    assert.equal(c2.seed, 2);
    layer.clear();
    const c3 = layer.addCue('pop', 0.1);
    const c4 = layer.addCue('pop', 0.2);
    assert.equal(c3.seed, 1, 'seeds restart after clear()');
    assert.equal(c4.seed, 2);
  });
});

describe('Odometer — rolling number counter', () => {
  function mockCtx() {
    const drawn = [];
    const ctx = {
      font: '',
      textAlign: 'left',
      textBaseline: 'middle',
      globalAlpha: 1,
      fillStyle: '#fff',
      shadowColor: '',
      shadowBlur: 0,
      save() {},
      restore() {},
      beginPath() {},
      rect() {},
      clip() {},
      fillText(ch, x, y) { drawn.push({ ch, x, y }); },
      measureText(ch) {
        const w = ch === '0' || /\d/.test(ch) ? 30 : 16;
        return { width: w * ch.length, actualBoundingBoxAscent: 40, actualBoundingBoxDescent: 10 };
      },
    };
    return { ctx, drawn };
  }

  it('returns 0 and draws nothing without a canvas ctx (Node-safe)', () => {
    assert.equal(drawOdometer(null, 42, 0, 0), 0);
  });

  it('draws each digit wheel with current + incoming digits', () => {
    const { ctx, drawn } = mockCtx();
    const w = drawOdometer(ctx, 12.0, 100, 50, { minDigits: 3, decimals: 0, size: 50, align: 'left' });
    assert.ok(w > 0);
    const digits = drawn.filter((d) => /\d/.test(d.ch)).map((d) => d.ch);
    // 3 wheels x 2 glyphs each
    assert.equal(digits.length, 6);
    // settled wheels show digit pairs (0,1) (1,2) (2,3)
    assert.equal(digits[0], '0');
    assert.equal(digits[2], '1');
    assert.equal(digits[4], '2');
    assert.equal(digits[5], '3'); // incoming digit after 2
  });

  it('wheels scroll by their fractional rotation', () => {
    const { ctx, drawn } = mockCtx();
    drawOdometer(ctx, 0.55, 0, 0, { minDigits: 1, decimals: 0, size: 50, align: 'left' });
    const glyphs = drawn.filter((d) => /\d/.test(d.ch));
    assert.equal(glyphs[0].ch, '0');
    assert.equal(glyphs[1].ch, '1');
    assert.ok(Math.abs(glyphs[0].y - (0 - 0.55 * 51)) < 1e-6, `scroll offset wrong: ${glyphs[0].y}`);
  });

  it('decimal wheels roll fastest, integer wheel slowest', () => {
    const { ctx, drawn } = mockCtx();
    drawOdometer(ctx, 1.09, 0, 0, { minDigits: 2, decimals: 1, size: 50, align: 'left' });
    const glyphs = drawn.filter((d) => /\d/.test(d.ch));
    // wheels: tens(0), units(1+0.09 frac), tenths(9 frac 0)
    assert.ok(glyphs.length >= 6);
    const unitScroll = Math.abs(glyphs[2].y - 0) / 51;
    const tenthScroll = Math.abs(glyphs[4].y - 0) / 51;
    // 1.09: tenths wheel rotation = 10.9 % 10 = 0.9 -> digit 0 nearly rolled to 1
    assert.ok(Math.abs(tenthScroll - 0.9) < 1e-6, `tenths wheel scroll wrong: ${tenthScroll}`);
    assert.ok(Math.abs(unitScroll - 0.09) < 1e-6, `units wheel scroll wrong: ${unitScroll}`);
  });
});

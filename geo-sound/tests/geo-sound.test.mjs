import test from 'node:test';
import assert from 'node:assert/strict';
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import {
  GeoSoundEngine,
  RapierSoundBridge,
  createSoundTimeline,
  animeVersion,
  createSpring,
  stagger,
  threeAdapter,
  MATERIALS,
  MATERIAL_IDS,
  STYLE_PRESETS,
  NAMED_PRESETS,
  PENTATONIC_SCALES,
  sizeToPitchHz,
  quantizeToScale,
  forceToGain,
  auditBuffer,
  encodeWav,
} from '../dist/index.js';
import { geoSfx, renderClockworkGeoAudio } from '../../clockwork/src/sfx/geoSound.js';

const ALL_INTERACTIONS = [
  'collision',
  'bounce',
  'rolling',
  'friction',
  'breaking',
  'merging',
  'stretching',
  'snapping',
];

function rms(buf) {
  let s = 0;
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
  return Math.sqrt(s / Math.max(1, buf.length));
}

test('7 materials x 8 interactions all synthesize clean 48kHz stereo audio passing acoustic audit', () => {
  assert.equal(MATERIAL_IDS.length, 7);
  const engine = new GeoSoundEngine({
    realtime: false,
    cooldownMs: 0,
    quantizePitch: false,
    maxVoicesPerWindow: 128,
  });

  for (const material of MATERIAL_IDS) {
    assert.ok(MATERIALS[material], `Material ${material} exists`);
    for (const interaction of ALL_INTERACTIONS) {
      const res = engine.trigger({
        interaction,
        material,
        force: 0.78,
        size: 0.42,
        velocity: 2.8,
        slipSpeed: 2.2,
        strain: 1.5,
        time: 0,
      });
      assert.equal(res.played, true, `${material}:${interaction} should play`);
      assert.ok(res.buffer && res.buffer.left.length > 2000, `${material}:${interaction} buffer non-empty`);
      assert.equal(res.buffer.sr, 48000);

      for (let i = 0; i < res.buffer.left.length; i += 47) {
        assert.ok(Number.isFinite(res.buffer.left[i]), 'left sample finite');
        assert.ok(Number.isFinite(res.buffer.right[i]), 'right sample finite');
      }

      const audit = auditBuffer(res.buffer.left, res.buffer.right, 48000);
      assert.equal(audit.pass, true, `${material}:${interaction} failed audit: ${JSON.stringify(audit)}`);
      assert.equal(audit.clip_runs, 0);
    }
  }
});

test('Physical mappings: force -> volume, size -> inverse pitch, and pentatonic quantization', () => {
  assert.ok(forceToGain(0.95) > forceToGain(0.25));
  assert.ok(sizeToPitchHz(0.15) > sizeToPitchHz(1.5));

  const q = quantizeToScale(430, 'majorPentatonic', 'D4');
  // D4 major pentatonic frequencies near 430Hz include D4(293.66), E4(329.63), F#4(369.99), A4(440), B4(493.88)
  assert.ok(Math.abs(q - 440) < 1.0, `Expected 440Hz A4, got ${q}`);

  // All 5 pentatonic scales present
  assert.equal(Object.keys(PENTATONIC_SCALES).length, 5);
});

test('Anti-repetition: cooldown gates rapid duplicate impacts & controlled randomization varies consecutive hits', () => {
  const engine = new GeoSoundEngine({ realtime: false, cooldownMs: 50, seed: 42 });
  const a = engine.trigger({ interaction: 'collision', material: 'wood', id: 'cube1', time: 1.0, force: 0.8 });
  const blocked = engine.trigger({ interaction: 'collision', material: 'wood', id: 'cube1', time: 1.02, force: 0.8 });
  const b = engine.trigger({ interaction: 'collision', material: 'wood', id: 'cube1', time: 1.12, force: 0.8 });

  assert.equal(a.played, true);
  assert.equal(blocked.played, false);
  assert.equal(blocked.reason, 'cooldown');
  assert.equal(b.played, true);
  assert.notEqual(a.seed, b.seed);

  // Explicit identical seed is deterministic
  const e1 = new GeoSoundEngine({ realtime: false, cooldownMs: 0, seed: 99 });
  const e2 = new GeoSoundEngine({ realtime: false, cooldownMs: 0, seed: 99 });
  const r1 = e1.trigger({ interaction: 'snapping', material: 'plastic', time: 0, seed: 777 });
  const r2 = e2.trigger({ interaction: 'snapping', material: 'plastic', time: 0, seed: 777 });
  assert.deepEqual(r1.buffer.left, r2.buffer.left);
});

test('All 4 style presets and 12 named presets work cleanly', () => {
  for (const style of Object.keys(STYLE_PRESETS)) {
    const engine = new GeoSoundEngine({ preset: style, realtime: false, cooldownMs: 0 });
    const res = engine.trigger({ interaction: 'collision', material: 'metal', force: 0.8, size: 0.4, time: 0 });
    assert.equal(res.played, true);
    assert.ok(rms(res.buffer.left) > 0.01);
  }
  assert.ok(Object.keys(NAMED_PRESETS).length >= 12);
  const engine = new GeoSoundEngine({ realtime: false, cooldownMs: 0 });
  for (const name of Object.keys(NAMED_PRESETS)) {
    const res = engine.triggerPreset(name, { time: 0 });
    assert.equal(res.played, true, `Preset ${name} failed`);
  }
});

test('Rapier.js 3D physics drop triggers collisions & bounces -> offline RIFF WAV passes audit', async () => {
  await RAPIER.init();
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const engine = new GeoSoundEngine({ preset: 'musical', realtime: false, seed: 101 });
  const bridge = new RapierSoundBridge(RAPIER, world, engine);

  const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(5, 0.5, 5).setRestitution(0.75), floor);
  bridge.registerBody(floor, { id: 'floor', material: 'stone', size: 2.5 });

  const ball = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(-1.2, 3.0, 0));
  world.createCollider(RAPIER.ColliderDesc.ball(0.35).setRestitution(0.78), ball);
  bridge.registerBody(ball, { id: 'glass_ball', material: 'glass', size: 0.35 });

  for (let f = 0; f < 120; f++) {
    bridge.step(f / 60);
  }

  const events = engine.getTimelineEvents();
  assert.ok(events.length >= 2, `Expected multiple collision/bounce events, got ${events.length}`);
  const out = engine.renderOffline({ duration: 2.5 });
  assert.equal(out.audit.pass, true);
  assert.equal(String.fromCharCode(...out.wav.slice(0, 4)), 'RIFF');
  assert.equal(String.fromCharCode(...out.wav.slice(8, 12)), 'WAVE');
  bridge.dispose();
});

test('Anime.js timeline bridge schedules & renders interactions cleanly', () => {
  const engine = new GeoSoundEngine({ preset: 'satisfying', realtime: false, seed: 55 });
  const tl = createSoundTimeline(engine, { autoplay: false });
  const target = { x: 0 };
  tl.animateWithSound(
    target,
    { x: 100, duration: 300 },
    { interaction: 'stretching', material: 'rubber', size: 0.4, force: 0.8 },
    0
  );
  tl.addGeoSound(350, { interaction: 'snapping', material: 'plastic', size: 0.3, force: 0.85 });

  for (let ms = 0; ms <= 500; ms += 50) tl.seek(ms);
  assert.ok(engine.getTimelineEvents().length >= 2);

  const wav = encodeWav(new Float32Array(2400), new Float32Array(2400), 48000);
  assert.equal(wav.length, 44 + 2400 * 4);
});

test('Anime.js v5 Three.js adapter, createSpring, and 3D staggerWithSound integrate cleanly', () => {
  assert.ok(animeVersion.startsWith('5.'), `Expected animejs v5.x, got ${animeVersion}`);
  assert.ok(threeAdapter, 'threeAdapter should be registered');

  const engine = new GeoSoundEngine({ preset: 'satisfying', realtime: false, cooldownMs: 0, seed: 314 });
  const tl = createSoundTimeline(engine, { autoplay: false });

  // Direct Three.js Mesh animation with v5 Spring easing
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial());
  const spring = createSpring({ bounce: 0.4, duration: 380 });
  tl.animateWithSound(
    mesh,
    { x: 2.5, scale: 1.5, ease: spring },
    { interaction: 'collision', material: 'wood', size: 0.5, force: 0.75 },
    0
  );

  // 2x2x2 3D grid with v5 spatial stagger + deterministic seed + jitter
  const nodes = [];
  for (let z = 0; z < 2; z++) {
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.25), new THREE.MeshStandardMaterial());
        m.position.set(x * 2, y * 2, z * 2);
        nodes.push(m);
      }
    }
  }
  tl.staggerWithSound(
    nodes,
    { y: '+=1.0', duration: 220, ease: 'outQuad' },
    (tgt, i) => ({
      interaction: 'collision',
      material: 'glass',
      size: 0.3,
      force: 0.6,
      position: { x: tgt.position.x, y: tgt.position.y, z: tgt.position.z },
      id: `node-${i}`,
    }),
    { stepMs: 40, grid: [2, 2, 2], from: 'center', jitter: 12, seed: 42 },
    400
  );

  tl.seek(350);
  assert.ok(mesh.position.x > 1.5, `Expected Three.js mesh x > 1.5, got ${mesh.position.x}`);

  const events = tl.getScheduledEvents();
  assert.equal(events.length, 9);
  for (const ev of events.slice(1)) {
    assert.ok(ev.time >= 0.35, `Expected staggered event >= 0.35s, got ${ev.time}`);
  }

  for (const ev of events) engine.trigger(ev);
  const offline = engine.renderOffline({ duration: 1.8 });
  assert.equal(offline.audit.pass, true);
});

test('Clockwork geoSound.js bridge mixes Timeline cues into passing 48kHz WAV', () => {
  const fakeTl = { _t0: 0, _geoSfxCues: [] };
  geoSfx(fakeTl, 'crystal-chime', 0.15);
  geoSfx(fakeTl, { interaction: 'snapping', material: 'wood', size: 0.3, force: 0.8 }, 0.6);
  const mix = renderClockworkGeoAudio(fakeTl, 1.5, { preset: 'satisfying' });
  assert.equal(mix.eventCount, 2);
  assert.equal(mix.audit.pass, true);
});

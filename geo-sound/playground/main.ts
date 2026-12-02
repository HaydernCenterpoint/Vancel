import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  GeoSoundEngine,
  RapierSoundBridge,
  createSoundTimeline,
  type InteractionType,
  type MaterialId,
  type PresetStyle,
  type ScaleName,
} from '../src/index.js';

const MAT_COLORS: Record<MaterialId, { color: number; metalness: number; roughness: number; opacity?: number }> = {
  wood: { color: 0xb98552, metalness: 0.08, roughness: 0.65 },
  metal: { color: 0x9fb4cc, metalness: 0.9, roughness: 0.22 },
  glass: { color: 0x7dd3fc, metalness: 0.15, roughness: 0.08, opacity: 0.62 },
  plastic: { color: 0xf472b6, metalness: 0.12, roughness: 0.35 },
  rubber: { color: 0x34d399, metalness: 0.02, roughness: 0.85 },
  stone: { color: 0x7c838f, metalness: 0.08, roughness: 0.92 },
  cartoon: { color: 0xfacc15, metalness: 0.25, roughness: 0.28 },
};

async function initPlayground() {
  await RAPIER.init();

  const canvas = document.getElementById('three-canvas') as HTMLCanvasElement;
  const wrap = document.getElementById('viewport-wrap') as HTMLDivElement;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08080a);
  scene.fog = new THREE.Fog(0x08080a, 14, 34);

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 100);
  camera.position.set(0, 4.6, 10.5);
  camera.lookAt(0, 1.0, 0);

  const resize = () => {
    const w = wrap.clientWidth || 1280;
    const h = wrap.clientHeight || 720;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  resize();
  window.addEventListener('resize', resize);

  // Studio lighting
  scene.add(new THREE.AmbientLight(0xdbeafe, 0.55));
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.65);
  keyLight.position.set(6, 12, 7);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  scene.add(keyLight);

  const rimLight = new THREE.PointLight(0x7aa2f7, 8, 20);
  rimLight.position.set(-5, 4, -4);
  scene.add(rimLight);

  // Obsidian grid + floor
  const grid = new THREE.GridHelper(22, 22, 0x2b3344, 0x161922);
  scene.add(grid);
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(22, 0.6, 22),
    new THREE.MeshStandardMaterial({ color: 0x0d0f15, roughness: 0.85, metalness: 0.1 })
  );
  floorMesh.position.y = -0.3;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Physics world & GeoSoundEngine
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const engine = new GeoSoundEngine({ preset: 'satisfying', realtime: true });
  const bridge = new RapierSoundBridge(RAPIER, world, engine);

  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.3, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(11, 0.3, 11).setRestitution(0.45).setFriction(0.6), floorBody);
  bridge.registerBody(floorBody, { id: 'floor', material: 'stone', size: 3.0 });

  interface DynamicEntry {
    body: RAPIER.RigidBody;
    mesh: THREE.Mesh;
    material: MaterialId;
    size: number;
  }
  const dynamics: DynamicEntry[] = [];

  // Anime-controlled hero mesh for stretch / snap / merge / break demos
  const heroMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.9, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x34d399, roughness: 0.35, metalness: 0.15 })
  );
  heroMesh.position.set(-3.8, 0.65, 1.5);
  heroMesh.castShadow = true;
  scene.add(heroMesh);

  let selectedMaterial: MaterialId = 'wood';
  let selectedSize = 0.45;
  let objCounter = 0;

  const logEl = document.getElementById('log') as HTMLDivElement;
  const appendLog = (line: string) => {
    const row = document.createElement('div');
    row.textContent = line;
    logEl.prepend(row);
    while (logEl.children.length > 36) logEl.lastChild?.remove();
  };

  function makeThreeMaterial(matId: MaterialId): THREE.MeshStandardMaterial {
    const spec = MAT_COLORS[matId];
    return new THREE.MeshStandardMaterial({
      color: spec.color,
      metalness: spec.metalness,
      roughness: spec.roughness,
      transparent: spec.opacity !== undefined,
      opacity: spec.opacity ?? 1,
    });
  }

  function spawnBody(
    kind: 'sphere' | 'box',
    matId: MaterialId,
    size: number,
    pos: { x: number; y: number; z: number },
    extra: { breakThreshold?: number; linvel?: { x: number; y: number; z: number } } = {}
  ) {
    objCounter += 1;
    const id = `${matId}_${objCounter}`;
    const bodyDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(pos.x, pos.y, pos.z)
      .setCanSleep(true);
    if (extra.linvel) {
      bodyDesc.setLinvel(extra.linvel.x, extra.linvel.y, extra.linvel.z);
    }
    const body = world.createRigidBody(bodyDesc);

    const rest = matId === 'rubber' ? 0.86 : matId === 'cartoon' ? 0.82 : matId === 'glass' ? 0.55 : 0.38;
    const colDesc =
      kind === 'sphere'
        ? RAPIER.ColliderDesc.ball(size).setRestitution(rest).setFriction(0.45)
        : RAPIER.ColliderDesc.cuboid(size, size, size).setRestitution(rest * 0.85).setFriction(0.65);
    world.createCollider(colDesc, body);

    const geo =
      kind === 'sphere'
        ? new THREE.SphereGeometry(size, 28, 20)
        : new THREE.BoxGeometry(size * 2, size * 2, size * 2);
    const mesh = new THREE.Mesh(geo, makeThreeMaterial(matId));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    bridge.registerBody(body, {
      id,
      material: matId,
      size,
      breakThreshold: extra.breakThreshold,
    });
    dynamics.push({ body, mesh, material: matId, size });
  }

  // UI Wiring
  const btnAudio = document.getElementById('btn-audio') as HTMLButtonElement;
  btnAudio.addEventListener('click', async () => {
    await engine.start();
    btnAudio.textContent = 'Audio Active (Tone.js 48kHz)';
    btnAudio.classList.remove('primary');
    btnAudio.classList.add('accent');
    appendLog('[audio] Tone.js AudioContext unlocked');
  });

  document.querySelectorAll('#preset-buttons button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#preset-buttons button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const preset = (btn as HTMLElement).dataset.preset as PresetStyle;
      engine.setPreset(preset);
      appendLog(`[preset] -> ${preset}`);
    });
  });

  document.querySelectorAll('#material-buttons button').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('#material-buttons button').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedMaterial = (btn as HTMLElement).dataset.mat as MaterialId;
      heroMesh.material = makeThreeMaterial(selectedMaterial);
    });
  });

  const selScale = document.getElementById('sel-scale') as HTMLSelectElement;
  const selRoot = document.getElementById('sel-root') as HTMLSelectElement;
  const updateScale = () => engine.setScale(selScale.value as ScaleName, selRoot.value);
  selScale.addEventListener('change', updateScale);
  selRoot.addEventListener('change', updateScale);

  (document.getElementById('chk-quantize') as HTMLInputElement).addEventListener('change', (e) => {
    engine.setQuantize((e.target as HTMLInputElement).checked);
  });

  const rngSize = document.getElementById('rng-size') as HTMLInputElement;
  const lblSize = document.getElementById('lbl-size') as HTMLElement;
  rngSize.addEventListener('input', () => {
    selectedSize = Number(rngSize.value);
    lblSize.textContent = `${selectedSize.toFixed(2)}m`;
  });

  const rngReverb = document.getElementById('rng-reverb') as HTMLInputElement;
  const lblReverb = document.getElementById('lbl-reverb') as HTMLElement;
  rngReverb.addEventListener('input', () => {
    const v = Number(rngReverb.value);
    lblReverb.textContent = v.toFixed(2);
    engine.setReverbWet(v);
  });

  const rngCool = document.getElementById('rng-cool') as HTMLInputElement;
  const lblCool = document.getElementById('lbl-cool') as HTMLElement;
  rngCool.addEventListener('input', () => {
    const v = Number(rngCool.value);
    lblCool.textContent = `${v}ms`;
    engine.setCooldown(v);
  });

  (document.getElementById('chk-spatial') as HTMLInputElement).addEventListener('change', (e) => {
    engine.setSpatial((e.target as HTMLInputElement).checked);
  });
  (document.getElementById('chk-comp') as HTMLInputElement).addEventListener('change', (e) => {
    engine.setCompression((e.target as HTMLInputElement).checked);
  });

  document.getElementById('btn-drop-sphere')?.addEventListener('click', () => {
    const x = (Math.random() - 0.5) * 4.5;
    spawnBody('sphere', selectedMaterial, selectedSize, { x, y: 5.5, z: (Math.random() - 0.5) * 2 });
  });

  document.getElementById('btn-drop-box')?.addEventListener('click', () => {
    const x = (Math.random() - 0.5) * 4.5;
    spawnBody('box', selectedMaterial, selectedSize * 0.85, { x, y: 5.5, z: (Math.random() - 0.5) * 2 });
  });

  document.getElementById('btn-cascade')?.addEventListener('click', () => {
    engine.setPreset('musical');
    const sizes = [0.68, 0.52, 0.42, 0.33, 0.25, 0.19];
    sizes.forEach((sz, idx) => {
      setTimeout(() => {
        spawnBody('sphere', idx % 2 === 0 ? 'wood' : 'glass', sz, {
          x: -2.6 + idx * 1.05,
          y: 5.0 + idx * 0.35,
          z: 0,
        });
      }, idx * 130);
    });
  });

  document.getElementById('btn-clear')?.addEventListener('click', () => {
    for (const d of dynamics) {
      bridge.unregisterBody(d.body);
      world.removeRigidBody(d.body);
      scene.remove(d.mesh);
    }
    dynamics.length = 0;
    engine.clearTimeline();
    appendLog('[scene] cleared bodies & timeline');
  });

  // 8 Interaction buttons (animated via Anime.js for stretch/snap/merge/break)
  document.querySelectorAll('#interaction-buttons button').forEach((btn) => {
    btn.addEventListener('click', async () => {
      await engine.start();
      const interaction = (btn as HTMLElement).dataset.int as InteractionType;

      if (interaction === 'stretching' || interaction === 'snapping' || interaction === 'merging' || interaction === 'breaking') {
        const tl = createSoundTimeline(engine, { autoplay: true });
        if (interaction === 'stretching') {
          tl.animateWithSound(
            heroMesh.scale,
            { x: [1, 1.95, 1], y: [1, 0.55, 1], duration: 380, ease: 'inOutQuad' },
            { interaction: 'stretching', material: selectedMaterial, size: selectedSize, force: 0.78, strain: 1.6, position: heroMesh.position },
            0
          );
        } else if (interaction === 'snapping') {
          tl.animateWithSound(
            heroMesh.rotation,
            { y: [0, Math.PI / 2], duration: 180, ease: 'outBack(2)' },
            { interaction: 'snapping', material: selectedMaterial, size: selectedSize, force: 0.85, position: heroMesh.position },
            0
          );
        } else if (interaction === 'merging') {
          tl.animateWithSound(
            heroMesh.scale,
            { x: [0.6, 1.25, 1], y: [0.6, 1.25, 1], z: [0.6, 1.25, 1], duration: 420, ease: 'outElastic(1, .6)' },
            { interaction: 'merging', material: selectedMaterial, size: selectedSize, force: 0.82, position: heroMesh.position },
            0
          );
        } else {
          tl.animateWithSound(
            heroMesh.rotation,
            { z: [0, 0.35, -0.35, 0], duration: 320, ease: 'outQuad' },
            { interaction: 'breaking', material: selectedMaterial, size: selectedSize, force: 0.92, position: heroMesh.position },
            0
          );
        }
      } else {
        const res = engine.trigger({
          interaction,
          material: selectedMaterial,
          size: selectedSize,
          force: 0.8,
          velocity: 3.0,
          slipSpeed: 2.6,
          position: { x: 0, y: 1.5, z: 0 },
        });
        appendLog(
          `[${interaction}] ${selectedMaterial} ${res.frequencyHz.toFixed(1)}Hz pan=${res.pan.toFixed(2)}`
        );
      }
    });
  });

  // Export Offline WAV
  document.getElementById('btn-export-wav')?.addEventListener('click', () => {
    const events = engine.getTimelineEvents();
    const maxT = events.reduce((m, e) => Math.max(m, e.time), 1.5);
    const out = engine.renderOffline({ duration: Math.min(60, maxT + 1.5) });
    const blob = new Blob([out.wav.buffer as ArrayBuffer], { type: 'audio/wav' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geo-sound-export-${Date.now()}.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    appendLog(`[export] WAV ${out.audit.dur_s}s LUFS=${out.audit.lufs_i} pass=${out.audit.pass}`);
  });

  // Render loop
  const simStart = performance.now();
  function animate() {
    requestAnimationFrame(animate);
    const simTime = (performance.now() - simStart) / 1000;
    bridge.step(simTime);

    for (const d of dynamics) {
      const p = d.body.translation();
      const q = d.body.rotation();
      d.mesh.position.set(p.x, p.y, p.z);
      d.mesh.quaternion.set(q.x, q.y, q.z, q.w);
    }

    renderer.render(scene, camera);
  }
  animate();

  (window as unknown as { __geoPlayground: unknown }).__geoPlayground = {
    ready: true,
    engine,
    spawnBody,
    getBodyCount: () => dynamics.length,
  };
}

void initPlayground();

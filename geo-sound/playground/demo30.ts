import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  GeoSoundEngine,
  RapierSoundBridge,
  createSoundTimeline,
  type MaterialId,
  type PresetStyle,
} from '../src/index.js';

const MAT_LOOK: Record<MaterialId, { color: number; metalness: number; roughness: number; opacity?: number }> = {
  wood: { color: 0xc28a53, metalness: 0.08, roughness: 0.65 },
  metal: { color: 0x9cb4cf, metalness: 0.92, roughness: 0.22 },
  glass: { color: 0x7dd3fc, metalness: 0.16, roughness: 0.08, opacity: 0.62 },
  plastic: { color: 0xf472b6, metalness: 0.12, roughness: 0.35 },
  rubber: { color: 0x34d399, metalness: 0.02, roughness: 0.88 },
  stone: { color: 0x7d8594, metalness: 0.08, roughness: 0.94 },
  cartoon: { color: 0xfacc15, metalness: 0.25, roughness: 0.25 },
};

const ACTS = [
  {
    start: 0,
    end: 6,
    preset: 'satisfying' as PresetStyle,
    title: 'ACT 1 · 7 MATERIALS',
    sub: '7 vật liệu (Wood, Metal, Glass, Plastic, Rubber, Stone, Cartoon) — lực -> âm lượng, kích thước -> cao độ.',
  },
  {
    start: 6,
    end: 12,
    preset: 'musical' as PresetStyle,
    title: 'ACT 2 · PENTATONIC CASCADE',
    sub: 'Lượng tử hóa ngũ cung D Major Pentatonic + Pan 3D trái -> phải.',
  },
  {
    start: 12,
    end: 18,
    preset: 'realistic' as PresetStyle,
    title: 'ACT 3 · ROLLING & FRICTION',
    sub: 'Va chạm liên tục: bi lăn trên rãnh dốc (Rolling) và khối gỗ trượt ma sát (Friction).',
  },
  {
    start: 18,
    end: 24,
    preset: 'satisfying' as PresetStyle,
    title: 'ACT 4 · ANIME.JS + BREAKING',
    sub: 'Anime.js điều khiển Kéo giãn (Stretch), Bắt khớp (Snap), Hợp nhất (Merge) & Vỡ kính (Break).',
  },
  {
    start: 24,
    end: 30,
    preset: 'minimalist' as PresetStyle,
    title: 'ACT 5 · SPATIAL REVERB FINALE',
    sub: 'GeoSound Engine — Âm thanh hình học 48 kHz khớp tuyệt đối cả Realtime & Offline MP4.',
  },
];

async function initDemo30() {
  await RAPIER.init();

  const W = 1920;
  const H = 1080;
  const FPS = 60;
  const DURATION = 30.0;

  const glCanvas = document.getElementById('three-canvas') as HTMLCanvasElement;
  const hudCanvas = document.getElementById('hud-overlay') as HTMLCanvasElement;
  glCanvas.width = W;
  glCanvas.height = H;
  hudCanvas.width = W;
  hudCanvas.height = H;

  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x08080b);
  scene.fog = new THREE.Fog(0x08080b, 16, 40);

  const camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 100);
  camera.position.set(0, 4.8, 12.0);
  camera.lookAt(0, 1.3, 0);

  scene.add(new THREE.AmbientLight(0xdbeafe, 0.6));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.7);
  dirLight.position.set(7, 14, 8);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(1024, 1024);
  scene.add(dirLight);

  const blueLight = new THREE.PointLight(0x7aa2f7, 12, 24);
  blueLight.position.set(-6, 5, -3);
  scene.add(blueLight);

  const amberLight = new THREE.PointLight(0xe5c07b, 9, 22);
  amberLight.position.set(6, 4, 3);
  scene.add(amberLight);

  const grid = new THREE.GridHelper(32, 32, 0x262e3d, 0x13161e);
  scene.add(grid);
  const floorMesh = new THREE.Mesh(
    new THREE.BoxGeometry(32, 0.6, 32),
    new THREE.MeshStandardMaterial({ color: 0x0c0e14, roughness: 0.85, metalness: 0.1 })
  );
  floorMesh.position.y = -0.3;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Physics world (fixed 60Hz timestep)
  const world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
  const engine = new GeoSoundEngine({
    preset: 'satisfying',
    scale: 'majorPentatonic',
    rootNote: 'D4',
    quantizePitch: true,
    realtime: false,
    seed: 2026,
  });
  const bridge = new RapierSoundBridge(RAPIER, world, engine);

  const floorBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.3, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(16, 0.3, 16).setRestitution(0.45).setFriction(0.55), floorBody);
  bridge.registerBody(floorBody, { id: 'floor', material: 'stone', size: 3.0 });

  interface SimObj {
    body: RAPIER.RigidBody;
    mesh: THREE.Mesh;
    bornAt: number;
    dieAt: number;
  }
  const simObjs: SimObj[] = [];

  const makeMat = (matId: MaterialId) => {
    const s = MAT_LOOK[matId];
    return new THREE.MeshStandardMaterial({
      color: s.color,
      metalness: s.metalness,
      roughness: s.roughness,
      transparent: s.opacity !== undefined,
      opacity: s.opacity ?? 1,
    });
  };

  function addDynamic(
    kind: 'sphere' | 'box',
    matId: MaterialId,
    size: number,
    pos: { x: number; y: number; z: number },
    opts: {
      bornAt: number;
      dieAt: number;
      rest?: number;
      fric?: number;
      linvel?: { x: number; y: number; z: number };
      breakThreshold?: number;
      onBreak?: () => void;
    }
  ) {
    const bd = RAPIER.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z);
    if (opts.linvel) bd.setLinvel(opts.linvel.x, opts.linvel.y, opts.linvel.z);
    const body = world.createRigidBody(bd);
    const rest = opts.rest ?? (matId === 'rubber' ? 0.85 : matId === 'cartoon' ? 0.78 : 0.44);
    const fric = opts.fric ?? 0.55;
    const col =
      kind === 'sphere'
        ? RAPIER.ColliderDesc.ball(size).setRestitution(rest).setFriction(fric)
        : RAPIER.ColliderDesc.cuboid(size, size, size).setRestitution(rest).setFriction(fric);
    world.createCollider(col, body);

    const geo =
      kind === 'sphere'
        ? new THREE.SphereGeometry(size, 24, 18)
        : new THREE.BoxGeometry(size * 2, size * 2, size * 2);
    const mesh = new THREE.Mesh(geo, makeMat(matId));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);

    bridge.registerBody(body, {
      id: `${matId}_${simObjs.length}`,
      material: matId,
      size,
      breakThreshold: opts.breakThreshold,
      onBreak: opts.onBreak,
    });
    simObjs.push({ body, mesh, bornAt: opts.bornAt, dieAt: opts.dieAt });
    return { body, mesh };
  }

  function addFixedBar(
    halfExt: { x: number; y: number; z: number },
    pos: { x: number; y: number; z: number },
    rotZ: number,
    matId: MaterialId,
    id: string
  ) {
    const bd = RAPIER.RigidBodyDesc.fixed()
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation({ x: 0, y: 0, z: Math.sin(rotZ / 2), w: Math.cos(rotZ / 2) });
    const body = world.createRigidBody(bd);
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(halfExt.x, halfExt.y, halfExt.z).setRestitution(0.6).setFriction(0.35),
      body
    );
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(halfExt.x * 2, halfExt.y * 2, halfExt.z * 2),
      makeMat(matId)
    );
    mesh.position.set(pos.x, pos.y, pos.z);
    mesh.rotation.z = rotZ;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    scene.add(mesh);
    bridge.registerBody(body, { id, material: matId, size: halfExt.x });
    return mesh;
  }

  // Stepped xylophone bars for Act 2 (x = -4.5 .. 4.5)
  const xyloMeshes: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const x = -3.6 + i * 1.44;
    const y = 1.9 - i * 0.24;
    const m = addFixedBar({ x: 0.62, y: 0.1, z: 0.85 }, { x, y, z: -1.6 }, -0.06, i % 2 === 0 ? 'wood' : 'metal', `xylo_${i}`);
    m.visible = false;
    xyloMeshes.push(m);
  }

  // Inclined ramp for Act 3 (rolling & friction)
  const rampMesh = addFixedBar({ x: 4.8, y: 0.12, z: 1.5 }, { x: 0, y: 1.85, z: 1.8 }, -0.22, 'stone', 'ramp');
  rampMesh.visible = false;

  // Act 4 Anime.js objects (stretch, snap, merge, glass target)
  const stretchMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 1.1), makeMat('rubber'));
  stretchMesh.position.set(-3.2, 0.85, 0);
  stretchMesh.visible = false;
  stretchMesh.castShadow = true;
  scene.add(stretchMesh);

  const snapMesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.65), makeMat('plastic'));
  snapMesh.position.set(-0.9, 1.2, 0);
  snapMesh.visible = false;
  snapMesh.castShadow = true;
  scene.add(snapMesh);

  const mergeA = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), makeMat('glass'));
  const mergeB = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), makeMat('cartoon'));
  mergeA.position.set(0.6, 1.2, 0);
  mergeB.position.set(2.2, 1.2, 0);
  mergeA.visible = false;
  mergeB.visible = false;
  scene.add(mergeA, mergeB);

  const glassCubeMesh = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), makeMat('glass'));
  glassCubeMesh.position.set(3.4, 0.53, 0);
  glassCubeMesh.visible = false;
  scene.add(glassCubeMesh);

  // Shards for breaking glass cube at t = 22.8s
  const shards: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; t0: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const sm = new THREE.Mesh(new THREE.TetrahedronGeometry(0.24), makeMat('glass'));
    sm.visible = false;
    scene.add(sm);
    const ang = (i / 10) * Math.PI * 2;
    shards.push({
      mesh: sm,
      vx: Math.cos(ang) * (2.6 + (i % 3) * 0.9),
      vy: 3.4 + (i % 4) * 0.8,
      vz: Math.sin(ang) * (2.2 + (i % 2) * 1.1),
      t0: 22.85,
    });
  }

  // Deterministic Anime.js timeline for Act 4 (18.0s .. 24.0s)
  const soundTl = createSoundTimeline(engine, { autoplay: false });
  const stretchState = { sx: 1, sy: 1, sz: 1 };
  soundTl.animateWithSound(
    stretchState,
    { sx: 2.1, sy: 0.58, sz: 0.72, duration: 950, ease: 'inOutQuad' },
    { interaction: 'stretching', material: 'rubber', size: 0.42, force: 0.82, strain: 1.8, position: { x: -3.2, y: 0.85, z: 0 } },
    18350
  );
  soundTl.addGeoSound(19450, {
    interaction: 'snapping',
    material: 'plastic',
    size: 0.34,
    force: 0.88,
    position: { x: -0.9, y: 1.2, z: 0 },
  });
  const snapState = { rotY: 0, scale: 1 };
  soundTl.timeline.add(snapState, { rotY: Math.PI, scale: [0.7, 1.15, 1], duration: 360, ease: 'outBack(2)' }, 19450);

  const mergeState = { gap: 0.8, scale: 1 };
  soundTl.timeline.add(mergeState, { gap: 0, scale: 1.35, duration: 750, ease: 'inOutCubic' }, 20450);
  soundTl.addGeoSound(21120, {
    interaction: 'merging',
    material: 'glass',
    secondaryMaterial: 'cartoon',
    size: 0.48,
    force: 0.88,
    position: { x: 1.4, y: 1.2, z: 0 },
  });

  // Hammer drop onto glass cube -> breaking at 22.85s
  const hammerState = { y: 4.5 };
  soundTl.timeline.add(hammerState, { y: 1.15, duration: 420, ease: 'inCubic' }, 22430);
  soundTl.addGeoSound(22850, {
    interaction: 'breaking',
    material: 'glass',
    secondaryMaterial: 'metal',
    size: 0.55,
    force: 0.96,
    position: { x: 3.4, y: 0.65, z: 0 },
  });

  const hammerMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.9, 20), makeMat('metal'));
  hammerMesh.position.set(3.4, 4.5, 0);
  hammerMesh.visible = false;
  scene.add(hammerMesh);

  // Scheduled Rapier spawns by frame
  const spawnsByFrame = new Map<number, () => void>();
  const scheduleAt = (sec: number, fn: () => void) => {
    const f = Math.round(sec * FPS);
    const prev = spawnsByFrame.get(f);
    spawnsByFrame.set(f, prev ? () => { prev(); fn(); } : fn);
  };

  // Act 1 (0..6s): 7 materials drop
  const mats7: MaterialId[] = ['wood', 'metal', 'glass', 'plastic', 'rubber', 'stone', 'cartoon'];
  const sizes7 = [0.58, 0.46, 0.34, 0.42, 0.38, 0.64, 0.32];
  mats7.forEach((m, i) => {
    scheduleAt(0.25 + i * 0.62, () => {
      addDynamic(i % 2 === 0 ? 'sphere' : 'box', m, sizes7[i], {
        x: -3.6 + i * 1.2,
        y: 4.8,
        z: 0,
      }, { bornAt: 0.25 + i * 0.62, dieAt: 5.85 });
    });
  });

  // Act 2 (6..12s): Pentatonic cascade onto xylophone bars
  for (let i = 0; i < 10; i++) {
    const t = 6.2 + i * 0.42;
    scheduleAt(t, () => {
      addDynamic('sphere', i % 2 === 0 ? 'glass' : 'wood', 0.28 + (i % 4) * 0.06, {
        x: -3.5 + (i % 6) * 1.42,
        y: 5.2,
        z: -1.6,
      }, { bornAt: t, dieAt: 12.2, rest: 0.68 });
    });
  }

  // Act 3 (12..18s): Rolling stone/metal ball + friction wood block on ramp
  scheduleAt(12.2, () => {
    addDynamic('sphere', 'metal', 0.48, { x: -3.9, y: 3.6, z: 1.3 }, {
      bornAt: 12.2,
      dieAt: 18.1,
      rest: 0.15,
      fric: 0.4,
      linvel: { x: 1.6, y: 0, z: 0 },
    });
    addDynamic('box', 'wood', 0.44, { x: -3.4, y: 3.4, z: 2.3 }, {
      bornAt: 12.2,
      dieAt: 18.1,
      rest: 0.05,
      fric: 0.22,
      linvel: { x: 2.4, y: 0, z: 0 },
    });
  });

  // Act 5 (24..30s): Minimalist spatial resonant drops
  const act5Mats: MaterialId[] = ['glass', 'metal', 'wood', 'glass'];
  act5Mats.forEach((m, i) => {
    const t = 24.3 + i * 0.72;
    scheduleAt(t, () => {
      addDynamic('sphere', m, 0.30 + i * 0.08, {
        x: -3.0 + i * 2.0,
        y: 5.1,
        z: 0,
      }, { bornAt: t, dieAt: 30.1, rest: 0.55 });
    });
  });

  // Composite output canvas (WebGL 3D + crisp 2D HUD overlay)
  const outCanvas = document.createElement('canvas');
  outCanvas.width = W;
  outCanvas.height = H;
  const octx = outCanvas.getContext('2d')!;
  const hctx = hudCanvas.getContext('2d')!;

  let currentFrame = 0;
  let lastActIdx = -1;

  function drawHud(ctx: CanvasRenderingContext2D, t: number) {
    ctx.clearRect(0, 0, W, H);
    const act = ACTS.find((a) => t >= a.start && t < a.end) ?? ACTS[ACTS.length - 1];

    // Top bar
    ctx.fillStyle = 'rgba(10, 12, 18, 0.78)';
    ctx.fillRect(60, 40, W - 120, 68);
    ctx.strokeStyle = 'rgba(122, 162, 247, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(60, 40, W - 120, 68);

    ctx.fillStyle = '#7aa2f7';
    ctx.font = '700 24px "Segoe UI", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(act.title, 88, 74);

    ctx.fillStyle = '#e5c07b';
    ctx.font = '600 20px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`PRESET: ${act.preset.toUpperCase()} · D MAJOR PENTATONIC`, W / 2, 74);

    const events = engine.getTimelineEvents();
    const lastEv = events[events.length - 1];
    ctx.fillStyle = '#52b788';
    ctx.textAlign = 'right';
    ctx.fillText(
      lastEv
        ? `♪ ${lastEv.event.interaction.toUpperCase()} · ${lastEv.event.material} · ${lastEv.frequencyHz.toFixed(0)}Hz`
        : 'READY · 48KHZ DSP',
      W - 88,
      74
    );

    // Bottom caption + time progress bar
    ctx.fillStyle = 'rgba(8, 8, 12, 0.72)';
    ctx.fillRect(220, H - 126, W - 440, 56);
    ctx.fillStyle = '#f2f3f7';
    ctx.font = '600 24px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(act.sub, W / 2, H - 98);

    // Progress strip
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(60, H - 36, W - 120, 6);
    ctx.fillStyle = '#7aa2f7';
    ctx.fillRect(60, H - 36, ((W - 120) * t) / DURATION, 6);

    // Act 5 Finale overlay
    if (t >= 27.6) {
      const u = Math.min(1, (t - 27.6) / 0.8);
      ctx.save();
      ctx.globalAlpha = u;
      ctx.fillStyle = 'rgba(8, 8, 12, 0.72)';
      ctx.fillRect(W / 2 - 420, H / 2 - 92, 840, 184);
      ctx.strokeStyle = 'rgba(122, 162, 247, 0.45)';
      ctx.strokeRect(W / 2 - 420, H / 2 - 92, 840, 184);

      ctx.fillStyle = '#f2f3f7';
      ctx.font = '700 46px "Segoe UI", system-ui, sans-serif';
      ctx.fillText('GEO-SOUND ENGINE × CLOCKWORK', W / 2, H / 2 - 18);
      ctx.fillStyle = '#7aa2f7';
      ctx.font = '600 20px ui-monospace, Consolas, monospace';
      ctx.fillText('THREE.JS · RAPIER.JS · TONE.JS · COLLISION SYNTH · ZZFX · ANIME.JS', W / 2, H / 2 + 38);
      ctx.restore();
    }
  }

  function stepToFrame(targetFrame: number): string {
    while (currentFrame <= targetFrame) {
      const t = currentFrame / FPS;
      const actIdx = ACTS.findIndex((a) => t >= a.start && t < a.end);
      if (actIdx !== -1 && actIdx !== lastActIdx) {
        lastActIdx = actIdx;
        engine.setPreset(ACTS[actIdx].preset);
      }

      const spawnFn = spawnsByFrame.get(currentFrame);
      if (spawnFn) spawnFn();

      // Cleanup expired Rapier objects between acts
      for (let i = simObjs.length - 1; i >= 0; i--) {
        const obj = simObjs[i];
        if (t > obj.dieAt) {
          bridge.unregisterBody(obj.body);
          world.removeRigidBody(obj.body);
          scene.remove(obj.mesh);
          simObjs.splice(i, 1);
        }
      }

      // Visibility per Act
      xyloMeshes.forEach((m) => (m.visible = t >= 5.9 && t < 12.2));
      rampMesh.visible = t >= 11.9 && t < 18.1;
      const inAct4 = t >= 18.0 && t < 24.0;
      stretchMesh.visible = inAct4;
      snapMesh.visible = inAct4;
      mergeA.visible = inAct4 && t < 21.12;
      mergeB.visible = inAct4;
      glassCubeMesh.visible = inAct4 && t < 22.85;
      hammerMesh.visible = inAct4 && t >= 22.2;

      soundTl.seek(t * 1000);
      bridge.step(t);

      // Update Three.js transforms
      for (const obj of simObjs) {
        const p = obj.body.translation();
        const q = obj.body.rotation();
        obj.mesh.position.set(p.x, p.y, p.z);
        obj.mesh.quaternion.set(q.x, q.y, q.z, q.w);
      }

      if (inAct4) {
        stretchMesh.scale.set(stretchState.sx, stretchState.sy, stretchState.sz);
        snapMesh.rotation.y = snapState.rotY;
        snapMesh.scale.setScalar(snapState.scale);
        mergeA.position.x = 1.4 - mergeState.gap;
        mergeB.position.x = 1.4 + mergeState.gap;
        mergeB.scale.setScalar(mergeState.scale);
        hammerMesh.position.y = hammerState.y;

        shards.forEach((sh) => {
          const dt = t - sh.t0;
          if (dt >= 0) {
            sh.mesh.visible = true;
            sh.mesh.position.set(
              3.4 + sh.vx * dt,
              Math.max(0.2, 0.6 + sh.vy * dt - 4.9 * dt * dt),
              sh.vz * dt
            );
            sh.mesh.rotation.x += 0.14;
            sh.mesh.rotation.y += 0.18;
          } else {
            sh.mesh.visible = false;
          }
        });
      } else {
        shards.forEach((sh) => (sh.mesh.visible = false));
      }

      // Gentle camera orbit
      camera.position.x = Math.sin(t * 0.28) * 1.4;
      camera.position.y = 4.7 + Math.cos(t * 0.22) * 0.35;
      camera.lookAt(0, 1.35, 0);

      currentFrame += 1;
    }

    const tNow = targetFrame / FPS;
    renderer.render(scene, camera);
    drawHud(hctx, tNow);
    octx.clearRect(0, 0, W, H);
    octx.drawImage(glCanvas, 0, 0, W, H);
    octx.drawImage(hudCanvas, 0, 0, W, H);
    return outCanvas.toDataURL('image/jpeg', 0.93);
  }

  (window as unknown as { __geoDemo: unknown }).__geoDemo = {
    ready: true,
    duration: DURATION,
    fps: FPS,
    renderFrame: stepToFrame,
    getEvents: () => engine.getTimelineEvents(),
  };
}

void initDemo30();

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import RAPIER from '@dimforge/rapier3d-compat';
import {
  GeoSoundEngine,
  RapierSoundBridge,
  createSoundTimeline,
  MATERIAL_IDS,
} from '../dist/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

async function main() {
  await RAPIER.init();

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

  // Fixed floor
  const floor = world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
  world.createCollider(RAPIER.ColliderDesc.cuboid(12, 0.5, 12).setRestitution(0.55).setFriction(0.5), floor);
  bridge.registerBody(floor, { id: 'floor', material: 'stone', size: 3.0 });

  // Drop 7 materials sequentially in Rapier 3D
  const drops = MATERIAL_IDS.map((mat, idx) => ({
    at: 0.2 + idx * 0.65,
    mat,
    size: 0.28 + (idx % 4) * 0.12,
    x: -3.0 + idx * 1.0,
    spawned: false,
  }));

  // Anime.js timeline for stretching, snapping, merging, breaking
  const tl = createSoundTimeline(engine, { autoplay: false });
  const boxState = { sx: 1 };
  tl.animateWithSound(
    boxState,
    { sx: 1.9, duration: 400, ease: 'inOutQuad' },
    { interaction: 'stretching', material: 'rubber', size: 0.4, force: 0.8, strain: 1.7, position: { x: -1.5, y: 1, z: 0 } },
    5200
  );
  tl.addGeoSound(5900, { interaction: 'snapping', material: 'plastic', size: 0.3, force: 0.85, position: { x: 0, y: 1, z: 0 } });
  tl.addGeoSound(6500, { interaction: 'merging', material: 'glass', secondaryMaterial: 'cartoon', size: 0.45, force: 0.85, position: { x: 1.2, y: 1, z: 0 } });
  tl.addGeoSound(7300, { interaction: 'breaking', material: 'glass', secondaryMaterial: 'metal', size: 0.55, force: 0.94, position: { x: 2.4, y: 0.8, z: 0 } });

  const fps = 60;
  const duration = 9.0;
  for (let f = 0; f <= duration * fps; f++) {
    const t = f / fps;
    for (const d of drops) {
      if (!d.spawned && t >= d.at) {
        d.spawned = true;
        const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(d.x, 4.2, 0));
        world.createCollider(RAPIER.ColliderDesc.ball(d.size).setRestitution(d.mat === 'rubber' ? 0.86 : 0.48), b);
        bridge.registerBody(b, { id: `drop_${d.mat}`, material: d.mat, size: d.size });
      }
    }
    tl.seek(t * 1000);
    bridge.step(t);
  }

  const out = engine.renderOffline({ duration });
  const outDir = path.join(ROOT, 'out');
  await fs.mkdir(outDir, { recursive: true });
  const wavPath = path.join(outDir, 'geo-sound-demo.wav');
  const auditPath = path.join(outDir, 'geo-sound-demo-audit.json');
  await fs.writeFile(wavPath, out.wav);
  await fs.writeFile(
    auditPath,
    JSON.stringify({ eventCount: out.eventCount, audit: out.audit, events: engine.getTimelineEvents() }, null, 2),
    'utf8'
  );
  console.log(`Generated ${wavPath} (${out.eventCount} events, pass=${out.audit.pass}, peak=${out.audit.peak_dbfs} dBFS, lufs=${out.audit.lufs_i})`);
  if (!out.audit.pass) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

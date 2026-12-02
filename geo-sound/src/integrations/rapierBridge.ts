import type RAPIER from '@dimforge/rapier3d-compat';
import type { GeoSoundEngine } from '../engine.js';
import type { MaterialId, Vec3 } from '../types.js';
import { clamp } from '../scales.js';

export interface PhysicsBodySoundMeta {
  id: string;
  material: MaterialId;
  size: number;
  breakThreshold?: number;
  mergeGroup?: string;
  broken?: boolean;
  merged?: boolean;
  onBreak?: (meta: PhysicsBodySoundMeta, impactSpeed: number, point: Vec3) => void;
  onMerge?: (a: PhysicsBodySoundMeta, b: PhysicsBodySoundMeta, point: Vec3) => void;
}

export class RapierSoundBridge {
  private rapier: typeof RAPIER;
  private world: RAPIER.World;
  private engine: GeoSoundEngine;
  private eventQueue: RAPIER.EventQueue;
  private bodyMeta = new Map<number, PhysicsBodySoundMeta>();
  private colliderToBody = new Map<number, RAPIER.RigidBody>();
  private bounceCounts = new Map<string, number>();

  constructor(
    rapierModule: typeof RAPIER,
    world: RAPIER.World,
    engine: GeoSoundEngine
  ) {
    this.rapier = rapierModule;
    this.world = world;
    this.engine = engine;
    this.eventQueue = new this.rapier.EventQueue(true);
  }

  /**
   * Registers a Rapier RigidBody (and all attached colliders, enabling COLLISION_EVENTS)
   * with material, characteristic size, and optional fracture/merge thresholds.
   */
  registerBody(body: RAPIER.RigidBody, meta: PhysicsBodySoundMeta): void {
    this.bodyMeta.set(body.handle, { ...meta });
    const count = body.numColliders();
    for (let i = 0; i < count; i++) {
      const col = body.collider(i);
      col.setActiveEvents(this.rapier.ActiveEvents.COLLISION_EVENTS);
      this.colliderToBody.set(col.handle, body);
    }
  }

  registerCollider(collider: RAPIER.Collider, body: RAPIER.RigidBody, meta: PhysicsBodySoundMeta): void {
    if (!this.bodyMeta.has(body.handle)) {
      this.bodyMeta.set(body.handle, { ...meta });
    }
    collider.setActiveEvents(this.rapier.ActiveEvents.COLLISION_EVENTS);
    this.colliderToBody.set(collider.handle, body);
  }

  unregisterBody(body: RAPIER.RigidBody): void {
    this.bodyMeta.delete(body.handle);
    const count = body.numColliders();
    for (let i = 0; i < count; i++) {
      this.colliderToBody.delete(body.collider(i).handle);
    }
  }

  /**
   * Advances physics `world.step(eventQueue)` and dispatches collision, bounce,
   * breaking, merging, rolling, and sliding friction audio events automatically.
   */
  step(simTimeSec: number): void {
    this.world.step(this.eventQueue);

    this.eventQueue.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const b1 = this.colliderToBody.get(h1);
      const b2 = this.colliderToBody.get(h2);
      if (!b1 || !b2) return;

      const m1 = this.bodyMeta.get(b1.handle);
      const m2 = this.bodyMeta.get(b2.handle);
      if (!m1 || !m2) return;

      const v1 = b1.linvel();
      const v2 = b2.linvel();
      const relSpeed = Math.hypot(v1.x - v2.x, v1.y - v2.y, v1.z - v2.z);
      if (relSpeed < 0.25) return;

      const p1 = b1.translation();
      const p2 = b2.translation();
      const contactPos: Vec3 = b1.isDynamic()
        ? { x: p1.x, y: p1.y, z: p1.z }
        : { x: p2.x, y: p2.y, z: p2.z };

      const primary = b1.isDynamic() ? m1 : m2;
      const secondary = b1.isDynamic() ? m2 : m1;
      const force = clamp((relSpeed - 0.2) / 11.0, 0.06, 1.0);
      const pairKey = [m1.id, m2.id].sort().join('<->');

      // Check breaking
      if (primary.breakThreshold && !primary.broken && relSpeed >= primary.breakThreshold) {
        primary.broken = true;
        this.engine.trigger({
          interaction: 'breaking',
          material: primary.material,
          secondaryMaterial: secondary.material,
          force: clamp(force * 1.15, 0.45, 1),
          size: primary.size,
          position: contactPos,
          time: simTimeSec,
          pairId: pairKey,
        });
        primary.onBreak?.(primary, relSpeed, contactPos);
        return;
      }

      // Check merging
      if (
        m1.mergeGroup &&
        m1.mergeGroup === m2.mergeGroup &&
        !m1.merged &&
        !m2.merged &&
        relSpeed < 6.5
      ) {
        m1.merged = true;
        m2.merged = true;
        this.engine.trigger({
          interaction: 'merging',
          material: m1.material,
          secondaryMaterial: m2.material,
          force: clamp(force + 0.25, 0.35, 1),
          size: (m1.size + m2.size) * 0.65,
          position: contactPos,
          time: simTimeSec,
          pairId: pairKey,
        });
        m1.onMerge?.(m1, m2, contactPos);
        return;
      }

      const prevCount = this.bounceCounts.get(pairKey) ?? 0;
      this.bounceCounts.set(pairKey, prevCount + 1);
      const interaction = prevCount > 0 && relSpeed < 4.5 ? 'bounce' : 'collision';

      this.engine.trigger({
        interaction,
        material: primary.material,
        secondaryMaterial: secondary.material,
        force,
        size: primary.size,
        velocity: relSpeed,
        position: contactPos,
        time: simTimeSec,
        pairId: pairKey,
      });
    });

    // Continuous rolling & friction detection over active dynamic bodies in contact
    this.bodyMeta.forEach((meta, handle) => {
      const body = this.world.getRigidBody(handle);
      if (!body || !body.isDynamic() || body.isSleeping()) return;
      if (body.numColliders() === 0) return;

      const col = body.collider(0);
      let inContact = false;
      this.world.contactPairsWith(col, () => {
        inContact = true;
      });
      if (!inContact) return;

      const lv = body.linvel();
      const av = body.angvel();
      const linSpeed = Math.hypot(lv.x, lv.z);
      const angSpeed = Math.hypot(av.x, av.y, av.z);
      const pos = body.translation();

      // Rolling when angular spin aligns with steady linear travel
      if (angSpeed > 3.2 && linSpeed > 1.35) {
        this.engine.trigger({
          interaction: 'rolling',
          material: meta.material,
          force: clamp((linSpeed - 1.1) / 14, 0.05, 0.28),
          size: meta.size,
          velocity: linSpeed,
          position: { x: pos.x, y: pos.y, z: pos.z },
          time: simTimeSec,
          id: meta.id,
        });
      } else if (linSpeed > 1.25 && angSpeed < 1.2) {
        // Sliding friction when translating in contact with low spin
        this.engine.trigger({
          interaction: 'friction',
          material: meta.material,
          force: clamp((linSpeed - 1.0) / 12, 0.06, 0.34),
          size: meta.size,
          slipSpeed: linSpeed,
          position: { x: pos.x, y: pos.y, z: pos.z },
          time: simTimeSec,
          id: meta.id,
        });
      }
    });
  }

  dispose(): void {
    this.eventQueue.free();
    this.bodyMeta.clear();
    this.colliderToBody.clear();
  }
}

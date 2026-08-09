/**
 * @file physics.test.ts
 * @description Tests PhysicsSystem gravity accumulation and velocity integration into transforms
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { createEntityManager } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { createPhysicsSystem } from '../../gameplay/systems/physicsSystem';
import { GRAVITY } from '../../core/utils/constants';

describe('PhysicsSystem', () => {
  const mockChunks = {
    get: () => null,
  } as unknown as import('../../world/chunk/chunkManager').ChunkManager;
  const system = createPhysicsSystem(mockChunks);

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
  });

  it('applies gravity to velocity.dy each tick', () => {
    const em = createEntityManager();
    const e = em.create();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });

    const dt = 1 / 60;
    system.update(dt);

    const vel = velocities.get(e) as { dx: number; dy: number; dz: number };
    expect(vel.dy).toBeCloseTo(-GRAVITY * dt, 5);
  });

  it('integrates velocity into position', () => {
    const em = createEntityManager();
    const e = em.create();
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 5, dy: 0, dz: -3 });

    const dt = 0.1;
    system.update(dt);

    const tf = transforms.get(e) as {
      x: number;
      y: number;
      z: number;
      rx: number;
      ry: number;
      rz: number;
    };
    // dx=5 integrated: x += 5 * 0.1 = 0.5
    // But gravity also applied first: dy = -GRAVITY*0.1
    // Then y += dy * 0.1
    expect(tf.x).toBeCloseTo(0.5, 5);
    expect(tf.z).toBeCloseTo(-0.3, 5);
  });

  it('does not affect entities without velocity', () => {
    const em = createEntityManager();
    const e = em.create();
    transforms.set(e, { x: 10, y: 20, z: 30, rx: 0, ry: 0, rz: 0 });

    system.update(1 / 60);

    const tf = transforms.get(e) as {
      x: number;
      y: number;
      z: number;
      rx: number;
      ry: number;
      rz: number;
    };
    expect(tf.x).toBe(10);
    expect(tf.y).toBe(20);
    expect(tf.z).toBe(30);
  });

  it('accumulates gravity over multiple ticks', () => {
    const em = createEntityManager();
    const e = em.create();
    transforms.set(e, { x: 0, y: 100, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });

    const dt = 1 / 60;
    system.update(dt);
    system.update(dt);

    const vel = velocities.get(e) as { dx: number; dy: number; dz: number };
    expect(vel.dy).toBeCloseTo(-GRAVITY * dt * 2, 4);
  });
});

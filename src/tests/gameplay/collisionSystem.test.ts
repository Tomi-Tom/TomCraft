/**
 * Phase 7.A — coverage for src/gameplay/systems/collisionSystem.ts.
 *
 * Pin the gameplay-load-bearing rules:
 *   - sweep into a STONE wall on +X stops the entity at the boundary and
 *     zeroes out vel.dx (other axes untouched).
 *   - sweep through AIR (no chunk loaded / empty chunk) integrates the
 *     full delta on every axis.
 *   - WATER and LEAVES_OAK are NOT solid in the registry, so they must
 *     not block movement. (Note: leaves are registered solid=true but
 *     water/flowing_water/lava are not — we pin BOTH expectations
 *     against the registry so a regression in either direction trips a
 *     test.)
 *   - downward sweep into a STONE floor sets groundedMap=true and snaps
 *     y to floor(prev) + 0.001.
 *   - sliding along a wall (X blocked, Z free) preserves vel.dz — the
 *     entity glides along the edge instead of stopping.
 *   - no transform / no velocity / no collider → no-op (the system
 *     should not throw and should not write to groundedMap for that
 *     entity).
 *   - fallingBlocks tag → the entity is skipped entirely (groundedMap
 *     untouched, position unchanged even when colliding).
 *
 * Builds a real ChunkManager + Chunk so we exercise the same world
 * lookup path the production code uses.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { createEntityManager } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { playerTags } from '../../gameplay/components/playerTag';
import { fallingBlocks } from '../../gameplay/components/fallingBlock';
import { itemDrops } from '../../gameplay/components/itemDrop';
import { mobTags } from '../../gameplay/components/mobTag';
import { inputState } from '../../gameplay/components/inputState';
import { createCollisionSystem, groundedMap } from '../../gameplay/systems/collisionSystem';
import { PLAYER_WIDTH, PLAYER_HEIGHT } from '../../core/utils/constants';

let cm: ChunkManager;
let bus: EventBus;
let system: ReturnType<typeof createCollisionSystem>;

beforeEach(() => {
  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));
  system = createCollisionSystem(cm);

  // Reset all stores so tests are independent.
  transforms.clear();
  velocities.clear();
  colliders.clear();
  playerTags.clear();
  fallingBlocks.clear();
  itemDrops.clear();
  mobTags.clear();
  groundedMap.clear();

  // Reset input state since collisionSystem reads it for crouch logic.
  inputState.crouch = false;
});

function setBlock(x: number, y: number, z: number, b: BlockType): void {
  const chunk = cm.get(0, 0);
  if (!chunk) throw new Error('chunk missing in test setup');
  chunk.setBlock(x, y, z, b);
}

function spawnEntity(x: number, y: number, z: number, vx: number, vy: number, vz: number): number {
  const em = createEntityManager();
  const e = em.create();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: vx, dy: vy, dz: vz });
  colliders.set(e, { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH });
  return e;
}

describe('collisionSystem — solid blocks halt motion', () => {
  it('STONE wall on +X blocks the X delta and zeroes vel.dx', () => {
    // Wall column at x=9, full height covering the entity.
    for (let y = 5; y < 10; y++) setBlock(9, y, 8, BlockType.STONE);
    // Entity at (8.5, 5, 8.5) moving +X by 0.5 (would put right edge at 9.3,
    // straight into the wall cell). Sweep is a single-step check, so the
    // delta has to be small enough that the new position actually overlaps
    // the wall cell rather than tunnelling past it.
    const e = spawnEntity(8.5, 5, 8.5, 5, 0, 0);
    system.update(0.1);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    // X must NOT have penetrated the wall: tf.x reverts to its prev value.
    expect(tf.x).toBeCloseTo(8.5, 5);
    expect(vel.dx).toBe(0);
    // Untouched axes
    expect(tf.z).toBeCloseTo(8.5, 5);
    expect(vel.dz).toBe(0);
  });

  it('downward sweep into STONE floor snaps Y and sets grounded=true', () => {
    setBlock(8, 5, 8, BlockType.STONE);
    // Spawn just above the floor moving down a small amount.
    const e = spawnEntity(8.5, 6.05, 8.5, 0, -5, 0);
    system.update(0.05);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    // Snapped to floor(prev=6.05 + (-5*0.05) = 5.8) + 0.001 = 5.001? no:
    // sweepAxis(axis=1): prev=6.05, new=5.8, overlapsWorld → snap y to
    // floor(prev) + 0.001 = floor(6.05) + 0.001 = 6.001.
    expect(tf.y).toBeCloseTo(6.001, 3);
    expect(vel.dy).toBe(0);
    expect(groundedMap.get(e)).toBe(true);
  });
});

describe('collisionSystem — non-solid blocks let the entity through', () => {
  it('AIR everywhere → entity travels the full delta on every axis', () => {
    const e = spawnEntity(8, 30, 8, 2, 0, -3);
    system.update(0.5);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    expect(tf.x).toBeCloseTo(9, 5);
    expect(tf.z).toBeCloseTo(6.5, 5);
    expect(vel.dx).toBe(2);
    expect(vel.dz).toBe(-3);
  });

  it('WATER does not block movement (registry: solid=false)', () => {
    // Fill a lane of water in front of the entity.
    for (let x = 8; x < 12; x++) setBlock(x, 5, 8, BlockType.WATER);
    const e = spawnEntity(7.5, 5, 8.5, 3, 0, 0);
    system.update(1.0);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    expect(tf.x).toBeCloseTo(10.5, 5);
    expect(vel.dx).toBe(3);
  });

  it('LEAVES_OAK is registered solid → it DOES block (registry pin)', () => {
    // Leaves are listed as solid=true in the registry; we pin that
    // current contract. If leaves ever become non-solid for movement
    // (Minecraft parity), this test should be flipped intentionally.
    for (let y = 5; y < 8; y++) setBlock(9, y, 8, BlockType.LEAVES_OAK);
    const e = spawnEntity(8.5, 5, 8.5, 5, 0, 0);
    system.update(0.1);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    expect(vel.dx).toBe(0);
  });
});

describe('collisionSystem — sliding / glide along edges', () => {
  it('wall on +X with free +Z lane → glide preserves vel.dz', () => {
    // Wall at x=9; +Z direction is wide open. Use small dt so the X
    // step actually overlaps the wall cell.
    for (let y = 5; y < 10; y++) setBlock(9, y, 8, BlockType.STONE);
    const e = spawnEntity(8.5, 5, 8.5, 4, 0, 4);
    system.update(0.1);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    // X axis blocked
    expect(vel.dx).toBe(0);
    expect(tf.x).toBeCloseTo(8.5, 5);
    // Z axis untouched: dz preserved AND tf.z advanced.
    expect(vel.dz).toBe(4);
    expect(tf.z).toBeCloseTo(8.5 + 0.4, 5);
  });
});

describe('collisionSystem — entity filtering (no-op contracts)', () => {
  it('entity without transform is skipped (queryEntities filters it out)', () => {
    const em = createEntityManager();
    const e = em.create();
    // Only velocity + collider, no transform → not in query result.
    velocities.set(e, { dx: 5, dy: 0, dz: 0 });
    colliders.set(e, { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH });

    expect(() => system.update(1 / 60)).not.toThrow();
    expect(groundedMap.has(e)).toBe(false);
  });

  it('entity tagged as fallingBlock is skipped entirely', () => {
    // Wall at +X that WOULD block motion if the system ran for it.
    for (let y = 5; y < 10; y++) setBlock(9, y, 8, BlockType.STONE);
    const e = spawnEntity(8.5, 5, 8.5, 5, 0, 0);
    fallingBlocks.set(e, {
      blockType: BlockType.SAND,
      originX: 8,
      originY: 5,
      originZ: 8,
    });

    system.update(1.0);

    const tf = transforms.get(e);
    const vel = velocities.get(e);
    if (!tf || !vel) throw new Error('components missing');
    // System bypassed: position untouched (physicsSystem would normally
    // integrate, but we don't run it here), velocity untouched, no
    // grounded entry written.
    expect(tf.x).toBe(8.5);
    expect(vel.dx).toBe(5);
    expect(groundedMap.has(e)).toBe(false);
  });
});

describe('collisionSystem — itemDrop ground friction', () => {
  it('itemDrop on the ground gets horizontal velocity damped to 80%', () => {
    setBlock(8, 5, 8, BlockType.STONE);
    const e = spawnEntity(8.5, 6.05, 8.5, 4, -5, -2);
    itemDrops.set(e, {
      blockType: BlockType.STONE,
      count: 1,
      age: 0,
      bobOffset: 0,
    });

    system.update(0.05);

    const vel = velocities.get(e);
    if (!vel) throw new Error('velocity missing');
    // After landing, vel.dy=0 then friction multiplies dx/dz by 0.8.
    expect(groundedMap.get(e)).toBe(true);
    expect(vel.dx).toBeCloseTo(4 * 0.8, 5);
    expect(vel.dz).toBeCloseTo(-2 * 0.8, 5);
    expect(vel.dy).toBe(0);
  });
});

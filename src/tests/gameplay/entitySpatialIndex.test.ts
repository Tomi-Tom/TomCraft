/**
 * @file entitySpatialIndex.test.ts
 * @description Tests mob spatial index rebuilds, radius queries, component filtering and system contract
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  updateSpatialIndex,
  getNearbyEntities,
  createEntitySpatialIndexSystem,
} from '../../gameplay/systems/entitySpatialIndex';
import { transforms, type Transform } from '../../gameplay/components/transform';
import { mobTags } from '../../gameplay/components/mobTag';
import type { MobTag } from '../../gameplay/components/mobTag';
import type { Entity } from '../../core/ecs/entity';

// Default zero rotation transform — only XYZ matters for the spatial index.
function makeTransform(x: number, y: number, z: number): Transform {
  return { x, y, z, rx: 0, ry: 0, rz: 0 };
}

function makeMobTag(overrides: Partial<MobTag> = {}): MobTag {
  return {
    mobType: 'zombie',
    attackCooldown: 0,
    detectionRange: 16,
    attackDamage: 3,
    moveSpeed: 3,
    personality: 'aggressive',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 20,
    packId: 0,
    ...overrides,
  };
}

let nextEntity = 1;
function spawnMob(x: number, y: number, z: number): Entity {
  const id = nextEntity++;
  transforms.set(id, makeTransform(x, y, z));
  mobTags.set(id, makeMobTag());
  return id;
}

describe('entitySpatialIndex', () => {
  beforeEach(() => {
    // Component stores are module singletons — reset between tests so the
    // index has a clean world to rebuild from.
    transforms.clear();
    mobTags.clear();
    nextEntity = 1;
    // Wipe the internal hash too (no entities → empty hash after rebuild).
    updateSpatialIndex();
  });

  it('indexes a mob and finds it via nearby query', () => {
    const id = spawnMob(10, 64, 10);
    updateSpatialIndex();
    expect(getNearbyEntities(10, 10, 16)).toContain(id);
  });

  it('returns empty when no entities are within the queried region', () => {
    spawnMob(500, 64, 500);
    updateSpatialIndex();
    expect(getNearbyEntities(0, 0, 16)).toHaveLength(0);
  });

  it('returns multiple entities in the same cell', () => {
    const a = spawnMob(2, 64, 2);
    const b = spawnMob(5, 64, 7);
    updateSpatialIndex();
    const nearby = getNearbyEntities(0, 0, 16);
    expect(nearby).toContain(a);
    expect(nearby).toContain(b);
  });

  it('isolates entities into separate cells when far apart', () => {
    const near = spawnMob(0, 64, 0);
    const far = spawnMob(200, 64, 200);
    updateSpatialIndex();
    const nearby = getNearbyEntities(0, 0, 8);
    expect(nearby).toContain(near);
    expect(nearby).not.toContain(far);
  });

  it('relocates an entity to a new cell after it moves and the index rebuilds', () => {
    const id = spawnMob(5, 64, 5);
    updateSpatialIndex();
    expect(getNearbyEntities(0, 0, 8)).toContain(id);

    // Move the entity well outside the original cell.
    transforms.set(id, makeTransform(300, 64, 300));
    updateSpatialIndex();

    expect(getNearbyEntities(0, 0, 8)).not.toContain(id);
    expect(getNearbyEntities(300, 300, 8)).toContain(id);
  });

  it('drops entities removed from the world after the next rebuild', () => {
    const id = spawnMob(5, 64, 5);
    updateSpatialIndex();
    expect(getNearbyEntities(0, 0, 16)).toContain(id);

    transforms.remove(id);
    mobTags.remove(id);
    updateSpatialIndex();

    expect(getNearbyEntities(0, 0, 16)).not.toContain(id);
  });

  it('skips entities that have a transform but no mobTag (filtered query)', () => {
    const orphan = nextEntity++;
    transforms.set(orphan, makeTransform(5, 64, 5));
    // intentionally no mobTags entry → not indexed
    updateSpatialIndex();
    expect(getNearbyEntities(0, 0, 16)).not.toContain(orphan);
  });

  it('skips entities with a mobTag but no transform', () => {
    const noPos = nextEntity++;
    mobTags.set(noPos, makeMobTag());
    // intentionally no transform → cannot be located, must not be indexed
    updateSpatialIndex();
    expect(getNearbyEntities(0, 0, 9999)).not.toContain(noPos);
  });

  it('expands the query region as radius grows', () => {
    const id = spawnMob(40, 64, 40);
    updateSpatialIndex();
    // Tight query around origin should miss…
    expect(getNearbyEntities(0, 0, 8)).not.toContain(id);
    // …but a generous radius should pick it up.
    expect(getNearbyEntities(0, 0, 64)).toContain(id);
  });

  it('handles negative coordinates correctly', () => {
    const id = spawnMob(-20, 64, -20);
    updateSpatialIndex();
    expect(getNearbyEntities(-20, -20, 8)).toContain(id);
    expect(getNearbyEntities(100, 100, 8)).not.toContain(id);
  });

  it('createEntitySpatialIndexSystem exposes the expected System contract', () => {
    const system = createEntitySpatialIndexSystem();
    expect(system.name).toBe('entitySpatialIndex');
    expect(typeof system.update).toBe('function');
  });

  it('system.update() rebuilds the index using current ECS state', () => {
    const id = spawnMob(5, 64, 5);
    const system = createEntitySpatialIndexSystem();
    system.update(0.016);
    expect(getNearbyEntities(0, 0, 16)).toContain(id);
  });
});

/**
 * Phase 7.A — coverage for src/gameplay/systems/itemPickupSystem.ts.
 *
 * Pin the gameplay invariants:
 *   - ITEM_PICKUP_DELAY: a freshly spawned drop cannot be picked up
 *     before its `age` exceeds the delay, even if the player is on top
 *   - pickup: when player is within ITEM_PICKUP_DIST AND past the delay,
 *     the item is added to inventory and the entity is despawned (every
 *     component store cleared, world.isAlive = false)
 *   - inventory routing: pickup prefers stacking onto a matching hotbar
 *     slot (slots 27..35) before falling back to main inventory (0..26)
 *   - empty-slot placement: when no stackable slot exists, the item lands
 *     in the first empty hotbar slot (still preferring hotbar over main)
 *   - attract zone: at distances in [ITEM_PICKUP_DIST, ITEM_ATTRACT_DIST)
 *     the system mutates the drop's velocity (or transform) toward the
 *     player without picking it up; outside ITEM_ATTRACT_DIST it does
 *     nothing
 *   - ItemPickedUp event carries the picked-up blockType
 *   - drops despawn after DESPAWN_TIME (300s) even with no player nearby
 *   - `age` and `bobOffset` advance on every tick
 *   - the system is a no-op when there is no player entity
 *
 * The component stores are module-level singletons; we clear them in
 * beforeEach so tests don't leak entities between cases.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { EcsWorld } from '../../core/ecs/world';
import { EventBus } from '../../core/events/eventBus';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { colliders } from '../../gameplay/components/collider';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories, type Inventory } from '../../gameplay/components/inventory';
import { itemDrops } from '../../gameplay/components/itemDrop';
import { createItemPickupSystem } from '../../gameplay/systems/itemPickupSystem';
import {
  ITEM_PICKUP_DELAY,
  ITEM_ATTRACT_DIST,
  ITEM_PICKUP_DIST,
} from '../../gameplay/data/gameplayConstants';
import { BlockType } from '../../world/block/blockType';

const INVENTORY_SIZE = 36;
const HOTBAR_START = 27;
const HOTBAR_END = 36;
const DESPAWN_TIME = 300.0;

function makeEmptyInventory(): Inventory {
  return {
    slots: new Array<Inventory['slots'][number]>(INVENTORY_SIZE).fill(null),
    size: INVENTORY_SIZE,
  };
}

function spawnPlayerAt(world: EcsWorld, x: number, y: number, z: number, inv: Inventory): number {
  const e = world.spawn();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  playerTags.set(e, { creative: false });
  inventories.set(e, inv);
  return e;
}

function spawnDropAt(
  world: EcsWorld,
  x: number,
  y: number,
  z: number,
  blockType: BlockType,
  count: number,
  age = 0,
): number {
  const e = world.spawn();
  transforms.set(e, { x, y, z, rx: 0, ry: 0, rz: 0 });
  itemDrops.set(e, { blockType, count, age, bobOffset: 0 });
  velocities.set(e, { dx: 0, dy: 0, dz: 0 });
  colliders.set(e, { width: 0.25, height: 0.25, depth: 0.25 });
  return e;
}

describe('ItemPickupSystem', () => {
  let world: EcsWorld;
  let bus: EventBus;
  let system: ReturnType<typeof createItemPickupSystem>;

  beforeEach(() => {
    transforms.clear();
    velocities.clear();
    colliders.clear();
    playerTags.clear();
    inventories.clear();
    itemDrops.clear();

    world = new EcsWorld();
    bus = new EventBus();
    system = createItemPickupSystem(world, bus);
  });

  describe('age + bobOffset bookkeeping', () => {
    it('increments age and bobOffset on every tick', () => {
      // No player: only the bookkeeping path runs.
      const e = spawnDropAt(world, 0, 0, 0, BlockType.STONE, 1);
      const dt = 0.1;
      system.update(dt);

      const drop = itemDrops.get(e);
      expect(drop).toBeDefined();
      if (!drop) return;
      expect(drop.age).toBeCloseTo(dt, 6);
      expect(drop.bobOffset).toBeGreaterThan(0);
    });

    it('is a no-op (no throw) when there is no player', () => {
      spawnDropAt(world, 0, 0, 0, BlockType.STONE, 1);
      expect(() => system.update(1.0)).not.toThrow();
    });
  });

  describe('ITEM_PICKUP_DELAY', () => {
    it('does NOT pick up a freshly spawned drop even when player overlaps', () => {
      const inv = makeEmptyInventory();
      spawnPlayerAt(world, 0, 0, 0, inv);
      const drop = spawnDropAt(world, 0, 0.9, 0, BlockType.STONE, 1, 0);

      // dt small enough that age stays under ITEM_PICKUP_DELAY.
      system.update(ITEM_PICKUP_DELAY / 2);

      expect(world.isAlive(drop)).toBe(true);
      expect(inv.slots.every((s) => s === null)).toBe(true);
    });

    it('picks up once age exceeds ITEM_PICKUP_DELAY and player is in range', () => {
      const inv = makeEmptyInventory();
      spawnPlayerAt(world, 0, 0, 0, inv);
      // Pre-age the drop so a single tick crosses the delay threshold.
      const drop = spawnDropAt(world, 0, 0.9, 0, BlockType.STONE, 1, ITEM_PICKUP_DELAY);

      system.update(0.05);

      expect(world.isAlive(drop)).toBe(false);
      expect(transforms.has(drop)).toBe(false);
      expect(itemDrops.has(drop)).toBe(false);
      expect(velocities.has(drop)).toBe(false);
      expect(colliders.has(drop)).toBe(false);
    });
  });

  describe('pickup + inventory routing', () => {
    it('places into the first empty hotbar slot (slot 27) over main inventory', () => {
      const inv = makeEmptyInventory();
      spawnPlayerAt(world, 0, 0, 0, inv);
      spawnDropAt(world, 0, 0.9, 0, BlockType.DIRT, 1, ITEM_PICKUP_DELAY);

      system.update(0.05);

      // Hotbar starts at 27. Main inventory (0..26) must remain empty.
      expect(inv.slots[HOTBAR_START]).toEqual({ type: BlockType.DIRT, count: 1 });
      for (let i = 0; i < HOTBAR_START; i++) expect(inv.slots[i]).toBeNull();
    });

    it('stacks onto a matching hotbar slot rather than allocating a new one', () => {
      const inv = makeEmptyInventory();
      inv.slots[HOTBAR_START] = { type: BlockType.STONE, count: 5 };
      inv.slots[HOTBAR_START + 1] = { type: BlockType.STONE, count: 0 }; // sentinel
      spawnPlayerAt(world, 0, 0, 0, inv);
      spawnDropAt(world, 0, 0.9, 0, BlockType.STONE, 3, ITEM_PICKUP_DELAY);

      system.update(0.05);

      // First matching slot grew by 3; the sentinel slot is untouched.
      const slot = inv.slots[HOTBAR_START];
      expect(slot).not.toBeNull();
      if (!slot) return;
      expect(slot.count).toBe(8);
      const sentinel = inv.slots[HOTBAR_START + 1];
      expect(sentinel).not.toBeNull();
      if (!sentinel) return;
      expect(sentinel.count).toBe(0);
    });

    it('falls back to main inventory when hotbar is full of other items', () => {
      const inv = makeEmptyInventory();
      // Fill hotbar with WOOD_OAK at max stack so neither stack-into nor
      // place-empty can use those slots.
      for (let i = HOTBAR_START; i < HOTBAR_END; i++) {
        inv.slots[i] = { type: BlockType.WOOD_OAK, count: 64 };
      }
      spawnPlayerAt(world, 0, 0, 0, inv);
      spawnDropAt(world, 0, 0.9, 0, BlockType.DIRT, 1, ITEM_PICKUP_DELAY);

      system.update(0.05);

      // Lands in the first main-inventory slot (index 0).
      expect(inv.slots[0]).toEqual({ type: BlockType.DIRT, count: 1 });
      // Hotbar contents are unchanged.
      for (let i = HOTBAR_START; i < HOTBAR_END; i++) {
        const s = inv.slots[i];
        expect(s).not.toBeNull();
        if (!s) return;
        expect(s.type).toBe(BlockType.WOOD_OAK);
        expect(s.count).toBe(64);
      }
    });
  });

  describe('attract vs pickup distance ordering', () => {
    it('ITEM_ATTRACT_DIST is strictly greater than ITEM_PICKUP_DIST', () => {
      // Sanity-check the constants the system relies on.
      expect(ITEM_ATTRACT_DIST).toBeGreaterThan(ITEM_PICKUP_DIST);
    });

    it('within attract zone but outside pickup zone: nudges velocity, no pickup', () => {
      const inv = makeEmptyInventory();
      // Player at origin, drop placed inside the attract ring.
      spawnPlayerAt(world, 0, 0, 0, inv);
      const dropX = (ITEM_PICKUP_DIST + ITEM_ATTRACT_DIST) / 2;
      const drop = spawnDropAt(world, dropX, 0.9, 0, BlockType.STONE, 1, ITEM_PICKUP_DELAY);

      system.update(0.05);

      // Still alive, still not in inventory.
      expect(world.isAlive(drop)).toBe(true);
      expect(inv.slots.every((s) => s === null)).toBe(true);

      // Velocity now points back toward the player (negative dx).
      const vel = velocities.get(drop);
      expect(vel).toBeDefined();
      if (!vel) return;
      expect(vel.dx).toBeLessThan(0);
    });

    it('outside attract zone: drop is left completely alone', () => {
      const inv = makeEmptyInventory();
      spawnPlayerAt(world, 0, 0, 0, inv);
      const farX = ITEM_ATTRACT_DIST * 4;
      const drop = spawnDropAt(world, farX, 0.9, 0, BlockType.STONE, 1, ITEM_PICKUP_DELAY);

      system.update(0.05);

      expect(world.isAlive(drop)).toBe(true);
      const vel = velocities.get(drop);
      expect(vel).toBeDefined();
      if (!vel) return;
      // Velocity untouched: still the (0,0,0) we seeded.
      expect(vel.dx).toBe(0);
      expect(vel.dy).toBe(0);
      expect(vel.dz).toBe(0);
    });
  });

  describe('events', () => {
    it('emits ItemPickedUp with the drop blockType on successful pickup', () => {
      const inv = makeEmptyInventory();
      spawnPlayerAt(world, 0, 0, 0, inv);
      spawnDropAt(world, 0, 0.9, 0, BlockType.DIRT, 2, ITEM_PICKUP_DELAY);

      let received: { blockType: number } | null = null;
      bus.on<{ blockType: number }>('ItemPickedUp', (data) => {
        received = data;
      });

      system.update(0.05);

      expect(received).not.toBeNull();
      // Re-narrow for TS without the non-null assertion.
      const got = received as { blockType: number } | null;
      if (!got) return;
      expect(got.blockType).toBe(BlockType.DIRT);
    });
  });

  describe('despawn after DESPAWN_TIME', () => {
    it('removes a drop that ages past DESPAWN_TIME even with no player nearby', () => {
      const drop = spawnDropAt(world, 0, 0, 0, BlockType.STONE, 1, DESPAWN_TIME);

      // Any positive dt pushes age past DESPAWN_TIME.
      system.update(0.1);

      expect(world.isAlive(drop)).toBe(false);
      expect(itemDrops.has(drop)).toBe(false);
      expect(transforms.has(drop)).toBe(false);
    });
  });
});

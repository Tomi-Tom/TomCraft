/**
 * Phase 7.A — coverage for the small data-only components in
 * src/gameplay/components/. These modules are mostly thin wrappers around
 * `ComponentStore<T>` plus a handful of constants/types. The tests below
 * pin the things that could break silently:
 *   - per-entity isolation in each store (set on A doesn't leak to B),
 *   - get/has/remove semantics agree with the underlying ComponentStore,
 *   - shared module-level singletons are independent from each other,
 *   - constants like IFRAME_DURATION keep their documented value,
 *   - the `inputState` singleton is mutable but starts in a known shape.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { healths, IFRAME_DURATION, type Health } from '../../gameplay/components/health';
import {
  inventories,
  type Inventory,
  type InventorySlot,
} from '../../gameplay/components/inventory';
import { projectiles, type Projectile } from '../../gameplay/components/projectile';
import { velocities, type Velocity } from '../../gameplay/components/velocity';
import { transforms, type Transform } from '../../gameplay/components/transform';
import { colliders, type Collider } from '../../gameplay/components/collider';
import { inputState } from '../../gameplay/components/inputState';
import {
  accessoryTags,
  type AccessoryTag,
  type HatType,
  type HeldItemType,
} from '../../gameplay/components/accessoryTag';
import { itemDrops, type ItemDrop } from '../../gameplay/components/itemDrop';
import { fallingBlocks, type FallingBlock } from '../../gameplay/components/fallingBlock';
import { playerTags, type PlayerTag } from '../../gameplay/components/playerTag';
import {
  mobTags,
  type MobTag,
  type MobType,
  type Personality,
} from '../../gameplay/components/mobTag';
import {
  villagerTags,
  type VillagerTag,
  type Profession,
} from '../../gameplay/components/villagerTag';

describe('gameplay components — store invariants', () => {
  beforeEach(() => {
    healths.clear();
    inventories.clear();
    projectiles.clear();
    velocities.clear();
    transforms.clear();
    colliders.clear();
    accessoryTags.clear();
    itemDrops.clear();
    fallingBlocks.clear();
    playerTags.clear();
    mobTags.clear();
    villagerTags.clear();
  });

  it('health store: set/get/has/remove round-trip and per-entity isolation', () => {
    const a: Health = { current: 20, max: 20 };
    const b: Health = { current: 5, max: 10, iframeCooldown: 0.25 };
    healths.set(1, a);
    healths.set(2, b);

    expect(healths.has(1)).toBe(true);
    expect(healths.has(2)).toBe(true);
    expect(healths.has(3)).toBe(false);
    expect(healths.get(1)).toBe(a);
    expect(healths.get(2)).toBe(b);
    // Mutating one entity's component must not affect the other.
    const got = healths.get(1);
    if (got) got.current = 1;
    expect(healths.get(2)?.current).toBe(5);

    expect(healths.remove(1)).toBe(true);
    expect(healths.has(1)).toBe(false);
    expect(healths.remove(1)).toBe(false);
    expect(healths.get(1)).toBeUndefined();
  });

  it('IFRAME_DURATION is the documented 0.5s value', () => {
    expect(IFRAME_DURATION).toBe(0.5);
    expect(typeof IFRAME_DURATION).toBe('number');
    expect(Number.isFinite(IFRAME_DURATION)).toBe(true);
  });

  it('inventory store: stores nullable slots and preserves slot identity per entity', () => {
    const slot: InventorySlot = { type: 7, count: 64, durability: 100, enchantments: { sharp: 2 } };
    const inv: Inventory = { slots: [slot, null, null], size: 3 };
    inventories.set(10, inv);

    const fetched = inventories.get(10);
    expect(fetched).toBe(inv);
    expect(fetched?.size).toBe(3);
    expect(fetched?.slots.length).toBe(3);
    expect(fetched?.slots[0]).toBe(slot);
    expect(fetched?.slots[1]).toBeNull();

    // A second entity gets its own inventory; clearing one doesn't drop the other.
    inventories.set(11, { slots: [], size: 0 });
    expect(inventories.get(11)?.size).toBe(0);
    inventories.remove(10);
    expect(inventories.has(10)).toBe(false);
    expect(inventories.has(11)).toBe(true);
  });

  it('projectile store: keeps shooter/damage/lifetime independent per entity', () => {
    const p1: Projectile = {
      damage: 4,
      lifetime: 2,
      shooter: 100,
      kind: 'arrow',
      explosionRadius: 0,
      gravity: true,
    };
    const p2: Projectile = {
      damage: 7,
      lifetime: 0.5,
      shooter: 200,
      kind: 'arrow',
      explosionRadius: 0,
      gravity: true,
    };
    projectiles.set(1, p1);
    projectiles.set(2, p2);
    expect(projectiles.get(1)?.shooter).toBe(100);
    expect(projectiles.get(2)?.shooter).toBe(200);
    expect(projectiles.size).toBe(2);
  });

  it('velocity & transform stores: pure structs, no cross-store leakage', () => {
    const v: Velocity = { dx: 1, dy: -2, dz: 3 };
    const t: Transform = { x: 10, y: 64, z: -10, rx: 0, ry: Math.PI, rz: 0 };
    velocities.set(5, v);
    transforms.set(5, t);

    // Same entity id used in two stores must be independent.
    expect(velocities.get(5)).toBe(v);
    expect(transforms.get(5)).toBe(t);

    velocities.remove(5);
    expect(velocities.has(5)).toBe(false);
    // Removal in one store doesn't touch the other.
    expect(transforms.has(5)).toBe(true);
    expect(transforms.get(5)?.ry).toBeCloseTo(Math.PI);
  });

  it('collider store: stores AABB extents verbatim', () => {
    const c: Collider = { width: 0.6, height: 1.8, depth: 0.6 };
    colliders.set(42, c);
    expect(colliders.get(42)).toEqual({ width: 0.6, height: 1.8, depth: 0.6 });
  });

  it('inputState singleton starts neutral and is mutable in-place', () => {
    // Snapshot relevant booleans + numerics before we mutate, so that we can
    // restore them — this object is shared across the whole engine.
    const snapshot = { ...inputState };
    try {
      expect(inputState.forward).toBe(false);
      expect(inputState.backward).toBe(false);
      expect(inputState.left).toBe(false);
      expect(inputState.right).toBe(false);
      expect(inputState.jump).toBe(false);
      expect(inputState.sprint).toBe(false);
      expect(inputState.crouch).toBe(false);
      expect(inputState.attack).toBe(false);
      expect(inputState.thirdPerson).toBe(false);
      expect(inputState.mouseX).toBe(0);
      expect(inputState.mouseY).toBe(0);
      expect(inputState.hotbarSlot).toBe(0);

      inputState.forward = true;
      inputState.mouseX = 12;
      inputState.hotbarSlot = 5;
      expect(inputState.forward).toBe(true);
      expect(inputState.mouseX).toBe(12);
      expect(inputState.hotbarSlot).toBe(5);
    } finally {
      Object.assign(inputState, snapshot);
    }
  });

  it('accessoryTag store: stores nullable hat / heldItem and accepts known enum values', () => {
    const hat: HatType = 'top_hat';
    const held: HeldItemType = 'rusty_sword';
    const tag: AccessoryTag = { hat, heldItem: held };
    accessoryTags.set(1, tag);
    accessoryTags.set(2, { hat: null, heldItem: null });

    expect(accessoryTags.get(1)?.hat).toBe('top_hat');
    expect(accessoryTags.get(1)?.heldItem).toBe('rusty_sword');
    expect(accessoryTags.get(2)?.hat).toBeNull();
    expect(accessoryTags.get(2)?.heldItem).toBeNull();
  });

  it('itemDrop & fallingBlock stores: keep blockType/origin/age fields verbatim', () => {
    const drop: ItemDrop = { blockType: 3, count: 5, age: 0, bobOffset: 1.23 };
    itemDrops.set(1, drop);
    expect(itemDrops.get(1)).toEqual({ blockType: 3, count: 5, age: 0, bobOffset: 1.23 });

    const fb: FallingBlock = { blockType: 12, originX: 100, originY: 64, originZ: -50 };
    fallingBlocks.set(1, fb);
    // Same entity id in two stores stays independent.
    expect(fallingBlocks.get(1)).toEqual({
      blockType: 12,
      originX: 100,
      originY: 64,
      originZ: -50,
    });
    itemDrops.remove(1);
    expect(itemDrops.has(1)).toBe(false);
    expect(fallingBlocks.has(1)).toBe(true);
  });

  it('playerTag store: optional network fields default to undefined', () => {
    const local: PlayerTag = { creative: false };
    const remote: PlayerTag = {
      creative: true,
      isRemote: true,
      peerId: 'peer-xyz',
      displayName: 'Steve',
    };
    playerTags.set(1, local);
    playerTags.set(2, remote);

    expect(playerTags.get(1)?.creative).toBe(false);
    expect(playerTags.get(1)?.isRemote).toBeUndefined();
    expect(playerTags.get(1)?.peerId).toBeUndefined();
    expect(playerTags.get(1)?.displayName).toBeUndefined();

    expect(playerTags.get(2)?.isRemote).toBe(true);
    expect(playerTags.get(2)?.peerId).toBe('peer-xyz');
    expect(playerTags.get(2)?.displayName).toBe('Steve');
  });

  it('mobTag store: preserves all 15 fields including personality + pack/territory data', () => {
    const mobType: MobType = 'zombie';
    const personality: Personality = 'aggressive';
    const tag: MobTag = {
      mobType,
      attackCooldown: 1.2,
      detectionRange: 16,
      attackDamage: 3,
      moveSpeed: 0.25,
      personality,
      retaliating: false,
      isFlying: false,
      variant: 2,
      hunger: 0.5,
      fatigue: 0.1,
      homeX: 100,
      homeZ: -200,
      territoryRadius: 12,
      packId: 7,
    };
    mobTags.set(1, tag);
    const fetched = mobTags.get(1);
    expect(fetched).toEqual(tag);
    // Spot check a couple of the nested numerics that systems read by name.
    expect(fetched?.packId).toBe(7);
    expect(fetched?.personality).toBe('aggressive');
    expect(fetched?.territoryRadius).toBe(12);
  });

  it('villagerTag store: stores profession + work/home coords and grows children', () => {
    const profession: Profession = 'farmer';
    const child: VillagerTag = {
      profession,
      level: 1,
      tradeXp: 0,
      homeX: 0,
      homeZ: 0,
      workX: 5,
      workY: 64,
      workZ: 5,
      hasWorkedToday: false,
      isChild: true,
      growthTimer: 100,
    };
    villagerTags.set(1, child);
    expect(villagerTags.get(1)?.isChild).toBe(true);
    expect(villagerTags.get(1)?.profession).toBe('farmer');

    // "Grow up" by mutating in-place — pins that the store hands back the
    // same reference rather than a defensive copy.
    const ref = villagerTags.get(1);
    if (ref) {
      ref.isChild = false;
      ref.growthTimer = 0;
    }
    expect(villagerTags.get(1)?.isChild).toBe(false);
    expect(villagerTags.get(1)?.growthTimer).toBe(0);
  });

  it('every component store starts empty between tests (beforeEach clear)', () => {
    // This guards against accidentally leaking module-level singletons
    // across the rest of the suite.
    expect(healths.size).toBe(0);
    expect(inventories.size).toBe(0);
    expect(projectiles.size).toBe(0);
    expect(velocities.size).toBe(0);
    expect(transforms.size).toBe(0);
    expect(colliders.size).toBe(0);
    expect(accessoryTags.size).toBe(0);
    expect(itemDrops.size).toBe(0);
    expect(fallingBlocks.size).toBe(0);
    expect(playerTags.size).toBe(0);
    expect(mobTags.size).toBe(0);
    expect(villagerTags.size).toBe(0);
  });
});

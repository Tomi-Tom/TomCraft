/**
 * Phase 7.A — coverage for src/gameplay/systems/durabilitySystem.ts.
 *
 * The system drains a queue of pending durability costs and applies
 * each one to the relevant inventory slot. Tests pin:
 *   - decrement by usage amount
 *   - item breaks (slot -> null) when durability hits 0
 *   - max durability per material tier (wood / stone / iron / gold / diamond)
 *   - no-op for non-tool items, missing inventories, missing slots
 *   - lazy initialisation of `durability` from the tool def
 *   - Unbreaking can prevent decrement (tested deterministically)
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  createDurabilitySystem,
  queueDurabilityCost,
  initSlotDurability,
} from '../../gameplay/systems/durabilitySystem';
import {
  inventories,
  type Inventory,
  type InventorySlot,
} from '../../gameplay/components/inventory';
import { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';

function makeInventory(slots: Array<InventorySlot | null>): Inventory {
  return { slots, size: slots.length };
}

function tool(
  type: number,
  durability?: number,
  enchantments?: Record<string, number>,
): InventorySlot {
  return { type, count: 1, durability, enchantments };
}

describe('durabilitySystem', () => {
  let world: EcsWorld;
  const system = createDurabilitySystem();

  beforeEach(() => {
    inventories.clear();
    world = new EcsWorld();
    // Drain any leftover pending costs from previous tests by ticking once.
    system.update(0);
  });

  afterEach(() => {
    inventories.clear();
  });

  describe('initSlotDurability()', () => {
    it('returns tier-correct max durability per material', () => {
      // Mirrors DURABILITY in toolDefs.ts
      expect(initSlotDurability(BlockType.WOODEN_PICKAXE)).toBe(60);
      expect(initSlotDurability(BlockType.STONE_PICKAXE)).toBe(132);
      expect(initSlotDurability(BlockType.IRON_PICKAXE)).toBe(251);
      expect(initSlotDurability(BlockType.GOLD_PICKAXE)).toBe(33);
      expect(initSlotDurability(BlockType.DIAMOND_PICKAXE)).toBe(1562);
    });

    it('returns the same value across all categories of the same material', () => {
      // Material drives durability, not category.
      const ironMax = 251;
      expect(initSlotDurability(BlockType.IRON_PICKAXE)).toBe(ironMax);
      expect(initSlotDurability(BlockType.IRON_AXE)).toBe(ironMax);
      expect(initSlotDurability(BlockType.IRON_SHOVEL)).toBe(ironMax);
      expect(initSlotDurability(BlockType.IRON_SWORD)).toBe(ironMax);
    });

    it('returns undefined for non-tool items', () => {
      expect(initSlotDurability(BlockType.STONE)).toBeUndefined();
      expect(initSlotDurability(BlockType.DIRT)).toBeUndefined();
    });
  });

  describe('createDurabilitySystem()', () => {
    it('exposes the expected name', () => {
      expect(system.name).toBe('durability');
    });
  });

  describe('queueDurabilityCost / update()', () => {
    it('decrements durability by exactly the queued amount', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.IRON_PICKAXE, 100)]));

      queueDurabilityCost(e, 0, 1);
      system.update(0);

      const slot = inventories.get(e)?.slots[0];
      expect(slot).not.toBeNull();
      expect(slot?.durability).toBe(99);
    });

    it('supports amounts > 1', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.DIAMOND_SWORD, 500)]));

      queueDurabilityCost(e, 0, 7);
      system.update(0);

      expect(inventories.get(e)?.slots[0]?.durability).toBe(493);
    });

    it('initialises durability lazily from tool def when undefined', () => {
      const e = world.spawn();
      // No `durability` field set — system must seed from initSlotDurability.
      inventories.set(e, makeInventory([tool(BlockType.STONE_AXE)]));

      queueDurabilityCost(e, 0, 1);
      system.update(0);

      // stone tier max = 132, minus 1 use
      expect(inventories.get(e)?.slots[0]?.durability).toBe(131);
    });

    it('breaks the tool (slot -> null) when durability hits 0', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.WOODEN_SHOVEL, 1)]));

      queueDurabilityCost(e, 0, 1);
      system.update(0);

      expect(inventories.get(e)?.slots[0]).toBeNull();
    });

    it('breaks the tool when durability would go below 0 (overkill)', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.GOLD_PICKAXE, 2)]));

      queueDurabilityCost(e, 0, 50);
      system.update(0);

      expect(inventories.get(e)?.slots[0]).toBeNull();
    });

    it('processes multiple queued costs across distinct entities in one tick', () => {
      const a = world.spawn();
      const b = world.spawn();
      inventories.set(a, makeInventory([tool(BlockType.IRON_PICKAXE, 10)]));
      inventories.set(b, makeInventory([tool(BlockType.DIAMOND_AXE, 20)]));

      queueDurabilityCost(a, 0, 3);
      queueDurabilityCost(b, 0, 5);
      system.update(0);

      expect(inventories.get(a)?.slots[0]?.durability).toBe(7);
      expect(inventories.get(b)?.slots[0]?.durability).toBe(15);
    });

    it('drains the queue: a second tick is a no-op', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.IRON_SWORD, 50)]));

      queueDurabilityCost(e, 0, 4);
      system.update(0);
      const after1 = inventories.get(e)?.slots[0]?.durability;

      system.update(0);
      const after2 = inventories.get(e)?.slots[0]?.durability;

      expect(after1).toBe(46);
      expect(after2).toBe(46);
    });

    it('is a no-op when the entity has no inventory component', () => {
      const e = world.spawn();
      // Intentionally do NOT register an inventory.

      queueDurabilityCost(e, 0, 1);
      expect(() => system.update(0)).not.toThrow();
    });

    it('is a no-op when the slot is empty', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([null]));

      queueDurabilityCost(e, 0, 1);
      expect(() => system.update(0)).not.toThrow();
      expect(inventories.get(e)?.slots[0]).toBeNull();
    });

    it('is a no-op when the slot holds a non-tool item (e.g. stone block)', () => {
      const e = world.spawn();
      const before: InventorySlot = { type: BlockType.STONE, count: 64 };
      inventories.set(e, makeInventory([before]));

      queueDurabilityCost(e, 0, 1);
      system.update(0);

      const slot = inventories.get(e)?.slots[0];
      expect(slot?.type).toBe(BlockType.STONE);
      expect(slot?.count).toBe(64);
      expect(slot?.durability).toBeUndefined();
    });
  });

  describe('Unbreaking enchantment integration', () => {
    it('Unbreaking can skip a decrement (random > threshold)', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.IRON_PICKAXE, 100, { unbreaking: 3 })]));

      // Math.random() = 0.99 > 1/(3+1)=0.25 => skip decrement
      const spy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
      queueDurabilityCost(e, 0, 1);
      system.update(0);
      spy.mockRestore();

      expect(inventories.get(e)?.slots[0]?.durability).toBe(100);
    });

    it('Unbreaking still allows decrement when random <= threshold', () => {
      const e = world.spawn();
      inventories.set(e, makeInventory([tool(BlockType.IRON_PICKAXE, 100, { unbreaking: 3 })]));

      // Math.random() = 0.1 <= 0.25 => apply decrement
      const spy = vi.spyOn(Math, 'random').mockReturnValue(0.1);
      queueDurabilityCost(e, 0, 1);
      system.update(0);
      spy.mockRestore();

      expect(inventories.get(e)?.slots[0]?.durability).toBe(99);
    });
  });
});

/**
 * Phase 7.A — coverage for src/gameplay/systems/blockInteractionHelpers2.ts.
 *
 * Pin the placement / use-item rules driven by right-click:
 *   - tryPlantSeed: requires a WHEAT_SEEDS slot, requires the clicked block
 *     to be FARMLAND, requires the cell above to be AIR, writes WHEAT_0,
 *     emits 'BlockPlaced', and decrements stack size only in survival.
 *   - tryUseBow: gated by canUseBow (BOW in slot + ARROW in inventory).
 *   - tryEat: gated by canEat (food item + hunger not full) and starts
 *     the eating mechanic on success.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import { hungers } from '../../gameplay/components/hunger';
import { tryPlantSeed, tryUseBow, tryEat } from '../../gameplay/systems/blockInteractionHelpers2';
import { readBlock, writeBlock } from '../../gameplay/systems/blockRaycast';
import { cancelEating, isCurrentlyEating } from '../../gameplay/systems/eatingSystem';
import { cancelBow, isBowCharging } from '../../gameplay/systems/bowSystem';
import type { RayHit } from '../../gameplay/systems/blockRaycast';

const HOTBAR_OFFSET = 27;

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;
let player: number;

function makeHit(x: number, y: number, z: number): RayHit {
  return { x, y, z, nx: 0, ny: 1, nz: 0 };
}

function freshSlots(): Array<{
  type: number;
  count: number;
  enchantments?: Record<string, number>;
} | null> {
  return new Array(36).fill(null);
}

beforeEach(() => {
  transforms.clear();
  playerTags.clear();
  inventories.clear();
  hungers.clear();
  cancelEating();
  cancelBow();

  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));

  world = new EcsWorld();
  player = world.spawn();
  transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  playerTags.set(player, { creative: false });
  inventories.set(player, { slots: freshSlots(), size: 36 });
});

afterEach(() => {
  cancelEating();
  cancelBow();
});

describe('tryPlantSeed', () => {
  it('returns false when entity has no inventory', () => {
    inventories.remove(player);
    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);
    expect(ok).toBe(false);
  });

  it('returns false when hotbar slot does not contain WHEAT_SEEDS', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.STONE, count: 1 };
    writeBlock(8, 5, 8, BlockType.FARMLAND, cm);
    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);
    expect(ok).toBe(false);
    expect(readBlock(8, 6, 8, cm)).toBe(BlockType.AIR);
  });

  it('returns false when clicked block is not FARMLAND', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.WHEAT_SEEDS, count: 4 };
    writeBlock(8, 5, 8, BlockType.DIRT, cm);
    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);
    expect(ok).toBe(false);
    expect(inv.slots[HOTBAR_OFFSET + 0]?.count).toBe(4);
  });

  it('returns false when the cell above farmland is occupied', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.WHEAT_SEEDS, count: 2 };
    writeBlock(8, 5, 8, BlockType.FARMLAND, cm);
    writeBlock(8, 6, 8, BlockType.STONE, cm);
    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);
    expect(ok).toBe(false);
    expect(readBlock(8, 6, 8, cm)).toBe(BlockType.STONE);
  });

  it('plants WHEAT_0, emits BlockPlaced, and decrements seed count in survival', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.WHEAT_SEEDS, count: 3 };
    writeBlock(8, 5, 8, BlockType.FARMLAND, cm);

    const events: Array<{ x: number; y: number; z: number; blockType: number }> = [];
    bus.on<{ x: number; y: number; z: number; blockType: number }>('BlockPlaced', (e) => {
      events.push(e);
    });

    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);

    expect(ok).toBe(true);
    expect(readBlock(8, 6, 8, cm)).toBe(BlockType.WHEAT_0);
    expect(inv.slots[HOTBAR_OFFSET + 0]?.count).toBe(2);
    expect(events).toHaveLength(1);
    expect(events[0]).toEqual({ x: 8, y: 6, z: 8, blockType: BlockType.WHEAT_0 });
  });

  it('clears the slot when last seed is consumed', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.WHEAT_SEEDS, count: 1 };
    writeBlock(8, 5, 8, BlockType.FARMLAND, cm);

    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, false);
    expect(ok).toBe(true);
    expect(inv.slots[HOTBAR_OFFSET + 0]).toBe(null);
  });

  it('does NOT decrement the stack in creative mode', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.WHEAT_SEEDS, count: 1 };
    writeBlock(8, 5, 8, BlockType.FARMLAND, cm);

    const ok = tryPlantSeed(makeHit(8, 5, 8), player, 0, cm, bus, true);
    expect(ok).toBe(true);
    expect(inv.slots[HOTBAR_OFFSET + 0]?.count).toBe(1);
    expect(readBlock(8, 6, 8, cm)).toBe(BlockType.WHEAT_0);
  });
});

describe('tryUseBow', () => {
  it('returns false when player has no bow in slot', () => {
    expect(tryUseBow(player, 0)).toBe(false);
    expect(isBowCharging()).toBe(false);
  });

  it('returns false when player has bow but no arrows', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.BOW, count: 1 };
    expect(tryUseBow(player, 0)).toBe(false);
    expect(isBowCharging()).toBe(false);
  });

  it('starts charging when bow + arrows present', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.BOW, count: 1 };
    inv.slots[1] = { type: BlockType.ARROW, count: 5 };
    expect(tryUseBow(player, 0)).toBe(true);
    expect(isBowCharging()).toBe(true);
  });
});

describe('tryEat', () => {
  function setHunger(food: number): void {
    hungers.set(player, { food, saturation: 0, exhaustion: 0, tickTimer: 0 });
  }

  it('returns false when slot is empty', () => {
    setHunger(5);
    expect(tryEat(player, 0)).toBe(false);
    expect(isCurrentlyEating()).toBe(false);
  });

  it('returns false when item is not food', () => {
    setHunger(5);
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.STONE, count: 1 };
    expect(tryEat(player, 0)).toBe(false);
    expect(isCurrentlyEating()).toBe(false);
  });

  it('returns false when hunger is already full', () => {
    setHunger(20);
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.APPLE, count: 1 };
    expect(tryEat(player, 0)).toBe(false);
    expect(isCurrentlyEating()).toBe(false);
  });

  it('starts eating when food + hunger gap present', () => {
    setHunger(10);
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.BREAD, count: 2 };
    expect(tryEat(player, 0)).toBe(true);
    expect(isCurrentlyEating()).toBe(true);
  });
});

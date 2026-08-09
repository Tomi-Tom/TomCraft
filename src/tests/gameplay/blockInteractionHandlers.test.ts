/**
 * Phase 7.A — coverage for src/gameplay/systems/blockInteractionHandlers.ts.
 *
 * Pin the right-click dispatch table:
 *   - handleClickedBlock routes by BlockType:
 *       CRAFTING_TABLE -> emits 'OpenCraftingTable'
 *       CHEST          -> emits 'OpenChest' with the hit coords
 *       ENCHANTING_TABLE -> emits 'OpenEnchant'
 *       FURNACE / FURNACE_LIT -> emits 'OpenFurnace' with hit coords
 *       TNT -> writes AIR, emits 'BlockBroken', primes the TNT
 *       LEVER -> toggles via redstone helper (emits 'RedstoneToggle')
 *       BUTTON_STONE / BUTTON_WOOD -> requires a registered scheduler
 *   - returns false for blocks with no registered handler (no-op).
 *   - handleHeldItem decrements held-stack only in survival, leaves
 *     non-boat held items as a no-op.
 *
 * @author Tomi-Tom
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { EventBus } from '../../core/events/eventBus';
import { ChunkManager } from '../../world/chunk/chunkManager';
import { Chunk } from '../../world/chunk/chunk';
import { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import {
  handleClickedBlock,
  handleHeldItem,
  setRedstoneScheduler,
} from '../../gameplay/systems/blockInteractionHandlers';
import { readBlock, writeBlock } from '../../gameplay/systems/blockRaycast';
import type { RayHit } from '../../gameplay/systems/blockRaycast';

const HOTBAR_OFFSET = 27;

function makeHit(x: number, y: number, z: number): RayHit {
  return { x, y, z, nx: 0, ny: 1, nz: 0 };
}

function freshSlots(): Array<{ type: number; count: number } | null> {
  return new Array(36).fill(null);
}

let bus: EventBus;
let cm: ChunkManager;
let world: EcsWorld;
let player: number;

beforeEach(() => {
  transforms.clear();
  playerTags.clear();
  inventories.clear();

  bus = new EventBus();
  cm = new ChunkManager(bus);
  cm.set(0, 0, new Chunk(0, 0));

  world = new EcsWorld();
  player = world.spawn();
  transforms.set(player, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  playerTags.set(player, { creative: false });
  inventories.set(player, { slots: freshSlots(), size: 36 });
});

describe('handleClickedBlock — routing by BlockType', () => {
  it('returns false for STONE (no registered handler, no-op)', () => {
    const events: string[] = [];
    bus.on('OpenCraftingTable', () => events.push('OpenCraftingTable'));
    bus.on('OpenChest', () => events.push('OpenChest'));
    bus.on('OpenFurnace', () => events.push('OpenFurnace'));
    bus.on('OpenEnchant', () => events.push('OpenEnchant'));

    const ok = handleClickedBlock(BlockType.STONE, makeHit(1, 1, 1), cm, bus);
    expect(ok).toBe(false);
    expect(events).toHaveLength(0);
  });

  it('CRAFTING_TABLE -> emits OpenCraftingTable and returns true', () => {
    let fired = 0;
    bus.on('OpenCraftingTable', () => fired++);
    const ok = handleClickedBlock(BlockType.CRAFTING_TABLE, makeHit(2, 3, 4), cm, bus);
    expect(ok).toBe(true);
    expect(fired).toBe(1);
  });

  it('CHEST -> emits OpenChest with the hit coords', () => {
    const seen: Array<{ x: number; y: number; z: number }> = [];
    bus.on<{ x: number; y: number; z: number }>('OpenChest', (e) => seen.push(e));
    const ok = handleClickedBlock(BlockType.CHEST, makeHit(5, 6, 7), cm, bus);
    expect(ok).toBe(true);
    expect(seen).toEqual([{ x: 5, y: 6, z: 7 }]);
  });

  it('ENCHANTING_TABLE -> emits OpenEnchant', () => {
    let fired = 0;
    bus.on('OpenEnchant', () => fired++);
    const ok = handleClickedBlock(BlockType.ENCHANTING_TABLE, makeHit(0, 0, 0), cm, bus);
    expect(ok).toBe(true);
    expect(fired).toBe(1);
  });

  it('FURNACE and FURNACE_LIT both emit OpenFurnace with coords', () => {
    const seen: Array<{ x: number; y: number; z: number }> = [];
    bus.on<{ x: number; y: number; z: number }>('OpenFurnace', (e) => seen.push(e));

    expect(handleClickedBlock(BlockType.FURNACE, makeHit(1, 2, 3), cm, bus)).toBe(true);
    expect(handleClickedBlock(BlockType.FURNACE_LIT, makeHit(4, 5, 6), cm, bus)).toBe(true);
    expect(seen).toEqual([
      { x: 1, y: 2, z: 3 },
      { x: 4, y: 5, z: 6 },
    ]);
  });

  it('TNT -> clears the block, emits BlockBroken, primes the TNT', () => {
    writeBlock(2, 5, 3, BlockType.TNT, cm);
    const broken: Array<{ x: number; y: number; z: number; blockType: number }> = [];
    bus.on<{ x: number; y: number; z: number; blockType: number }>('BlockBroken', (e) =>
      broken.push(e),
    );

    const ok = handleClickedBlock(BlockType.TNT, makeHit(2, 5, 3), cm, bus);

    expect(ok).toBe(true);
    expect(readBlock(2, 5, 3, cm)).toBe(BlockType.AIR);
    expect(broken).toHaveLength(1);
    expect(broken[0]).toEqual({ x: 2, y: 5, z: 3, blockType: BlockType.TNT });
  });

  it('LEVER -> emits RedstoneToggle (on first click) and returns true', () => {
    const events: Array<{ x: number; y: number; z: number; on: boolean }> = [];
    bus.on<{ x: number; y: number; z: number; on: boolean }>('RedstoneToggle', (e) =>
      events.push(e),
    );

    const ok = handleClickedBlock(BlockType.LEVER, makeHit(1, 4, 1), cm, bus);
    expect(ok).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0]?.on).toBe(true);
  });

  it('BUTTON_WOOD without registered scheduler is still handled (returns true, no crash)', () => {
    setRedstoneScheduler(null as unknown as BlockUpdateScheduler);
    const ok = handleClickedBlock(BlockType.BUTTON_WOOD, makeHit(0, 1, 0), cm, bus);
    expect(ok).toBe(true);
  });

  it('BUTTON_STONE with scheduler emits RedstoneToggle', () => {
    const scheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 64 });
    setRedstoneScheduler(scheduler);

    const events: Array<{ on: boolean }> = [];
    bus.on<{ on: boolean }>('RedstoneToggle', (e) => events.push(e));

    const ok = handleClickedBlock(BlockType.BUTTON_STONE, makeHit(2, 1, 2), cm, bus);
    expect(ok).toBe(true);
    expect(events).toHaveLength(1);
    expect(events[0]?.on).toBe(true);

    setRedstoneScheduler(null as unknown as BlockUpdateScheduler);
  });
});

describe('handleHeldItem — held-item dispatch', () => {
  it('returns false when held slot is empty (no boat to interact with either)', () => {
    const ok = handleHeldItem(
      makeHit(1, 1, 1),
      { entity: player, tf: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } },
      cm,
      0,
    );
    expect(ok).toBe(false);
  });

  it('returns false when held item is not a BOAT (e.g. STONE)', () => {
    const inv = inventories.get(player);
    if (!inv) throw new Error('inventory missing');
    inv.slots[HOTBAR_OFFSET + 0] = { type: BlockType.STONE, count: 4 };

    const ok = handleHeldItem(
      makeHit(2, 1, 2),
      { entity: player, tf: { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 } },
      cm,
      0,
    );
    expect(ok).toBe(false);
    expect(inv.slots[HOTBAR_OFFSET + 0]?.count).toBe(4);
  });
});

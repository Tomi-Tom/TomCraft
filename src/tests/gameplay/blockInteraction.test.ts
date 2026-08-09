/**
 * @file blockInteraction.test.ts
 * @description Tests block hardness, placeability, tool mining speed with enchants and AABB overlap
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import { transforms } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import {
  blockHardness,
  isPlaceableBlock,
  miningSpeedFor,
  overlapsAABB,
} from '../../gameplay/systems/blockInteractionHelpers';
import { BlockType } from '../../world/block/blockType';
import { EcsWorld } from '../../core/ecs/world';

describe('blockHardness', () => {
  it('returns -1 for AIR', () => {
    expect(blockHardness(BlockType.AIR)).toBe(-1);
  });
  it('returns -1 for BEDROCK (unbreakable)', () => {
    expect(blockHardness(BlockType.BEDROCK)).toBe(-1);
  });
  it('returns -1 for WATER (fluid)', () => {
    expect(blockHardness(BlockType.WATER)).toBe(-1);
  });
  it('returns -1 for FLOWING_WATER (flowing fluid)', () => {
    expect(blockHardness(BlockType.FLOWING_WATER)).toBe(-1);
  });
  it('returns small positive for TALL_GRASS (instant-break)', () => {
    const h = blockHardness(BlockType.TALL_GRASS);
    expect(h).toBeGreaterThan(0);
    expect(h).toBeLessThan(0.5);
  });
  it('returns ~1.0 for STONE', () => {
    expect(blockHardness(BlockType.STONE)).toBeCloseTo(1.0);
  });
  it('returns ~0.5 for DIRT', () => {
    expect(blockHardness(BlockType.DIRT)).toBeCloseTo(0.5);
  });
  it('returns >=50 for OBSIDIAN', () => {
    expect(blockHardness(BlockType.OBSIDIAN)).toBeGreaterThanOrEqual(50);
  });
});

describe('isPlaceableBlock', () => {
  it('returns false for AIR', () => {
    expect(isPlaceableBlock(BlockType.AIR)).toBe(false);
  });
  it('returns true for DIRT', () => {
    expect(isPlaceableBlock(BlockType.DIRT)).toBe(true);
  });
  it('returns true for STONE', () => {
    expect(isPlaceableBlock(BlockType.STONE)).toBe(true);
  });
  it('returns true for PLANKS_OAK', () => {
    expect(isPlaceableBlock(BlockType.PLANKS_OAK)).toBe(true);
  });
  it('returns false for WOODEN_PICKAXE (tool)', () => {
    expect(isPlaceableBlock(BlockType.WOODEN_PICKAXE)).toBe(false);
  });
  it('returns false for DIAMOND_SWORD (tool)', () => {
    expect(isPlaceableBlock(BlockType.DIAMOND_SWORD)).toBe(false);
  });
  it('returns false for RAW_BEEF (food)', () => {
    expect(isPlaceableBlock(BlockType.RAW_BEEF)).toBe(false);
  });
  it('returns false for BREAD (food)', () => {
    expect(isPlaceableBlock(BlockType.BREAD)).toBe(false);
  });
  it('returns false for COAL (material)', () => {
    expect(isPlaceableBlock(BlockType.COAL)).toBe(false);
  });
  it('returns false for STICK (material)', () => {
    expect(isPlaceableBlock(BlockType.STICK)).toBe(false);
  });
  it('returns false for BOAT (non-placeable item)', () => {
    expect(isPlaceableBlock(BlockType.BOAT)).toBe(false);
  });
  it('returns false for ARROW (combat item)', () => {
    expect(isPlaceableBlock(BlockType.ARROW)).toBe(false);
  });
});

describe('miningSpeedFor', () => {
  let world: EcsWorld;

  beforeEach(() => {
    transforms.clear();
    playerTags.clear();
    inventories.clear();
    world = new EcsWorld();
  });

  it('returns 1 when no player entity exists', () => {
    expect(miningSpeedFor(BlockType.STONE, 0)).toBe(1);
  });

  it('returns 1 when player holds no tool', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    inventories.set(p, { slots: new Array(9).fill(null), size: 9 });
    expect(miningSpeedFor(BlockType.STONE, 0)).toBe(1);
  });

  it('returns wood speed (2) with wooden pickaxe on stone', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{ type: number; count: number } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.WOODEN_PICKAXE, count: 1 };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.STONE, 0)).toBe(2);
  });

  it('returns 1 when wrong tool used (shovel on stone)', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{ type: number; count: number } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.WOODEN_SHOVEL, count: 1 };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.STONE, 0)).toBe(1);
  });

  it('iron pickaxe (6) is faster than wooden pickaxe (2) on stone', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{ type: number; count: number } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.IRON_PICKAXE, count: 1 };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.STONE, 0)).toBe(6);
  });

  it('applies efficiency I enchantment (6 * 1.3 = 7.8)', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{
      type: number;
      count: number;
      enchantments?: Record<string, number>;
    } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.IRON_PICKAXE, count: 1, enchantments: { efficiency: 1 } };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.STONE, 0)).toBeCloseTo(7.8);
  });

  it('shovel gives wood speed (2) on dirt', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{ type: number; count: number } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.WOODEN_SHOVEL, count: 1 };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.DIRT, 0)).toBe(2);
  });

  it('axe gives wood speed (2) on oak wood', () => {
    const p = world.spawn();
    transforms.set(p, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
    playerTags.set(p, { creative: false });
    const slots: Array<{ type: number; count: number } | null> = new Array(9).fill(null);
    slots[0] = { type: BlockType.WOODEN_AXE, count: 1 };
    inventories.set(p, { slots, size: 9 });
    expect(miningSpeedFor(BlockType.WOOD_OAK, 0)).toBe(2);
  });
});

describe('overlapsAABB', () => {
  const col = { width: 0.6, height: 1.8 };

  it('returns true when entity centre is inside block', () => {
    expect(overlapsAABB(0, 0, 0, { x: 0.5, y: 0.5, z: 0.5 }, col)).toBe(true);
  });
  it('returns false when entity is far away', () => {
    expect(overlapsAABB(0, 0, 0, { x: 100, y: 100, z: 100 }, col)).toBe(false);
  });
  it('returns false when entity feet are above block top', () => {
    expect(overlapsAABB(0, 0, 0, { x: 0.5, y: 2, z: 0.5 }, col)).toBe(false);
  });
  it('returns false when entity top is below block bottom', () => {
    expect(overlapsAABB(0, 0, 0, { x: 0.5, y: -col.height - 0.01, z: 0.5 }, col)).toBe(false);
  });
});

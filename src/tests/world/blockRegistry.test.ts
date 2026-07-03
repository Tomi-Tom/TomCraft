/**
 * Phase 7.A — coverage for src/world/block/blockRegistry.ts.
 *
 * Single source of truth for block properties: solid/transparent/light
 * level/atlas index. Lookups have safe fallbacks for unregistered ids
 * (matters because BlockType.AIR has no entry, yet code calls these
 * with AIR all the time).
 */

import { describe, it, expect } from 'vitest';
import {
  getBlockDef,
  getLightLevel,
  getAtlasIndex,
  isSolid,
  isTransparent,
  isCrossSprite,
  isFluid,
  isWater,
  isLava,
  isBed,
  isWheatCrop,
  isLeaves,
} from '../../world/block/blockRegistry';
import { BlockType } from '../../world/block/blockType';

describe('lookups for registered blocks', () => {
  it('STONE is solid, opaque, hardness > 0', () => {
    const def = getBlockDef(BlockType.STONE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
  });

  it('GRANITE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.GRANITE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.GRANITE)).toBe(0);
  });

  it('DIORITE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.DIORITE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.DIORITE)).toBe(0);
  });

  it('ANDESITE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.ANDESITE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.ANDESITE)).toBe(0);
  });

  it('REDSTONE_ORE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.REDSTONE_ORE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.REDSTONE_ORE)).toBe(0);
  });

  it('LAPIS_ORE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.LAPIS_ORE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.LAPIS_ORE)).toBe(0);
  });

  it('EMERALD_ORE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.EMERALD_ORE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.EMERALD_ORE)).toBe(0);
  });

  it('IRON_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.IRON_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.IRON_BLOCK)).toBe(0);
  });

  it('GOLD_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.GOLD_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.GOLD_BLOCK)).toBe(0);
  });

  it('DIAMOND_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.DIAMOND_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.DIAMOND_BLOCK)).toBe(0);
  });

  it('EMERALD_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.EMERALD_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.EMERALD_BLOCK)).toBe(0);
  });

  it('REDSTONE_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.REDSTONE_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.REDSTONE_BLOCK)).toBe(0);
  });

  it('LAPIS_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.LAPIS_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.LAPIS_BLOCK)).toBe(0);
  });

  it('COAL_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.COAL_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.COAL_BLOCK)).toBe(0);
  });

  it('NETHERITE_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.NETHERITE_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.NETHERITE_BLOCK)).toBe(0);
  });

  it('WHITE_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.WHITE_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.WHITE_CONCRETE)).toBe(0);
  });

  it('RED_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.RED_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.RED_CONCRETE)).toBe(0);
  });

  it('BLUE_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.BLUE_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.BLUE_CONCRETE)).toBe(0);
  });

  it('GREEN_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.GREEN_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.GREEN_CONCRETE)).toBe(0);
  });

  it('YELLOW_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.YELLOW_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.YELLOW_CONCRETE)).toBe(0);
  });

  it('BLACK_CONCRETE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.BLACK_CONCRETE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.BLACK_CONCRETE)).toBe(0);
  });

  it('BRICKS is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.BRICKS);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.BRICKS)).toBe(0);
  });

  it('CRACKED_STONE_BRICKS is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.CRACKED_STONE_BRICKS);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.CRACKED_STONE_BRICKS)).toBe(0);
  });

  it('CHISELED_STONE_BRICKS is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.CHISELED_STONE_BRICKS);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.CHISELED_STONE_BRICKS)).toBe(0);
  });

  it('NETHER_BRICKS is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.NETHER_BRICKS);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.NETHER_BRICKS)).toBe(0);
  });

  it('RED_NETHER_BRICKS is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.RED_NETHER_BRICKS);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.RED_NETHER_BRICKS)).toBe(0);
  });

  it('NETHERRACK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.NETHERRACK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.NETHERRACK)).toBe(0);
  });

  it('END_STONE is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.END_STONE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.END_STONE)).toBe(0);
  });

  it('PURPUR_BLOCK is solid, opaque, non-cross, hardness > 0', () => {
    const def = getBlockDef(BlockType.PURPUR_BLOCK);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.PURPUR_BLOCK)).toBe(0);
  });

  it('LANTERN is solid + transparent + emits light 14', () => {
    expect(isSolid(BlockType.LANTERN)).toBe(true);
    expect(isTransparent(BlockType.LANTERN)).toBe(true);
    expect(getLightLevel(BlockType.LANTERN)).toBe(14);
  });

  it('TALL_GRASS is non-solid + cross-sprite + zero hardness', () => {
    const def = getBlockDef(BlockType.TALL_GRASS);
    expect(def?.solid).toBe(false);
    expect(def?.crossSprite).toBe(true);
    expect(def?.hardness).toBe(0);
  });

  it('GLASS is solid but transparent', () => {
    expect(isSolid(BlockType.GLASS)).toBe(true);
    expect(isTransparent(BlockType.GLASS)).toBe(true);
  });

  it('FLOWING_WATER reuses the WATER atlas index', () => {
    expect(getAtlasIndex(BlockType.FLOWING_WATER)).toBe(getAtlasIndex(BlockType.WATER));
  });
});

describe('safe defaults for unregistered ids (notably AIR)', () => {
  it('AIR has no def — getBlockDef returns undefined', () => {
    expect(getBlockDef(BlockType.AIR)).toBeUndefined();
  });

  it('AIR queries fall back: not solid, transparent, no light, atlas 0', () => {
    expect(isSolid(BlockType.AIR)).toBe(false);
    expect(isTransparent(BlockType.AIR)).toBe(true);
    expect(isCrossSprite(BlockType.AIR)).toBe(false);
    expect(getLightLevel(BlockType.AIR)).toBe(0);
    expect(getAtlasIndex(BlockType.AIR)).toBe(0);
  });
});

describe('isFluid / isWater / isLava', () => {
  it('water source + flowing both count as water and as fluid', () => {
    expect(isWater(BlockType.WATER)).toBe(true);
    expect(isWater(BlockType.FLOWING_WATER)).toBe(true);
    expect(isFluid(BlockType.WATER)).toBe(true);
    expect(isFluid(BlockType.FLOWING_WATER)).toBe(true);
  });

  it('lava source + flowing both count as lava and as fluid', () => {
    expect(isLava(BlockType.LAVA)).toBe(true);
    expect(isLava(BlockType.FLOWING_LAVA)).toBe(true);
    expect(isFluid(BlockType.LAVA)).toBe(true);
    expect(isFluid(BlockType.FLOWING_LAVA)).toBe(true);
  });

  it('water is not lava and vice versa', () => {
    expect(isWater(BlockType.LAVA)).toBe(false);
    expect(isLava(BlockType.WATER)).toBe(false);
  });

  it('non-fluid blocks return false from all three', () => {
    expect(isFluid(BlockType.STONE)).toBe(false);
    expect(isWater(BlockType.STONE)).toBe(false);
    expect(isLava(BlockType.STONE)).toBe(false);
  });
});

describe('special-case predicates', () => {
  it('isBed matches both halves', () => {
    expect(isBed(BlockType.BED_HEAD)).toBe(true);
    expect(isBed(BlockType.BED_FOOT)).toBe(true);
    expect(isBed(BlockType.STONE)).toBe(false);
  });

  it('isWheatCrop covers WHEAT_0..WHEAT_7 inclusive only', () => {
    for (let s = 0; s <= 7; s++) {
      expect(isWheatCrop(BlockType.WHEAT_0 + s)).toBe(true);
    }
    expect(isWheatCrop(BlockType.WHEAT_0 - 1)).toBe(false);
    expect(isWheatCrop(BlockType.WHEAT_7 + 1)).toBe(false);
    expect(isWheatCrop(BlockType.STONE)).toBe(false);
  });

  it('isLeaves matches all three wood variants', () => {
    expect(isLeaves(BlockType.LEAVES_OAK)).toBe(true);
    expect(isLeaves(BlockType.LEAVES_BIRCH)).toBe(true);
    expect(isLeaves(BlockType.LEAVES_SPRUCE)).toBe(true);
    expect(isLeaves(BlockType.WOOD_OAK)).toBe(false);
  });
});

describe('redstone block defs registered alongside vanilla', () => {
  it('REDSTONE_LAMP_ON is registered and emits light 15', () => {
    expect(getBlockDef(BlockType.REDSTONE_LAMP_ON)).toBeDefined();
    expect(getLightLevel(BlockType.REDSTONE_LAMP_ON)).toBe(15);
  });

  it('REDSTONE_TORCH emits a half-strength signal (7)', () => {
    expect(getLightLevel(BlockType.REDSTONE_TORCH)).toBe(7);
  });

  it('PISTON is solid + opaque, PISTON_HEAD is solid + transparent', () => {
    expect(isSolid(BlockType.PISTON)).toBe(true);
    expect(isTransparent(BlockType.PISTON)).toBe(false);
    expect(isSolid(BlockType.PISTON_HEAD)).toBe(true);
    expect(isTransparent(BlockType.PISTON_HEAD)).toBe(true);
  });
});

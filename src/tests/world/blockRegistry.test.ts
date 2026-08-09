/**
 * Phase 7.A — coverage for src/world/block/blockRegistry.ts.
 *
 * Single source of truth for block properties: solid/transparent/light
 * level/atlas index. Lookups have safe fallbacks for unregistered ids
 * (matters because BlockType.AIR has no entry, yet code calls these
 * with AIR all the time).
 *
 * @author Tomi-Tom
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

// Roadmap blocks: standard opaque, non-cross cubes with a positive mining
// hardness and no light emission. Parametrized to stay compact as the roster grows.
const STANDARD_OPAQUE_CUBES: readonly BlockType[] = [
  BlockType.GRANITE,
  BlockType.DIORITE,
  BlockType.ANDESITE,
  BlockType.REDSTONE_ORE,
  BlockType.LAPIS_ORE,
  BlockType.EMERALD_ORE,
  BlockType.IRON_BLOCK,
  BlockType.GOLD_BLOCK,
  BlockType.DIAMOND_BLOCK,
  BlockType.EMERALD_BLOCK,
  BlockType.REDSTONE_BLOCK,
  BlockType.LAPIS_BLOCK,
  BlockType.COAL_BLOCK,
  BlockType.NETHERITE_BLOCK,
  BlockType.WHITE_CONCRETE,
  BlockType.RED_CONCRETE,
  BlockType.BLUE_CONCRETE,
  BlockType.GREEN_CONCRETE,
  BlockType.YELLOW_CONCRETE,
  BlockType.BLACK_CONCRETE,
  BlockType.BRICKS,
  BlockType.CRACKED_STONE_BRICKS,
  BlockType.CHISELED_STONE_BRICKS,
  BlockType.NETHER_BRICKS,
  BlockType.RED_NETHER_BRICKS,
  BlockType.NETHERRACK,
  BlockType.END_STONE,
  BlockType.PURPUR_BLOCK,
  BlockType.WHITE_TERRACOTTA,
  BlockType.ORANGE_TERRACOTTA,
  BlockType.PINK_TERRACOTTA,
  BlockType.RED_WOOL,
  BlockType.BLUE_WOOL,
  BlockType.GREEN_WOOL,
  BlockType.YELLOW_WOOL,
  BlockType.BLACK_WOOL,
  BlockType.PINK_WOOL,
  BlockType.CYAN_WOOL,
  BlockType.NETHER_QUARTZ_ORE,
  BlockType.QUARTZ_BLOCK,
  BlockType.PACKED_ICE,
  BlockType.BLUE_ICE,
  BlockType.HONEYCOMB_BLOCK,
  BlockType.SOUL_SAND,
  BlockType.SOUL_SOIL,
  // ── Simple blocks wave (issues #45,#47,#49,#51,#67,#69,#83,#27) ──
  BlockType.WOOD_JUNGLE,
  BlockType.WOOD_ACACIA,
  BlockType.WOOD_DARK_OAK,
  BlockType.WOOD_MANGROVE,
  BlockType.PLANKS_JUNGLE,
  BlockType.PLANKS_CHERRY,
  BlockType.COPPER_ORE,
  BlockType.SMOOTH_SANDSTONE,
  // ── Natural & construction blocks wave (issues #147,#175,#193,#213,#215,#217,#219,#245,#233,#235,#237,#239) ──
  BlockType.WHITE_WOOL,
  BlockType.WHITE_CONCRETE_POWDER,
  BlockType.CRYING_OBSIDIAN,
  BlockType.CALCITE,
  BlockType.TUFF,
  BlockType.AMETHYST_BLOCK,
  BlockType.AMETHYST_GEODE,
  BlockType.PEAT,
  BlockType.PUMPKIN,
  BlockType.CARVED_PUMPKIN,
  BlockType.MELON,
  BlockType.BEEHIVE,
  // ── Block wave 4: copper, deepslate, mycelium, cherry, bamboo (issues #15,#53,#55,#97,#99,#101,#103,#109,#125,#127,#129) ──
  BlockType.COPPER_BLOCK,
  BlockType.OXIDIZED_COPPER,
  BlockType.WAXED_COPPER,
  BlockType.CUT_COPPER,
  BlockType.ANCIENT_DEBRIS,
  BlockType.DEEPSLATE_IRON_ORE,
  BlockType.DEEPSLATE_GOLD_ORE,
  BlockType.DEEPSLATE_DIAMOND_ORE,
  BlockType.MYCELIUM,
  BlockType.CHERRY_WOOD,
  BlockType.BAMBOO,
];

describe('roadmap standard opaque cube blocks', () => {
  it.each(STANDARD_OPAQUE_CUBES)('%s is solid, opaque, non-cross, hardness > 0, no light', (bt) => {
    const def = getBlockDef(bt);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(bt)).toBe(0);
  });
});

// Transparent cubes from the simple-blocks wave (leaves + glasses): solid,
// transparent, non-cross, positive hardness, no light.
const TRANSPARENT_BLOCKS: readonly BlockType[] = [
  BlockType.LEAVES_CHERRY,
  BlockType.TINTED_GLASS,
  BlockType.GLASS_PANE,
  BlockType.WHITE_STAINED_GLASS,
  BlockType.RED_STAINED_GLASS,
  BlockType.BLUE_STAINED_GLASS,
  BlockType.GREEN_STAINED_GLASS,
  BlockType.BLACK_STAINED_GLASS,
];

describe('roadmap transparent cube blocks', () => {
  it.each(TRANSPARENT_BLOCKS)(
    '%s is solid, transparent, non-cross, hardness > 0, no light',
    (bt) => {
      const def = getBlockDef(bt);
      expect(def).toBeDefined();
      if (!def) return;
      expect(def.solid).toBe(true);
      expect(def.transparent).toBe(true);
      expect(def.crossSprite).toBe(false);
      expect(def.hardness).toBeGreaterThan(0);
      expect(getLightLevel(bt)).toBe(0);
    },
  );
});

// Light-emitting blocks (issues #197,#199,#311,#313,#315,#317 + bonus).
// Each entry pairs the BlockType with its expected lightLevel (1-15).
const LIGHT_BLOCKS: readonly [BlockType, number][] = [
  [BlockType.GLOWSTONE, 15],
  [BlockType.MAGMA_BLOCK, 3],
  [BlockType.SOUL_LANTERN, 15],
  [BlockType.CAMPFIRE, 15],
  [BlockType.SOUL_CAMPFIRE, 10],
  [BlockType.CANDLE, 3],
  [BlockType.SEA_LANTERN, 15],
  [BlockType.SHROOMLIGHT, 15],
];

describe('light-emitting blocks', () => {
  it.each(LIGHT_BLOCKS)('%s emits the expected light level', (bt, expected) => {
    expect(getLightLevel(bt)).toBe(expected);
  });

  it.each(LIGHT_BLOCKS)('%s is a registered solid opaque cube with positive hardness', (bt) => {
    const def = getBlockDef(bt);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(def.lightLevel).toBeGreaterThan(0);
  });
});

// Special-case blocks from the natural & construction wave: non-solid,
// transparent (powder snow falls through; cobweb is a cross-sprite).
describe('natural wave special blocks (issues #229,#243)', () => {
  it('POWDER_SNOW is non-solid + transparent + positive hardness + no light', () => {
    const def = getBlockDef(BlockType.POWDER_SNOW);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(false);
    expect(def.transparent).toBe(true);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.POWDER_SNOW)).toBe(0);
  });

  it('COBWEB is non-solid + transparent + cross-sprite + positive hardness', () => {
    const def = getBlockDef(BlockType.COBWEB);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(false);
    expect(def.transparent).toBe(true);
    expect(def.crossSprite).toBe(true);
    expect(def.hardness).toBeGreaterThan(0);
    expect(getLightLevel(BlockType.COBWEB)).toBe(0);
  });
});

// Block wave 4 special cases (issues #57,#59): SCARLET is a cross-sprite plant
// (non-solid, transparent); BIOTORCHE is an opaque cube with zero hardness.
describe('block wave 4 special blocks (issues #57,#59)', () => {
  it('SCARLET is non-solid + transparent + cross-sprite + soft + no light', () => {
    const def = getBlockDef(BlockType.SCARLET);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(false);
    expect(def.transparent).toBe(true);
    expect(def.crossSprite).toBe(true);
    expect(def.hardness).toBeLessThanOrEqual(1);
    expect(getLightLevel(BlockType.SCARLET)).toBe(0);
  });

  it('BIOTORCHE is solid + opaque + non-cross + zero hardness + no light', () => {
    const def = getBlockDef(BlockType.BIOTORCHE);
    expect(def).toBeDefined();
    if (!def) return;
    expect(def.solid).toBe(true);
    expect(def.transparent).toBe(false);
    expect(def.crossSprite).toBe(false);
    expect(def.hardness).toBe(0);
    expect(getLightLevel(BlockType.BIOTORCHE)).toBe(0);
  });
});

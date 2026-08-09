/**
 * @file blockRegistry.ts
 * @description Block definition registry and the flat lookup tables the
 * mesher reads.
 *
 * `isSolid`/`isTransparent`/`isCrossSprite` sit in the hottest loop of the
 * engine: ambient-occlusion sampling calls them a few hundred thousand times
 * per chunk mesh. Backing them with `Map.get` made meshing dominated by hash
 * lookups, so every flag is mirrored into a typed array indexed by block id.
 * The mirror is written by `register()`, so it cannot drift from the map.
 *
 * @author Tomi-Tom
 */

import { BlockType } from './blockType';
import { REDSTONE_BLOCK_DEFS } from './redstoneBlockDefs';

export interface BlockDef {
  id: BlockType;
  solid: boolean;
  transparent: boolean;
  crossSprite: boolean;
  hardness: number;
  atlasIndex: number; // cell index in the texture atlas (matches BLOCK_ORDER)
  lightLevel: number; // 0 = no light, 1-15 scale (like Minecraft)
}

const registry = new Map<BlockType, BlockDef>();

/**
 * Size of the flat lookup tables: one slot per possible block id.
 *
 * Derived from the enum so adding a block never silently overflows the tables
 * (a hand-written constant would have to be bumped by hand, and nothing would
 * fail loudly if it were not).
 */
const TABLE_SIZE =
  Object.values(BlockType).reduce<number>(
    (max, v) => (typeof v === 'number' && v > max ? v : max),
    0,
  ) + 1;

const SOLID = new Uint8Array(TABLE_SIZE);
const TRANSPARENT = new Uint8Array(TABLE_SIZE);
const CROSS_SPRITE = new Uint8Array(TABLE_SIZE);
const LIGHT_LEVEL = new Uint8Array(TABLE_SIZE);

// Unregistered ids read as transparent, matching the previous `?? true`.
TRANSPARENT.fill(1);

function register(
  id: BlockType,
  solid: boolean,
  transparent: boolean,
  crossSprite: boolean,
  hardness: number,
  atlasIndex: number,
  lightLevel = 0,
): void {
  registry.set(id, { id, solid, transparent, crossSprite, hardness, atlasIndex, lightLevel });
  SOLID[id] = solid ? 1 : 0;
  TRANSPARENT[id] = transparent ? 1 : 0;
  CROSS_SPRITE[id] = crossSprite ? 1 : 0;
  LIGHT_LEVEL[id] = lightLevel;
}

export function getLightLevel(id: BlockType): number {
  return LIGHT_LEVEL[id] ?? 0;
}
export function getBlockDef(id: BlockType): BlockDef | undefined {
  return registry.get(id);
}
export function isSolid(id: BlockType): boolean {
  return SOLID[id] === 1;
}
export function isTransparent(id: BlockType): boolean {
  return TRANSPARENT[id] !== 0;
}
export function isCrossSprite(id: BlockType): boolean {
  return CROSS_SPRITE[id] === 1;
}
export function getAtlasIndex(id: BlockType): number {
  return registry.get(id)?.atlasIndex ?? 0;
}
export function isFluid(id: BlockType): boolean {
  return (
    id === BlockType.WATER ||
    id === BlockType.LAVA ||
    id === BlockType.FLOWING_WATER ||
    id === BlockType.FLOWING_LAVA
  );
}

/** True when the block is a water type (source or flowing). */
export function isWater(id: BlockType): boolean {
  return id === BlockType.WATER || id === BlockType.FLOWING_WATER;
}

/** True when the block is a lava type (source or flowing). */
export function isLava(id: BlockType): boolean {
  return id === BlockType.LAVA || id === BlockType.FLOWING_LAVA;
}

/** True when the block is a bed part. */
export function isBed(id: BlockType): boolean {
  return id === BlockType.BED_HEAD || id === BlockType.BED_FOOT;
}

/** True when the block is a wheat crop stage. */
export function isWheatCrop(id: BlockType): boolean {
  return id >= BlockType.WHEAT_0 && id <= BlockType.WHEAT_7;
}

/** True when the block is a leaf type. */
export function isLeaves(id: BlockType): boolean {
  return (
    id === BlockType.LEAVES_OAK ||
    id === BlockType.LEAVES_BIRCH ||
    id === BlockType.LEAVES_SPRUCE ||
    id === BlockType.LEAVES_CHERRY
  );
}

// Atlas cell indices must match BLOCK_ORDER in textureAtlas.ts
register(BlockType.GRASS, true, false, false, 0.6, 0);
register(BlockType.DIRT, true, false, false, 0.5, 1);
register(BlockType.STONE, true, false, false, 1.0, 2);
register(BlockType.SAND, true, false, false, 0.5, 3);
register(BlockType.WATER, false, true, false, -1, 4);
register(BlockType.WOOD_OAK, true, false, false, 1.2, 5);
register(BlockType.LEAVES_OAK, true, true, false, 0.2, 6);
register(BlockType.BEDROCK, true, false, false, -1, 7);
register(BlockType.COBBLESTONE, true, false, false, 1.2, 8);
register(BlockType.GRAVEL, true, false, false, 0.6, 9);
register(BlockType.COAL_ORE, true, false, false, 1.8, 10);
register(BlockType.IRON_ORE, true, false, false, 1.8, 11);
register(BlockType.SNOW_GRASS, true, false, false, 0.6, 12);
register(BlockType.WOOD_BIRCH, true, false, false, 1.2, 13);
register(BlockType.LEAVES_BIRCH, true, true, false, 0.2, 14);
register(BlockType.WOOD_SPRUCE, true, false, false, 1.2, 15);
register(BlockType.LEAVES_SPRUCE, true, true, false, 0.2, 16);
register(BlockType.PODZOL, true, false, false, 0.5, 17);
register(BlockType.CACTUS, true, true, false, 0.4, 18);
register(BlockType.RED_SAND, true, false, false, 0.5, 19);
register(BlockType.PLANKS_OAK, true, false, false, 1.2, 20);
register(BlockType.GLASS, true, true, false, 0.3, 21);
register(BlockType.SANDSTONE, true, false, false, 0.8, 22);
register(BlockType.STONE_BRICKS, true, false, false, 1.0, 23);
register(BlockType.CRAFTING_TABLE, true, false, false, 2.5, 24);
register(BlockType.GOLD_ORE, true, false, false, 1.8, 25);
register(BlockType.DIAMOND_ORE, true, false, false, 1.8, 26);
register(BlockType.TALL_GRASS, false, true, true, 0.0, 27);
register(BlockType.FLOWER_RED, false, true, true, 0.0, 28);
register(BlockType.DANDELION, false, true, true, 0.0, 29);
register(BlockType.FERN, false, true, true, 0.0, 30);
register(BlockType.POPPY, false, true, true, 0.0, 31);
register(BlockType.SNOW, true, false, false, 0.2, 12);
register(BlockType.ICE, true, true, false, 0.5, 21);
register(BlockType.CLAY, true, false, false, 0.6, 1);
register(BlockType.OBSIDIAN, true, false, false, 50, 2);
register(BlockType.TERRACOTTA, true, false, false, 1.25, 19);
register(BlockType.FLOWER_YELLOW, false, true, true, 0.0, 29);
register(BlockType.SNOW_BLOCK, true, false, false, 0.2, 32);
register(BlockType.MOSSY_STONE_BRICKS, true, false, false, 1.0, 33);
register(BlockType.PLANKS_SPRUCE, true, false, false, 1.2, 34);
register(BlockType.PLANKS_BIRCH, true, false, false, 1.2, 35);
register(BlockType.FENCE, true, true, false, 2.0, 36);
register(BlockType.LADDER, false, true, false, 0.4, 37);
register(BlockType.LANTERN, true, true, false, 0.3, 38, 14);
register(BlockType.WOOL, true, false, false, 0.8, 39);
register(BlockType.RED_SANDSTONE, true, false, false, 0.8, 40);
register(BlockType.FARMLAND, true, false, false, 0.6, 41);
register(BlockType.LAVA, false, true, false, -1, 42, 15);
register(BlockType.FLOWING_WATER, false, true, false, -1, 4); // reuse water atlas
register(BlockType.FLOWING_LAVA, false, true, false, -1, 42, 15); // reuse lava atlas
register(BlockType.TORCH, false, true, false, 0.0, 49, 14);
register(BlockType.CHEST, true, false, false, 2.5, 50);
register(BlockType.FURNACE, true, false, false, 3.5, 51);
register(BlockType.FURNACE_LIT, true, false, false, 3.5, 52, 13);
register(BlockType.BED_HEAD, true, true, false, 0.2, 53);
register(BlockType.BED_FOOT, true, true, false, 0.2, 54);
register(BlockType.SLAB_OAK, true, true, false, 1.2, 55);
register(BlockType.SLAB_STONE, true, true, false, 1.0, 56);
register(BlockType.SLAB_COBBLE, true, true, false, 1.2, 57);
register(BlockType.STAIRS_OAK, true, true, false, 1.2, 58);
register(BlockType.STAIRS_STONE, true, true, false, 1.0, 59);
register(BlockType.STAIRS_COBBLE, true, true, false, 1.2, 60);
register(BlockType.SPAWNER, true, true, false, 5.0, 61);
register(BlockType.ENCHANTING_TABLE, true, false, false, 5.0, 26);
register(BlockType.TNT, true, false, false, 0, 62);
register(BlockType.GRANITE, true, false, false, 1.5, 2);
register(BlockType.DIORITE, true, false, false, 1.5, 2);
register(BlockType.ANDESITE, true, false, false, 1.5, 2);
register(BlockType.REDSTONE_ORE, true, false, false, 3, 2);
register(BlockType.LAPIS_ORE, true, false, false, 3, 2);
register(BlockType.EMERALD_ORE, true, false, false, 3, 2);
register(BlockType.IRON_BLOCK, true, false, false, 5, 2);
register(BlockType.GOLD_BLOCK, true, false, false, 5, 2);
register(BlockType.DIAMOND_BLOCK, true, false, false, 5, 2);
register(BlockType.EMERALD_BLOCK, true, false, false, 5, 2);
register(BlockType.REDSTONE_BLOCK, true, false, false, 5, 2);
register(BlockType.LAPIS_BLOCK, true, false, false, 3, 2);
register(BlockType.COAL_BLOCK, true, false, false, 5, 2);
register(BlockType.NETHERITE_BLOCK, true, false, false, 50, 2);
register(BlockType.WHITE_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.RED_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.BLUE_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.GREEN_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.YELLOW_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.BLACK_CONCRETE, true, false, false, 1.8, 2);
register(BlockType.BRICKS, true, false, false, 2, 2);
register(BlockType.CRACKED_STONE_BRICKS, true, false, false, 1.5, 2);
register(BlockType.CHISELED_STONE_BRICKS, true, false, false, 1.5, 2);
register(BlockType.NETHER_BRICKS, true, false, false, 2, 2);
register(BlockType.RED_NETHER_BRICKS, true, false, false, 2, 2);
register(BlockType.NETHERRACK, true, false, false, 0.4, 2);
register(BlockType.END_STONE, true, false, false, 3, 2);
register(BlockType.PURPUR_BLOCK, true, false, false, 1.5, 2);
register(BlockType.WHITE_TERRACOTTA, true, false, false, 1.25, 2);
register(BlockType.ORANGE_TERRACOTTA, true, false, false, 1.25, 2);
register(BlockType.PINK_TERRACOTTA, true, false, false, 1.25, 2);
register(BlockType.RED_WOOL, true, false, false, 0.8, 2);
register(BlockType.BLUE_WOOL, true, false, false, 0.8, 2);
register(BlockType.GREEN_WOOL, true, false, false, 0.8, 2);
register(BlockType.YELLOW_WOOL, true, false, false, 0.8, 2);
register(BlockType.BLACK_WOOL, true, false, false, 0.8, 2);
register(BlockType.PINK_WOOL, true, false, false, 0.8, 2);
register(BlockType.CYAN_WOOL, true, false, false, 0.8, 2);
register(BlockType.NETHER_QUARTZ_ORE, true, false, false, 3, 2);
register(BlockType.QUARTZ_BLOCK, true, false, false, 0.8, 2);
register(BlockType.PACKED_ICE, true, false, false, 0.5, 2);
register(BlockType.BLUE_ICE, true, false, false, 2.8, 2);
register(BlockType.HONEYCOMB_BLOCK, true, false, false, 0.6, 2);
register(BlockType.SOUL_SAND, true, false, false, 0.5, 2);
register(BlockType.SOUL_SOIL, true, false, false, 0.5, 2);
// Portal frame: non-solid, transparent, emits dim light. Indestructible
// (-1 hardness). Reuses the obsidian atlas slot for now; a dedicated portal
// texture will be wired in a follow-up.
register(BlockType.PORTAL, false, true, false, -1, 18, 11);
// ── End dimension blocks (P3-1) ──
// Reuses existing atlas slots (END_STONE=2, PORTAL=18) until dedicated
// textures ship; the goal here is valid, compilable, non-crashing blocks.
register(BlockType.END_PORTAL_FRAME, true, false, false, 3, 2, 0);
register(BlockType.END_PORTAL, false, true, false, -1, 18, 15);
register(BlockType.DRAGON_EGG, false, true, false, 3, 2, 0);
register(BlockType.END_CRYSTAL, false, true, false, 1, 2, 14);
for (let i = 0; i < 8; i++) register(BlockType.WHEAT_0 + i, false, true, true, 0.0, 27);
register(BlockType.SIGN, false, true, false, 1.0, 63);
for (const def of REDSTONE_BLOCK_DEFS)
  register(def[0], def[1], def[2], def[3], def[4], def[5], def[6]);
// ── Simple blocks wave (issues #27,#45,#47,#49,#51,#67,#69,#77,#83,#133-#145) ──
register(BlockType.WOOD_JUNGLE, true, false, false, 1.2, 2);
register(BlockType.WOOD_ACACIA, true, false, false, 1.2, 2);
register(BlockType.WOOD_DARK_OAK, true, false, false, 1.2, 2);
register(BlockType.WOOD_MANGROVE, true, false, false, 1.2, 2);
register(BlockType.PLANKS_JUNGLE, true, false, false, 1.0, 2);
register(BlockType.PLANKS_CHERRY, true, false, false, 1.0, 2);
register(BlockType.LEAVES_CHERRY, true, true, false, 0.2, 2);
register(BlockType.COPPER_ORE, true, false, false, 1.8, 2);
register(BlockType.SMOOTH_SANDSTONE, true, false, false, 0.8, 2);
register(BlockType.TINTED_GLASS, true, true, false, 0.3, 2);
register(BlockType.GLASS_PANE, true, true, false, 0.3, 2);
register(BlockType.WHITE_STAINED_GLASS, true, true, false, 0.3, 2);
register(BlockType.RED_STAINED_GLASS, true, true, false, 0.3, 2);
register(BlockType.BLUE_STAINED_GLASS, true, true, false, 0.3, 2);
register(BlockType.GREEN_STAINED_GLASS, true, true, false, 0.3, 2);
register(BlockType.BLACK_STAINED_GLASS, true, true, false, 0.3, 2);
// ── Light-emitting blocks (issues #197,#199,#311,#313,#315,#317) ──
// solid opaque cubes with lightLevel > 0. atlasIndex=2 placeholder.
register(BlockType.GLOWSTONE, true, false, false, 0.3, 2, 15);
register(BlockType.MAGMA_BLOCK, true, false, false, 0.5, 2, 3);
register(BlockType.SOUL_LANTERN, true, false, false, 3.5, 2, 15);
register(BlockType.CAMPFIRE, true, false, false, 2, 2, 15);
register(BlockType.SOUL_CAMPFIRE, true, false, false, 2, 2, 10);
register(BlockType.CANDLE, true, false, false, 0.1, 2, 3);
register(BlockType.SEA_LANTERN, true, false, false, 0.3, 2, 15);
register(BlockType.SHROOMLIGHT, true, false, false, 1, 2, 15);
// ── Natural & construction blocks wave (issues #147,#175,#193,#213,#215,#217,#219,#229,#233,#235,#237,#239,#243,#245) ──
// Opaque construction blocks (pickaxe/mined-by-hand), atlasIndex=2 placeholder.
register(BlockType.WHITE_WOOL, true, false, false, 0.8, 2);
register(BlockType.WHITE_CONCRETE_POWDER, true, false, false, 1.5, 2);
register(BlockType.CRYING_OBSIDIAN, true, false, false, 50, 2);
register(BlockType.CALCITE, true, false, false, 0.75, 2);
register(BlockType.TUFF, true, false, false, 1.5, 2);
register(BlockType.AMETHYST_BLOCK, true, false, false, 1.5, 2);
register(BlockType.AMETHYST_GEODE, true, false, false, 1.5, 2);
register(BlockType.PEAT, true, false, false, 0.6, 2);
// Powdery snow: non-solid + transparent (fall-through like snow layer), shovel.
register(BlockType.POWDER_SNOW, false, true, false, 0.2, 2);
// Natural pumpkin/melon family: opaque cubes mined with an axe.
register(BlockType.PUMPKIN, true, false, false, 1.0, 2);
register(BlockType.CARVED_PUMPKIN, true, false, false, 1.0, 2);
register(BlockType.MELON, true, false, false, 1.0, 2);
// Cobweb: non-solid, transparent, cross-sprite, shears/none.
register(BlockType.COBWEB, false, true, true, 4.0, 2);
// Beehive: opaque wooden block mined with an axe.
register(BlockType.BEEHIVE, true, false, false, 0.6, 2);
// ── Block wave 4: copper, deepslate ores, mycelium, cherry, bamboo (issues #15,#53,#55,#57,#59,#97,#99,#101,#103,#109,#125,#127,#129) ──
// Copper blocks: pickaxe, hardness 3.0, atlasIndex=2 placeholder.
register(BlockType.COPPER_BLOCK, true, false, false, 3.0, 2);
register(BlockType.OXIDIZED_COPPER, true, false, false, 3.0, 2);
register(BlockType.WAXED_COPPER, true, false, false, 3.0, 2);
register(BlockType.CUT_COPPER, true, false, false, 3.0, 2);
// Deepslate ores: pickaxe, hardness 4.5 (ancient debris very hard at 30.0).
register(BlockType.ANCIENT_DEBRIS, true, false, false, 30.0, 2);
register(BlockType.DEEPSLATE_IRON_ORE, true, false, false, 4.5, 2);
register(BlockType.DEEPSLATE_GOLD_ORE, true, false, false, 4.5, 2);
register(BlockType.DEEPSLATE_DIAMOND_ORE, true, false, false, 4.5, 2);
// Natural blocks: mycelium (shovel), cherry wood (axe), bamboo (axe).
register(BlockType.MYCELIUM, true, false, false, 0.6, 2);
register(BlockType.CHERRY_WOOD, true, false, false, 1.2, 2);
register(BlockType.BAMBOO, true, false, false, 1.0, 2);
// Scarlet: cross-sprite plant, non-solid, transparent, very soft.
register(BlockType.SCARLET, false, true, true, 0.2, 2);
// Biotorche: opaque cube, very soft (0.0 hardness placeholder).
register(BlockType.BIOTORCHE, true, false, false, 0.0, 2);

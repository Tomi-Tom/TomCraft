import { BlockType } from './blockType';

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
}

/** Get the light emission level for a block type (0-15). */
export function getLightLevel(id: BlockType): number {
  return registry.get(id)?.lightLevel ?? 0;
}

export function getBlockDef(id: BlockType): BlockDef | undefined {
  return registry.get(id);
}

export function isSolid(id: BlockType): boolean {
  return registry.get(id)?.solid ?? false;
}

export function isTransparent(id: BlockType): boolean {
  return registry.get(id)?.transparent ?? true;
}

export function isCrossSprite(id: BlockType): boolean {
  return registry.get(id)?.crossSprite ?? false;
}

/** Get the atlas cell index for a block type. Returns -1 for AIR/unknown. */
export function getAtlasIndex(id: BlockType): number {
  return registry.get(id)?.atlasIndex ?? -1;
}

/** True when the block is any fluid (water, lava, flowing variants). */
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

/** True when the block is any door (closed or open). */
export function isDoor(id: BlockType): boolean {
  return (
    id === BlockType.DOOR_OAK ||
    id === BlockType.DOOR_BIRCH ||
    id === BlockType.DOOR_SPRUCE ||
    id === BlockType.DOOR_OAK_OPEN ||
    id === BlockType.DOOR_BIRCH_OPEN ||
    id === BlockType.DOOR_SPRUCE_OPEN
  );
}

/** True when the block is a closed door. */
export function isClosedDoor(id: BlockType): boolean {
  return id === BlockType.DOOR_OAK || id === BlockType.DOOR_BIRCH || id === BlockType.DOOR_SPRUCE;
}

/** Returns the toggled (open/closed) variant of a door block. */
export function toggleDoorType(id: BlockType): BlockType {
  switch (id) {
    case BlockType.DOOR_OAK:
      return BlockType.DOOR_OAK_OPEN;
    case BlockType.DOOR_BIRCH:
      return BlockType.DOOR_BIRCH_OPEN;
    case BlockType.DOOR_SPRUCE:
      return BlockType.DOOR_SPRUCE_OPEN;
    case BlockType.DOOR_OAK_OPEN:
      return BlockType.DOOR_OAK;
    case BlockType.DOOR_BIRCH_OPEN:
      return BlockType.DOOR_BIRCH;
    case BlockType.DOOR_SPRUCE_OPEN:
      return BlockType.DOOR_SPRUCE;
    default:
      return id;
  }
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
    id === BlockType.LEAVES_OAK || id === BlockType.LEAVES_BIRCH || id === BlockType.LEAVES_SPRUCE
  );
}

// ─── Atlas cell order must match BLOCK_ORDER in textureAtlas.ts ───────────
// cell 0: GRASS, 1: DIRT, 2: STONE, 3: SAND, 4: WATER, 5: WOOD_OAK,
// 6: LEAVES_OAK, 7: BEDROCK, 8: COBBLESTONE, 9: GRAVEL, 10: COAL_ORE,
// 11: IRON_ORE, 12: SNOW_GRASS, 13: WOOD_BIRCH, 14: LEAVES_BIRCH,
// 15: WOOD_SPRUCE, 16: LEAVES_SPRUCE, 17: PODZOL, 18: CACTUS,
// 19: RED_SAND, 20: PLANKS_OAK, 21: GLASS, 22: SANDSTONE,
// 23: STONE_BRICKS, 24: CRAFTING_TABLE, 25: GOLD_ORE, 26: DIAMOND_ORE,
// 27: TALL_GRASS, 28: FLOWER_RED, 29: DANDELION, 30: FERN, 31: POPPY,
// 32: SNOW_BLOCK, 33: MOSSY_STONE_BRICKS, 34: PLANKS_SPRUCE, 35: PLANKS_BIRCH,
// 36: FENCE, 37: LADDER, 38: LANTERN, 39: WOOL, 40: RED_SANDSTONE, 41: FARMLAND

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

// Blocks without atlas textures (not in BLOCK_ORDER) — use fallback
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
register(BlockType.BED_HEAD, true, false, false, 0.2, 53);
register(BlockType.BED_FOOT, true, false, false, 0.2, 54);
register(BlockType.SLAB_OAK, true, true, false, 1.2, 55);
register(BlockType.SLAB_STONE, true, true, false, 1.0, 56);
register(BlockType.SLAB_COBBLE, true, true, false, 1.2, 57);
register(BlockType.STAIRS_OAK, true, true, false, 1.2, 58);
register(BlockType.STAIRS_STONE, true, true, false, 1.0, 59);
register(BlockType.STAIRS_COBBLE, true, true, false, 1.2, 60);
register(BlockType.SPAWNER, true, true, false, 5.0, 61);
register(BlockType.ENCHANTING_TABLE, true, false, false, 5.0, 26);
// ── Wheat crop stages (cross-sprites reusing tall_grass texture) ──
register(BlockType.WHEAT_0, false, true, true, 0.0, 27);
register(BlockType.WHEAT_1, false, true, true, 0.0, 27);
register(BlockType.WHEAT_2, false, true, true, 0.0, 27);
register(BlockType.WHEAT_3, false, true, true, 0.0, 27);
register(BlockType.WHEAT_4, false, true, true, 0.0, 27);
register(BlockType.WHEAT_5, false, true, true, 0.0, 27);
register(BlockType.WHEAT_6, false, true, true, 0.0, 27);
register(BlockType.WHEAT_7, false, true, true, 0.0, 27);
register(BlockType.DOOR_OAK, true, true, false, 1.5, 43);
register(BlockType.DOOR_BIRCH, true, true, false, 1.5, 44);
register(BlockType.DOOR_SPRUCE, true, true, false, 1.5, 45);
register(BlockType.DOOR_OAK_OPEN, false, true, false, 1.5, 46);
register(BlockType.DOOR_BIRCH_OPEN, false, true, false, 1.5, 47);
register(BlockType.DOOR_SPRUCE_OPEN, false, true, false, 1.5, 48);

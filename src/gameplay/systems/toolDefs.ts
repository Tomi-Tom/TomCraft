/**
 * @file toolDefs.ts
 * @description Tool registry by material and category with speed, damage, durability and block affinity
 * @author Tomi-Tom
 */

import { BlockType } from '../../world/block/blockType';

export type ToolCategory = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'hoe' | 'none';
export type ToolMaterial = 'wood' | 'stone' | 'iron' | 'gold' | 'diamond' | 'copper' | 'netherite';

export interface ToolDef {
  category: ToolCategory;
  material: ToolMaterial;
  miningSpeed: number;
  damage: number;
  durability: number;
  maxStack: 1;
}

const toolRegistry = new Map<number, ToolDef>();

const SPEED: Record<ToolMaterial, number> = {
  wood: 2,
  stone: 4,
  iron: 6,
  gold: 12,
  diamond: 8,
  copper: 5,
  netherite: 9,
};

const DURABILITY: Record<ToolMaterial, number> = {
  wood: 60,
  stone: 132,
  iron: 251,
  gold: 33,
  diamond: 1562,
  copper: 190,
  netherite: 2031,
};

const SWORD_DAMAGE: Record<ToolMaterial, number> = {
  wood: 4,
  stone: 5,
  iron: 6,
  gold: 7,
  diamond: 8,
  copper: 6,
  netherite: 9,
};

const OTHER_DAMAGE: Record<ToolMaterial, number> = {
  wood: 1,
  stone: 2,
  iron: 3,
  gold: 2,
  diamond: 4,
  copper: 2,
  netherite: 5,
};

function reg(id: number, category: ToolCategory, material: ToolMaterial): void {
  const damage = category === 'sword' ? SWORD_DAMAGE[material] : OTHER_DAMAGE[material];
  toolRegistry.set(id, {
    category,
    material,
    miningSpeed: SPEED[material],
    damage,
    durability: DURABILITY[material],
    maxStack: 1,
  });
}

// Legacy tool materials keep their stable IDs 50-69 (5 materials x 4 categories).
// Hoes for the legacy tiers live in a separate id range (277-281) and are
// registered alongside their pickaxe/axe/shovel/sword siblings below.
function registerAll(): void {
  const materials: ToolMaterial[] = ['wood', 'stone', 'iron', 'gold', 'diamond'];
  const categories: ToolCategory[] = ['pickaxe', 'axe', 'shovel', 'sword'];
  const hoeIds = new Map<ToolMaterial, number>([
    ['wood', BlockType.WOODEN_HOE],
    ['stone', BlockType.STONE_HOE],
    ['iron', BlockType.IRON_HOE],
    ['gold', BlockType.GOLD_HOE],
    ['diamond', BlockType.DIAMOND_HOE],
  ]);
  for (let m = 0; m < materials.length; m++) {
    const material = materials[m];
    for (let c = 0; c < categories.length; c++) {
      reg(50 + m * 4 + c, categories[c], material);
    }
    const hoeId = hoeIds.get(material);
    if (hoeId !== undefined) reg(hoeId, 'hoe', material);
  }

  // Copper & netherite tools, including the new 'hoe' category.
  // IDs 70-79 (originally suggested) are occupied (STICK/COAL/ingots/LAVA),
  // so copper/netherite take the next free block of 10 IDs (218-227).
  const extendedMaterials: ToolMaterial[] = ['copper', 'netherite'];
  const extendedCategories: ToolCategory[] = ['pickaxe', 'axe', 'shovel', 'hoe', 'sword'];
  const baseIds: Record<ToolMaterial, number> = {
    wood: 50,
    stone: 54,
    iron: 58,
    gold: 62,
    diamond: 66,
    copper: 218,
    netherite: 223,
  };
  for (const material of extendedMaterials) {
    const base = baseIds[material];
    for (let c = 0; c < extendedCategories.length; c++) {
      reg(base + c, extendedCategories[c], material);
    }
  }
}

registerAll();

export function getToolDef(itemType: number): ToolDef | null {
  return toolRegistry.get(itemType) ?? null;
}

export function isToolItem(itemType: number): boolean {
  return toolRegistry.has(itemType);
}

const PICKAXE_BLOCKS = new Set<number>([
  BlockType.STONE,
  BlockType.BLUE_ICE,
  BlockType.PACKED_ICE,
  BlockType.QUARTZ_BLOCK,
  BlockType.NETHER_QUARTZ_ORE,
  BlockType.PINK_TERRACOTTA,
  BlockType.ORANGE_TERRACOTTA,
  BlockType.WHITE_TERRACOTTA,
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
  BlockType.COBBLESTONE,
  BlockType.SANDSTONE,
  BlockType.STONE_BRICKS,
  BlockType.OBSIDIAN,
  BlockType.ICE,
  BlockType.COAL_ORE,
  BlockType.IRON_ORE,
  BlockType.GOLD_ORE,
  BlockType.DIAMOND_ORE,
  // ── Simple blocks wave (issues #27,#83) ──
  BlockType.COPPER_ORE,
  BlockType.SMOOTH_SANDSTONE,
  // ── Light-emitting blocks (issues #197,#199,#311) ──
  BlockType.GLOWSTONE,
  BlockType.SEA_LANTERN,
  BlockType.MAGMA_BLOCK,
  BlockType.SOUL_LANTERN,
  // ── Natural & construction blocks wave (issues #175,#193,#213,#215,#217,#219) ──
  BlockType.WHITE_CONCRETE_POWDER,
  BlockType.CRYING_OBSIDIAN,
  BlockType.CALCITE,
  BlockType.TUFF,
  BlockType.AMETHYST_BLOCK,
  BlockType.AMETHYST_GEODE,
  // ── Block wave 4: copper blocks + deepslate ores (issues #97,#99,#101,#103,#109,#125,#127,#129) ──
  BlockType.COPPER_BLOCK,
  BlockType.OXIDIZED_COPPER,
  BlockType.WAXED_COPPER,
  BlockType.CUT_COPPER,
  BlockType.ANCIENT_DEBRIS,
  BlockType.DEEPSLATE_IRON_ORE,
  BlockType.DEEPSLATE_GOLD_ORE,
  BlockType.DEEPSLATE_DIAMOND_ORE,
]);

const AXE_BLOCKS = new Set<number>([
  BlockType.WOOD_OAK,
  BlockType.WOOD_BIRCH,
  BlockType.WOOD_SPRUCE,
  BlockType.PLANKS_OAK,
  BlockType.CRAFTING_TABLE,
  // ── Simple blocks wave (issues #45,#47,#49,#51,#67,#69) ──
  BlockType.WOOD_JUNGLE,
  BlockType.WOOD_ACACIA,
  BlockType.WOOD_DARK_OAK,
  BlockType.WOOD_MANGROVE,
  BlockType.PLANKS_JUNGLE,
  BlockType.PLANKS_CHERRY,
  // ── Light-emitting blocks (issues #313,#315,#317 + bonus) ──
  BlockType.CAMPFIRE,
  BlockType.SOUL_CAMPFIRE,
  BlockType.CANDLE,
  BlockType.SHROOMLIGHT,
  // ── Natural blocks wave (issues #233,#235,#237,#239) ──
  BlockType.PUMPKIN,
  BlockType.CARVED_PUMPKIN,
  BlockType.MELON,
  BlockType.BEEHIVE,
  // ── Block wave 4: cherry wood + bamboo (issues #53,#55) ──
  BlockType.CHERRY_WOOD,
  BlockType.BAMBOO,
]);

const SHOVEL_BLOCKS = new Set<number>([
  BlockType.DIRT,
  BlockType.SOUL_SOIL,
  BlockType.SOUL_SAND,
  BlockType.GRASS,
  BlockType.SAND,
  BlockType.RED_SAND,
  BlockType.GRAVEL,
  BlockType.SNOW,
  BlockType.CLAY,
  BlockType.SNOW_GRASS,
  BlockType.PODZOL,
  // ── Natural blocks wave (issues #229,#245) ──
  BlockType.PEAT,
  BlockType.POWDER_SNOW,
  // ── Block wave 4: mycelium (issue #15) ──
  BlockType.MYCELIUM,
]);

export function getEffectiveCategory(blockType: number): ToolCategory {
  if (PICKAXE_BLOCKS.has(blockType)) return 'pickaxe';
  if (AXE_BLOCKS.has(blockType)) return 'axe';
  if (SHOVEL_BLOCKS.has(blockType)) return 'shovel';
  return 'none';
}

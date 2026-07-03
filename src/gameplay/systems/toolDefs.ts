import { BlockType } from '../../world/block/blockType';

export type ToolCategory = 'pickaxe' | 'axe' | 'shovel' | 'sword' | 'none';
export type ToolMaterial = 'wood' | 'stone' | 'iron' | 'gold' | 'diamond';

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
};

const DURABILITY: Record<ToolMaterial, number> = {
  wood: 60,
  stone: 132,
  iron: 251,
  gold: 33,
  diamond: 1562,
};

const SWORD_DAMAGE: Record<ToolMaterial, number> = {
  wood: 4,
  stone: 5,
  iron: 6,
  gold: 7,
  diamond: 8,
};

const OTHER_DAMAGE: Record<ToolMaterial, number> = {
  wood: 1,
  stone: 2,
  iron: 3,
  gold: 2,
  diamond: 4,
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

function registerAll(): void {
  const materials: ToolMaterial[] = ['wood', 'stone', 'iron', 'gold', 'diamond'];
  const categories: ToolCategory[] = ['pickaxe', 'axe', 'shovel', 'sword'];
  for (let m = 0; m < materials.length; m++) {
    for (let c = 0; c < categories.length; c++) {
      reg(50 + m * 4 + c, categories[c], materials[m]);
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
]);

const AXE_BLOCKS = new Set<number>([
  BlockType.WOOD_OAK,
  BlockType.WOOD_BIRCH,
  BlockType.WOOD_SPRUCE,
  BlockType.PLANKS_OAK,
  BlockType.CRAFTING_TABLE,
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
]);

export function getEffectiveCategory(blockType: number): ToolCategory {
  if (PICKAXE_BLOCKS.has(blockType)) return 'pickaxe';
  if (AXE_BLOCKS.has(blockType)) return 'axe';
  if (SHOVEL_BLOCKS.has(blockType)) return 'shovel';
  return 'none';
}

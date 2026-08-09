/**
 * @file lootTables.ts
 * @description Mob and block drop tables, loot rolling, plus weighted structure chest loot pools
 * @author Tomi-Tom
 */

// ─── Mob loot tables and block drop overrides ────────────────────────────────
import { BlockType } from '../../world/block/blockType';

export interface LootEntry {
  type: BlockType;
  min: number;
  max: number;
  chance?: number;
}

// ── Mob loot ────────────────────────────────────────────────────────────────

const MOB_LOOT: Partial<Record<string, LootEntry[]>> = {
  cow: [
    { type: BlockType.RAW_BEEF, min: 1, max: 3 },
    { type: BlockType.LEATHER, min: 0, max: 2 },
  ],
  pig: [{ type: BlockType.RAW_PORK, min: 1, max: 3 }],
  chicken: [
    { type: BlockType.RAW_CHICKEN, min: 1, max: 1 },
    { type: BlockType.FEATHER, min: 0, max: 2 },
  ],
  sheep: [{ type: BlockType.WOOL, min: 1, max: 1 }],
  // Passive animals (P4-1: #448-#499)
  rabbit: [{ type: BlockType.LEATHER, min: 0, max: 1 }],
  horse: [{ type: BlockType.LEATHER, min: 0, max: 2 }],
  donkey: [{ type: BlockType.LEATHER, min: 0, max: 2 }],
  mule: [{ type: BlockType.LEATHER, min: 0, max: 2 }],
  llama: [{ type: BlockType.LEATHER, min: 0, max: 2 }],
  cat: [],
  zombie: [{ type: BlockType.ROTTEN_FLESH, min: 0, max: 2 }],
  skeleton: [
    { type: BlockType.BONE, min: 0, max: 2 },
    { type: BlockType.ARROW, min: 0, max: 2 },
  ],
  spider: [{ type: BlockType.STRING, min: 0, max: 2 }],
  creeper: [{ type: BlockType.GUNPOWDER, min: 0, max: 2 }],
};

export function getMobLoot(mobType: string): LootEntry[] {
  return MOB_LOOT[mobType] ?? [];
}

// ── Block drop overrides ────────────────────────────────────────────────────

const LEAF_DROPS: LootEntry[] = [
  { type: BlockType.APPLE, min: 1, max: 1, chance: 0.02 },
  { type: BlockType.STICK, min: 1, max: 1, chance: 0.05 },
];

const BLOCK_DROPS: Partial<Record<BlockType, LootEntry[]>> = {
  [BlockType.COAL_ORE]: [{ type: BlockType.COAL, min: 1, max: 1 }],
  [BlockType.DIAMOND_ORE]: [{ type: BlockType.DIAMOND, min: 1, max: 1 }],
  [BlockType.LEAVES_OAK]: LEAF_DROPS,
  [BlockType.LEAVES_BIRCH]: LEAF_DROPS,
  [BlockType.LEAVES_SPRUCE]: LEAF_DROPS,
  [BlockType.TALL_GRASS]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1, chance: 0.1 }],
  [BlockType.GRAVEL]: [{ type: BlockType.FLINT, min: 1, max: 1, chance: 0.1 }],
  // Wheat crop drops — mature wheat drops wheat + seeds, immature drops seeds only
  [BlockType.WHEAT_7]: [
    { type: BlockType.WHEAT, min: 1, max: 1 },
    { type: BlockType.WHEAT_SEEDS, min: 1, max: 3 },
  ],
  [BlockType.WHEAT_0]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_1]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_2]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_3]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_4]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_5]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
  [BlockType.WHEAT_6]: [{ type: BlockType.WHEAT_SEEDS, min: 1, max: 1 }],
};

export function getBlockDrops(blockType: BlockType): LootEntry[] | undefined {
  return BLOCK_DROPS[blockType];
}

/** Roll a loot entry and return how many items to drop (0 if chance fails). */
export function rollLoot(entry: LootEntry): number {
  if (entry.chance !== undefined && Math.random() > entry.chance) return 0;
  return entry.min + Math.floor(Math.random() * (entry.max - entry.min + 1));
}

// ── Structure-specific loot pools ─────────────────────────────────────────

export type StructureLootTag =
  | 'village'
  | 'dungeon'
  | 'desert_temple'
  | 'outpost'
  | 'cabin'
  | 'monastery';

interface WeightedLootEntry {
  type: BlockType;
  min: number;
  max: number;
  weight: number;
}

interface StructureLootPool {
  common: WeightedLootEntry[];
  uncommon: WeightedLootEntry[];
  rare: WeightedLootEntry[];
}

const STRUCTURE_LOOT: Record<StructureLootTag, StructureLootPool> = {
  village: {
    common: [
      { type: BlockType.BREAD, min: 1, max: 3, weight: 20 },
      { type: BlockType.APPLE, min: 1, max: 3, weight: 18 },
      { type: BlockType.WHEAT_SEEDS, min: 1, max: 4, weight: 15 },
      { type: BlockType.WHEAT, min: 1, max: 3, weight: 15 },
      { type: BlockType.WOODEN_PICKAXE, min: 1, max: 1, weight: 10 },
      { type: BlockType.WOODEN_AXE, min: 1, max: 1, weight: 10 },
    ],
    uncommon: [
      { type: BlockType.STONE_PICKAXE, min: 1, max: 1, weight: 15 },
      { type: BlockType.STONE_AXE, min: 1, max: 1, weight: 15 },
      { type: BlockType.WOOL, min: 1, max: 3, weight: 20 },
      { type: BlockType.LEATHER, min: 1, max: 2, weight: 15 },
    ],
    rare: [
      { type: BlockType.IRON_PICKAXE, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_AXE, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_SWORD, min: 1, max: 1, weight: 12 },
    ],
  },
  dungeon: {
    common: [
      { type: BlockType.IRON_INGOT, min: 1, max: 3, weight: 20 },
      { type: BlockType.BONE, min: 1, max: 3, weight: 18 },
      { type: BlockType.STRING, min: 1, max: 3, weight: 15 },
      { type: BlockType.COAL, min: 1, max: 4, weight: 15 },
      { type: BlockType.ROTTEN_FLESH, min: 1, max: 3, weight: 12 },
    ],
    uncommon: [
      { type: BlockType.IRON_SWORD, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_CHESTPLATE, min: 1, max: 1, weight: 12 },
      { type: BlockType.IRON_HELMET, min: 1, max: 1, weight: 12 },
      { type: BlockType.GOLD_INGOT, min: 1, max: 3, weight: 18 },
    ],
    rare: [
      { type: BlockType.DIAMOND, min: 1, max: 2, weight: 15 },
      { type: BlockType.GOLD_INGOT, min: 2, max: 5, weight: 18 },
      { type: BlockType.DIAMOND_SWORD, min: 1, max: 1, weight: 6 },
    ],
  },
  desert_temple: {
    common: [
      { type: BlockType.GOLD_INGOT, min: 1, max: 4, weight: 20 },
      { type: BlockType.BONE, min: 1, max: 4, weight: 18 },
      { type: BlockType.ROTTEN_FLESH, min: 1, max: 3, weight: 15 },
      { type: BlockType.STRING, min: 1, max: 3, weight: 12 },
    ],
    uncommon: [
      { type: BlockType.DIAMOND, min: 1, max: 2, weight: 15 },
      { type: BlockType.EMERALD, min: 1, max: 2, weight: 15 },
      { type: BlockType.IRON_INGOT, min: 2, max: 5, weight: 18 },
      { type: BlockType.GOLD_PICKAXE, min: 1, max: 1, weight: 10 },
    ],
    rare: [
      { type: BlockType.DIAMOND, min: 2, max: 3, weight: 15 },
      { type: BlockType.DIAMOND_CHESTPLATE, min: 1, max: 1, weight: 8 },
      { type: BlockType.GOLD_CHESTPLATE, min: 1, max: 1, weight: 12 },
    ],
  },
  outpost: {
    common: [
      { type: BlockType.IRON_SWORD, min: 1, max: 1, weight: 18 },
      { type: BlockType.ARROW, min: 2, max: 6, weight: 20 },
      { type: BlockType.BREAD, min: 1, max: 3, weight: 18 },
      { type: BlockType.COOKED_BEEF, min: 1, max: 2, weight: 15 },
      { type: BlockType.BOW, min: 1, max: 1, weight: 10 },
    ],
    uncommon: [
      { type: BlockType.IRON_CHESTPLATE, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_HELMET, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_LEGGINGS, min: 1, max: 1, weight: 12 },
      { type: BlockType.IRON_BOOTS, min: 1, max: 1, weight: 12 },
    ],
    rare: [
      { type: BlockType.DIAMOND_SWORD, min: 1, max: 1, weight: 15 },
      { type: BlockType.IRON_INGOT, min: 3, max: 5, weight: 20 },
    ],
  },
  cabin: {
    common: [
      { type: BlockType.PLANKS_OAK, min: 2, max: 5, weight: 18 },
      { type: BlockType.BREAD, min: 1, max: 3, weight: 18 },
      { type: BlockType.TORCH, min: 1, max: 4, weight: 15 },
      { type: BlockType.APPLE, min: 1, max: 2, weight: 15 },
      { type: BlockType.COAL, min: 1, max: 3, weight: 12 },
    ],
    uncommon: [
      { type: BlockType.STONE_PICKAXE, min: 1, max: 1, weight: 18 },
      { type: BlockType.STONE_AXE, min: 1, max: 1, weight: 18 },
      { type: BlockType.STONE_SWORD, min: 1, max: 1, weight: 12 },
    ],
    rare: [
      { type: BlockType.IRON_AXE, min: 1, max: 1, weight: 20 },
      { type: BlockType.IRON_INGOT, min: 1, max: 2, weight: 15 },
    ],
  },
  monastery: {
    common: [
      { type: BlockType.BREAD, min: 1, max: 3, weight: 20 },
      { type: BlockType.APPLE, min: 1, max: 2, weight: 15 },
      { type: BlockType.STONE, min: 2, max: 5, weight: 18 },
      { type: BlockType.WOOL, min: 1, max: 3, weight: 15 },
      { type: BlockType.COAL, min: 1, max: 3, weight: 12 },
    ],
    uncommon: [
      { type: BlockType.PLANKS_OAK, min: 2, max: 5, weight: 18 },
      { type: BlockType.COBBLESTONE, min: 3, max: 6, weight: 15 },
      { type: BlockType.IRON_INGOT, min: 1, max: 2, weight: 12 },
    ],
    rare: [
      { type: BlockType.EMERALD, min: 1, max: 2, weight: 15 },
      { type: BlockType.GOLD_INGOT, min: 1, max: 2, weight: 12 },
    ],
  },
};

export { STRUCTURE_LOOT as _STRUCTURE_LOOT_FOR_TESTING };

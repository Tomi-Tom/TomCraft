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

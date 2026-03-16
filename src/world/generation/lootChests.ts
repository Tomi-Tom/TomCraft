import { BlockType } from '../block/blockType';
import type { InventorySlot } from '../../gameplay/components/inventory';
import { columnHash } from './helpers';

interface LootEntry {
  type: BlockType;
  min: number;
  max: number;
  weight: number;
}

const TIER_A: LootEntry[] = [
  { type: BlockType.BREAD, min: 1, max: 3, weight: 20 },
  { type: BlockType.APPLE, min: 1, max: 3, weight: 20 },
  { type: BlockType.WHEAT_SEEDS, min: 1, max: 4, weight: 15 },
  { type: BlockType.STICK, min: 2, max: 5, weight: 15 },
  { type: BlockType.COAL, min: 1, max: 4, weight: 15 },
  { type: BlockType.WHEAT, min: 1, max: 3, weight: 15 },
];

const TIER_B: LootEntry[] = [
  { type: BlockType.IRON_INGOT, min: 1, max: 3, weight: 18 },
  { type: BlockType.STONE_PICKAXE, min: 1, max: 1, weight: 10 },
  { type: BlockType.STONE_SWORD, min: 1, max: 1, weight: 10 },
  { type: BlockType.IRON_AXE, min: 1, max: 1, weight: 8 },
  { type: BlockType.BREAD, min: 1, max: 4, weight: 15 },
  { type: BlockType.COOKED_BEEF, min: 1, max: 2, weight: 12 },
  { type: BlockType.STRING, min: 1, max: 3, weight: 12 },
  { type: BlockType.ARROW, min: 2, max: 6, weight: 15 },
];

const TIER_C: LootEntry[] = [
  { type: BlockType.DIAMOND, min: 1, max: 3, weight: 10 },
  { type: BlockType.GOLD_INGOT, min: 1, max: 4, weight: 14 },
  { type: BlockType.IRON_PICKAXE, min: 1, max: 1, weight: 10 },
  { type: BlockType.IRON_SWORD, min: 1, max: 1, weight: 10 },
  { type: BlockType.IRON_CHESTPLATE, min: 1, max: 1, weight: 8 },
  { type: BlockType.IRON_HELMET, min: 1, max: 1, weight: 8 },
  { type: BlockType.IRON_INGOT, min: 2, max: 5, weight: 15 },
  { type: BlockType.GOLD_PICKAXE, min: 1, max: 1, weight: 6 },
  { type: BlockType.APPLE, min: 2, max: 4, weight: 12 },
  { type: BlockType.DIAMOND_SWORD, min: 1, max: 1, weight: 4 },
];

const POOLS: Record<'A' | 'B' | 'C', LootEntry[]> = {
  A: TIER_A,
  B: TIER_B,
  C: TIER_C,
};

/** Deterministic RNG: returns 0..1 and advances seed. */
function nextRand(seed: number): [number, number] {
  const next = columnHash(seed, seed >>> 16, 0x9e3779b9);
  return [(next & 0xffff) / 0xffff, next];
}

/** Pick an entry from pool using weighted random selection. */
function pickEntry(pool: LootEntry[], seed: number): [LootEntry, number] {
  const totalWeight = pool.reduce((s, e) => s + e.weight, 0);
  const [roll, next] = nextRand(seed);
  const target = roll * totalWeight;
  let acc = 0;
  for (const entry of pool) {
    acc += entry.weight;
    if (acc >= target) return [entry, next];
  }
  return [pool[pool.length - 1], next];
}

/** Generate deterministic chest loot for a given tier and seed. */
export function generateChestLoot(tier: 'A' | 'B' | 'C', seed: number): (InventorySlot | null)[] {
  const slots: (InventorySlot | null)[] = new Array(27).fill(null);
  const pool = POOLS[tier];
  let s = seed;
  const [countRoll, s2] = nextRand(s);
  s = s2;
  const itemCount = 3 + Math.floor(countRoll * 6); // 3-8 items
  const usedSlots = new Set<number>();
  for (let i = 0; i < itemCount; i++) {
    const [entry, s3] = pickEntry(pool, s);
    s = s3;
    const [qRoll, s4] = nextRand(s);
    s = s4;
    const count = entry.min + Math.floor(qRoll * (entry.max - entry.min + 1));
    const [slotRoll, s5] = nextRand(s);
    s = s5;
    let slot = Math.floor(slotRoll * 27);
    let attempts = 0;
    while (usedSlots.has(slot) && attempts < 27) {
      slot = (slot + 1) % 27;
      attempts++;
    }
    if (attempts >= 27) continue;
    usedSlots.add(slot);
    slots[slot] = { type: entry.type, count };
  }
  return slots;
}

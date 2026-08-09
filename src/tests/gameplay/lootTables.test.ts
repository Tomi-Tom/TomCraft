/**
 * Phase 7.A — coverage for src/gameplay/data/lootTables.ts.
 *
 * The mob/block loot tables are pure data; rollLoot is the only branch.
 * STRUCTURE_LOOT is consumed by world/generation/lootChests.ts but the
 * data itself can drift independently — these tests pin the invariants
 * (every entry has positive min ≤ max, weights are positive, every tag
 * has the three rarity tiers populated).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  getMobLoot,
  getBlockDrops,
  rollLoot,
  type LootEntry,
  _STRUCTURE_LOOT_FOR_TESTING as STRUCTURE_LOOT,
} from '../../gameplay/data/lootTables';
import { BlockType } from '../../world/block/blockType';

describe('getMobLoot', () => {
  it('returns the cow loot table (raw beef + leather)', () => {
    const loot = getMobLoot('cow');
    const types = loot.map((e) => e.type);
    expect(types).toContain(BlockType.RAW_BEEF);
    expect(types).toContain(BlockType.LEATHER);
  });

  it('returns an empty array for unknown mobs (never null)', () => {
    expect(getMobLoot('unknown')).toEqual([]);
    expect(getMobLoot('')).toEqual([]);
  });

  it('skeleton drops bones and arrows', () => {
    const types = getMobLoot('skeleton').map((e) => e.type);
    expect(types).toContain(BlockType.BONE);
    expect(types).toContain(BlockType.ARROW);
  });
});

describe('getBlockDrops', () => {
  it('coal ore drops coal', () => {
    const drops = getBlockDrops(BlockType.COAL_ORE);
    expect(drops).toBeDefined();
    expect(drops?.[0]?.type).toBe(BlockType.COAL);
  });

  it('returns undefined for blocks without override (uses default drop)', () => {
    expect(getBlockDrops(BlockType.STONE)).toBeUndefined();
    expect(getBlockDrops(BlockType.DIRT)).toBeUndefined();
  });

  it('all leaf variants share the same drop pool', () => {
    const oak = getBlockDrops(BlockType.LEAVES_OAK);
    const birch = getBlockDrops(BlockType.LEAVES_BIRCH);
    const spruce = getBlockDrops(BlockType.LEAVES_SPRUCE);
    expect(oak).toBeDefined();
    expect(oak).toBe(birch);
    expect(birch).toBe(spruce);
  });

  it('mature wheat drops both wheat and seeds; immature only seeds', () => {
    const mature = getBlockDrops(BlockType.WHEAT_7);
    const young = getBlockDrops(BlockType.WHEAT_0);
    expect(mature?.map((e) => e.type)).toEqual(
      expect.arrayContaining([BlockType.WHEAT, BlockType.WHEAT_SEEDS]),
    );
    expect(young?.map((e) => e.type)).toEqual([BlockType.WHEAT_SEEDS]);
  });
});

describe('rollLoot', () => {
  it('always returns at least min when no chance is set', () => {
    const entry: LootEntry = { type: BlockType.COAL, min: 2, max: 2 };
    for (let i = 0; i < 20; i++) {
      expect(rollLoot(entry)).toBe(2);
    }
  });

  it('result stays within [min, max] for ranged entries', () => {
    const entry: LootEntry = { type: BlockType.RAW_BEEF, min: 1, max: 3 };
    for (let i = 0; i < 50; i++) {
      const n = rollLoot(entry);
      expect(n).toBeGreaterThanOrEqual(1);
      expect(n).toBeLessThanOrEqual(3);
    }
  });

  it('chance:0 always returns 0; chance:1 always rolls', () => {
    const never: LootEntry = { type: BlockType.APPLE, min: 1, max: 1, chance: 0 };
    const always: LootEntry = { type: BlockType.APPLE, min: 1, max: 1, chance: 1 };
    for (let i = 0; i < 20; i++) {
      expect(rollLoot(never)).toBe(0);
      expect(rollLoot(always)).toBe(1);
    }
  });
});

describe('STRUCTURE_LOOT data invariants', () => {
  const tags = Object.keys(STRUCTURE_LOOT) as Array<keyof typeof STRUCTURE_LOOT>;

  it.each(tags)('every entry in "%s" pool has min > 0, min ≤ max, weight > 0', (tag) => {
    const pool = STRUCTURE_LOOT[tag];
    for (const tier of ['common', 'uncommon', 'rare'] as const) {
      const entries = pool[tier];
      expect(entries.length).toBeGreaterThan(0);
      for (const e of entries) {
        expect(e.min).toBeGreaterThan(0);
        expect(e.max).toBeGreaterThanOrEqual(e.min);
        expect(e.weight).toBeGreaterThan(0);
      }
    }
  });

  it('village pool includes baseline farm goods (bread or wheat)', () => {
    const types = STRUCTURE_LOOT.village.common.map((e) => e.type);
    const hasFarm = types.includes(BlockType.BREAD) || types.includes(BlockType.WHEAT);
    expect(hasFarm).toBe(true);
  });

  it('dungeon rare tier contains diamond loot', () => {
    const types = STRUCTURE_LOOT.dungeon.rare.map((e) => e.type);
    const hasDiamond = types.includes(BlockType.DIAMOND) || types.includes(BlockType.DIAMOND_SWORD);
    expect(hasDiamond).toBe(true);
  });
});

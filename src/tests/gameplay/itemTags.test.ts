/**
 * @file itemTags.test.ts
 * @description Tests ItemTag membership for planks, logs, swords, fuels and ingots plus tag queries
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { ItemTag, hasTag, tagsOf, itemsWithTag } from '../../gameplay/data/itemTags';
import { BlockType } from '../../world/block/blockType';

describe('ItemTag', () => {
  it('every plank carries PLANKS + WOOD + FUEL', () => {
    for (const planks of [BlockType.PLANKS_OAK, BlockType.PLANKS_BIRCH, BlockType.PLANKS_SPRUCE]) {
      expect(hasTag(planks, ItemTag.PLANKS)).toBe(true);
      expect(hasTag(planks, ItemTag.WOOD)).toBe(true);
      expect(hasTag(planks, ItemTag.FUEL)).toBe(true);
    }
  });

  it('every log carries LOG + WOOD', () => {
    for (const log of [BlockType.WOOD_OAK, BlockType.WOOD_BIRCH, BlockType.WOOD_SPRUCE]) {
      expect(hasTag(log, ItemTag.LOG)).toBe(true);
      expect(hasTag(log, ItemTag.WOOD)).toBe(true);
    }
  });

  it('logs are not also planks', () => {
    expect(hasTag(BlockType.WOOD_OAK, ItemTag.PLANKS)).toBe(false);
  });

  it('every sword carries TOOL + SWORD', () => {
    for (const sword of [
      BlockType.WOODEN_SWORD,
      BlockType.STONE_SWORD,
      BlockType.IRON_SWORD,
      BlockType.GOLD_SWORD,
      BlockType.DIAMOND_SWORD,
    ]) {
      expect(hasTag(sword, ItemTag.TOOL)).toBe(true);
      expect(hasTag(sword, ItemTag.SWORD)).toBe(true);
      expect(hasTag(sword, ItemTag.PICKAXE)).toBe(false);
    }
  });

  it('untagged items return empty set / false', () => {
    expect(hasTag(BlockType.AIR, ItemTag.PLANKS)).toBe(false);
    expect(tagsOf(BlockType.AIR).size).toBe(0);
  });

  it('itemsWithTag returns the full population', () => {
    const planks = itemsWithTag(ItemTag.PLANKS);
    expect(planks).toContain(BlockType.PLANKS_OAK);
    expect(planks).toContain(BlockType.PLANKS_BIRCH);
    expect(planks).toContain(BlockType.PLANKS_SPRUCE);
    expect(planks).not.toContain(BlockType.WOOD_OAK);
  });

  it('coal carries FUEL', () => {
    expect(hasTag(BlockType.COAL, ItemTag.FUEL)).toBe(true);
  });

  it('iron ingot carries INGOT but not ORE', () => {
    expect(hasTag(BlockType.IRON_INGOT, ItemTag.INGOT)).toBe(true);
    expect(hasTag(BlockType.IRON_INGOT, ItemTag.ORE)).toBe(false);
  });
});

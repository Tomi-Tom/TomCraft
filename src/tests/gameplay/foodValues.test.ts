/**
 * Phase 7.A — coverage for src/gameplay/data/foodValues.ts.
 * Pure data + 2 lookup helpers; small but central (every "eat food"
 * action goes through these).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { getFoodValue, isFood } from '../../gameplay/data/foodValues';
import { BlockType } from '../../world/block/blockType';

describe('foodValues', () => {
  it('returns food + saturation for cooked beef', () => {
    const v = getFoodValue(BlockType.COOKED_BEEF);
    expect(v).toEqual({ food: 8, saturation: 12.8 });
  });

  it('cooked variants always restore more saturation than raw', () => {
    const cookedBeef = getFoodValue(BlockType.COOKED_BEEF);
    const rawBeef = getFoodValue(BlockType.RAW_BEEF);
    expect(cookedBeef).toBeDefined();
    expect(rawBeef).toBeDefined();
    if (!cookedBeef || !rawBeef) return;
    expect(cookedBeef.saturation).toBeGreaterThan(rawBeef.saturation);
    expect(cookedBeef.food).toBeGreaterThan(rawBeef.food);
  });

  it('returns undefined for non-food items', () => {
    expect(getFoodValue(BlockType.STONE)).toBeUndefined();
    expect(getFoodValue(BlockType.WOODEN_PICKAXE)).toBeUndefined();
  });

  it('isFood returns true for every entry that has a value', () => {
    expect(isFood(BlockType.BREAD)).toBe(true);
    expect(isFood(BlockType.APPLE)).toBe(true);
    expect(isFood(BlockType.ROTTEN_FLESH)).toBe(true);
  });

  it('isFood returns false for non-food items', () => {
    expect(isFood(BlockType.STONE)).toBe(false);
    expect(isFood(BlockType.AIR)).toBe(false);
  });

  it('rotten flesh has low saturation despite decent food', () => {
    const v = getFoodValue(BlockType.ROTTEN_FLESH);
    expect(v?.food).toBe(4);
    expect(v?.saturation).toBe(0.8); // intentionally low
  });

  it('every food value is positive and finite', () => {
    for (const food of [
      BlockType.COOKED_BEEF,
      BlockType.COOKED_PORK,
      BlockType.COOKED_CHICKEN,
      BlockType.BREAD,
      BlockType.APPLE,
      BlockType.RAW_BEEF,
      BlockType.RAW_PORK,
      BlockType.RAW_CHICKEN,
      BlockType.ROTTEN_FLESH,
    ]) {
      const v = getFoodValue(food);
      expect(v).toBeDefined();
      if (!v) continue;
      expect(v.food).toBeGreaterThan(0);
      expect(v.saturation).toBeGreaterThan(0);
      expect(Number.isFinite(v.food)).toBe(true);
      expect(Number.isFinite(v.saturation)).toBe(true);
    }
  });
});

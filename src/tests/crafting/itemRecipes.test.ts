/**
 * @file itemRecipes.test.ts
 * @description Tests roadmap item recipes (cake, compass, bucket, shears, golden apple) and potato smelting
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
// Importing recipeRegistry registers every recipe as a side effect (the
// register* functions run at module load). getAllRecipes then reflects them.
import { getAllRecipes } from '../../gameplay/crafting/recipeRegistry';
import { matchRecipe } from '../../gameplay/crafting/craftingResolver';
import { getSmeltingRecipe } from '../../gameplay/crafting/smeltingRecipes';
import type { Recipe } from '../../gameplay/crafting/recipe';
import { BlockType } from '../../world/block/blockType';

const _ = null;

function findRecipe(resultType: number): Recipe | undefined {
  return getAllRecipes().find((r) => r.result.type === resultType);
}

describe('roadmap item recipes (#387-#447)', () => {
  it('registers a CAKE recipe (wheat/egg/sugar/milk)', () => {
    const WH = BlockType.WHEAT;
    const MK = BlockType.MILK_BUCKET;
    const EG = BlockType.EGG;
    const SG = BlockType.SUGAR;
    expect(findRecipe(BlockType.CAKE)).toBeDefined();
    const grid: (number | null)[][] = [
      [WH, WH, WH],
      [SG, EG, SG],
      [MK, MK, MK],
    ];
    const result = matchRecipe(grid, 3);
    expect(result?.type).toBe(BlockType.CAKE);
    expect(result?.count).toBe(1);
  });

  it('registers a COOKIE recipe (2 wheat + 1 sugar → 8)', () => {
    const WH = BlockType.WHEAT;
    const SG = BlockType.SUGAR;
    expect(findRecipe(BlockType.COOKIE)).toBeDefined();
    const result = matchRecipe(
      [
        [WH, WH],
        [WH, SG],
      ],
      2,
    );
    expect(result?.type).toBe(BlockType.COOKIE);
    expect(result?.count).toBe(8);
  });

  it('registers a SUGAR recipe (1 wheat → 1 sugar)', () => {
    expect(findRecipe(BlockType.SUGAR)).toBeDefined();
    const result = matchRecipe([[BlockType.WHEAT]], 2);
    expect(result?.type).toBe(BlockType.SUGAR);
    expect(result?.count).toBe(1);
  });

  it('registers a FLINT_AND_STEEL recipe', () => {
    const II = BlockType.IRON_INGOT;
    const FL = BlockType.FLINT;
    expect(findRecipe(BlockType.FLINT_AND_STEEL)).toBeDefined();
    const result = matchRecipe([[II, FL]], 2);
    expect(result?.type).toBe(BlockType.FLINT_AND_STEEL);
    expect(result?.count).toBe(1);
  });

  it('registers a COMPASS recipe (4 iron + redstone)', () => {
    const II = BlockType.IRON_INGOT;
    const RD = BlockType.REDSTONE_DUST;
    expect(findRecipe(BlockType.COMPASS)).toBeDefined();
    const result = matchRecipe(
      [
        [II, _, II],
        [_, RD, _],
        [II, _, II],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.COMPASS);
  });

  it('registers a BUCKET recipe (3 iron V)', () => {
    const II = BlockType.IRON_INGOT;
    expect(findRecipe(BlockType.BUCKET)).toBeDefined();
    const result = matchRecipe(
      [
        [II, _, II],
        [_, II, _],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.BUCKET);
    expect(result?.count).toBe(1);
  });

  it('registers a FISHING_ROD recipe (sticks + strings)', () => {
    const S = BlockType.STICK;
    const STR = BlockType.STRING;
    expect(findRecipe(BlockType.FISHING_ROD)).toBeDefined();
    const result = matchRecipe(
      [
        [_, _, S],
        [_, S, STR],
        [S, _, STR],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.FISHING_ROD);
  });

  it('registers a SHEARS recipe (2 iron)', () => {
    const II = BlockType.IRON_INGOT;
    expect(findRecipe(BlockType.SHEARS)).toBeDefined();
    const result = matchRecipe(
      [
        [II, _],
        [_, II],
      ],
      2,
    );
    expect(result?.type).toBe(BlockType.SHEARS);
  });

  it('registers a SADDLE recipe (non-vanilla substitute)', () => {
    const LT = BlockType.LEATHER;
    const II = BlockType.IRON_INGOT;
    expect(findRecipe(BlockType.SADDLE)).toBeDefined();
    const result = matchRecipe(
      [
        [LT, LT, _],
        [II, _, _],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.SADDLE);
  });

  it('registers a GOLDEN_APPLE recipe (8 gold + apple)', () => {
    const GI = BlockType.GOLD_INGOT;
    const AP = BlockType.APPLE;
    expect(findRecipe(BlockType.GOLDEN_APPLE)).toBeDefined();
    const result = matchRecipe(
      [
        [GI, GI, GI],
        [GI, AP, GI],
        [GI, GI, GI],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.GOLDEN_APPLE);
    expect(result?.count).toBe(1);
  });

  it('registers a GOLDEN_CARROT recipe (8 gold + carrot)', () => {
    const GI = BlockType.GOLD_INGOT;
    const CR = BlockType.CARROT;
    expect(findRecipe(BlockType.GOLDEN_CARROT)).toBeDefined();
    const result = matchRecipe(
      [
        [GI, GI, GI],
        [GI, CR, GI],
        [GI, GI, GI],
      ],
      3,
    );
    expect(result?.type).toBe(BlockType.GOLDEN_CARROT);
  });

  it('smelts POTATO → BAKED_POTATO', () => {
    const r = getSmeltingRecipe(BlockType.POTATO);
    expect(r).toBeDefined();
    expect(r?.output).toBe(BlockType.BAKED_POTATO);
    expect(r?.count).toBe(1);
    expect(r?.cookTime).toBe(10);
  });
});

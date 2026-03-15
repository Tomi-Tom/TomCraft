import { describe, it, expect } from 'vitest';
import { matchRecipe } from '../../gameplay/crafting/craftingResolver';
import { BlockType } from '../../world/block/blockType';

describe('CraftingResolver', () => {
  it('matches planks recipe from oak wood', () => {
    const grid: (number | null)[][] = [
      [BlockType.WOOD_OAK, null],
      [null, null],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.PLANKS_OAK);
    expect(result?.count).toBe(4);
  });

  it('matches planks from birch wood', () => {
    const grid: (number | null)[][] = [
      [null, null],
      [BlockType.WOOD_BIRCH, null],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.PLANKS_OAK);
    expect(result?.count).toBe(4);
  });

  it('matches crafting table recipe', () => {
    const P = BlockType.PLANKS_OAK;
    const grid: (number | null)[][] = [
      [P, P],
      [P, P],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.CRAFTING_TABLE);
    expect(result?.count).toBe(1);
  });

  it('returns null for unknown grid', () => {
    const grid: (number | null)[][] = [
      [BlockType.DIRT, BlockType.GRASS],
      [BlockType.SAND, BlockType.GRAVEL],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).toBeNull();
  });

  it('returns null for empty grid', () => {
    const grid: (number | null)[][] = [
      [null, null],
      [null, null],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).toBeNull();
  });

  it('matches sandstone recipe in 2x2', () => {
    const S = BlockType.SAND;
    const grid: (number | null)[][] = [
      [S, S],
      [S, S],
    ];
    const result = matchRecipe(grid, 2);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.SANDSTONE);
  });

  it('matches stone bricks recipe in 3x3 grid', () => {
    const ST = BlockType.STONE;
    const grid: (number | null)[][] = [
      [null, null, null],
      [ST, ST, null],
      [ST, ST, null],
    ];
    const result = matchRecipe(grid, 3);
    expect(result).not.toBeNull();
    expect(result?.type).toBe(BlockType.STONE_BRICKS);
    expect(result?.count).toBe(4);
  });
});

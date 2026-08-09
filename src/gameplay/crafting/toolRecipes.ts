/**
 * @file toolRecipes.ts
 * @description Registers shaped pickaxe, axe, shovel, sword and hoe recipes for every material tier
 * @author Tomi-Tom
 */

import { registerRecipe } from './recipeRegistry';
import type { RecipeCell } from './recipe';
import { BlockType } from '../../world/block/blockType';
import { ItemTag } from '../data/itemTags';

const S = BlockType.STICK;
const _ = null;

function add(grid: RecipeCell[][], type: number): void {
  registerRecipe({ grid, result: { type, count: 1 }, gridSize: 3 });
}

function addPickaxe(m: RecipeCell, id: number): void {
  add(
    [
      [m, m, m],
      [_, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addAxe(m: RecipeCell, id: number): void {
  add(
    [
      [m, m, _],
      [m, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addShovel(m: RecipeCell, id: number): void {
  add(
    [
      [_, m, _],
      [_, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addSword(m: RecipeCell, id: number): void {
  add(
    [
      [_, m, _],
      [_, m, _],
      [_, S, _],
    ],
    id,
  );
}
// Vanilla hoe pattern: 2 material top-row + 2 sticks in an L.
function addHoe(m: RecipeCell, id: number): void {
  add(
    [
      [m, m, _],
      [_, S, _],
      [_, S, _],
    ],
    id,
  );
}

// Legacy tiers (wood/stone/iron/gold/diamond) use baseId+0..3 for
// pickaxe/axe/shovel/sword — the hoe id is passed separately because it
// lives in a different id range (277-281).
function addToolSet(mat: RecipeCell, baseId: number, hoeId?: number): void {
  addPickaxe(mat, baseId);
  addAxe(mat, baseId + 1);
  addShovel(mat, baseId + 2);
  addSword(mat, baseId + 3);
  if (hoeId !== undefined) addHoe(mat, hoeId);
}

// Copper & netherite tiers interleave the hoe before the sword
// (pickaxe/axe/shovel/hoe/sword at baseId+0..4), so the hoe sits at
// baseId+3 and the sword at baseId+4.
function addToolSetWithHoe(mat: RecipeCell, baseId: number): void {
  addPickaxe(mat, baseId);
  addAxe(mat, baseId + 1);
  addShovel(mat, baseId + 2);
  addHoe(mat, baseId + 3);
  addSword(mat, baseId + 4);
}

export function registerToolRecipes(): void {
  // Phase 2.2 adoption: wooden tools accept ANY plank (oak/birch/spruce).
  // The other tiers stay on a single material — there's no INGOT vs INGOT
  // distinction to factor.
  addToolSet({ tag: ItemTag.PLANKS }, BlockType.WOODEN_PICKAXE, BlockType.WOODEN_HOE);
  addToolSet(BlockType.COBBLESTONE, BlockType.STONE_PICKAXE, BlockType.STONE_HOE);
  addToolSet(BlockType.IRON_INGOT, BlockType.IRON_PICKAXE, BlockType.IRON_HOE);
  addToolSet(BlockType.GOLD_INGOT, BlockType.GOLD_PICKAXE, BlockType.GOLD_HOE);
  addToolSet(BlockType.DIAMOND, BlockType.DIAMOND_PICKAXE, BlockType.DIAMOND_HOE);
  // Copper & netherite tool sets — crafted from their ingots (#380-#385).
  addToolSetWithHoe(BlockType.COPPER_INGOT, BlockType.COPPER_PICKAXE);
  addToolSetWithHoe(BlockType.NETHERITE_INGOT, BlockType.NETHERITE_PICKAXE);
}

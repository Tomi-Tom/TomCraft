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

function addToolSet(mat: RecipeCell, baseId: number): void {
  addPickaxe(mat, baseId);
  addAxe(mat, baseId + 1);
  addShovel(mat, baseId + 2);
  addSword(mat, baseId + 3);
}

export function registerToolRecipes(): void {
  // Phase 2.2 adoption: wooden tools accept ANY plank (oak/birch/spruce).
  // The other tiers stay on a single material — there's no INGOT vs INGOT
  // distinction to factor.
  addToolSet({ tag: ItemTag.PLANKS }, BlockType.WOODEN_PICKAXE);
  addToolSet(BlockType.COBBLESTONE, BlockType.STONE_PICKAXE);
  addToolSet(BlockType.IRON_INGOT, BlockType.IRON_PICKAXE);
  addToolSet(BlockType.GOLD_INGOT, BlockType.GOLD_PICKAXE);
  addToolSet(BlockType.DIAMOND, BlockType.DIAMOND_PICKAXE);
}

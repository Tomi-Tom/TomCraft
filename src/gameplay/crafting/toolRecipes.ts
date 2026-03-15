import { registerRecipe } from './recipeRegistry';
import { BlockType } from '../../world/block/blockType';

const S = BlockType.STICK;
const _ = null;

function add(grid: (number | null)[][], type: number): void {
  registerRecipe({ grid, result: { type, count: 1 }, gridSize: 3 });
}

function addPickaxe(m: number, id: number): void {
  add(
    [
      [m, m, m],
      [_, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addAxe(m: number, id: number): void {
  add(
    [
      [m, m, _],
      [m, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addShovel(m: number, id: number): void {
  add(
    [
      [_, m, _],
      [_, S, _],
      [_, S, _],
    ],
    id,
  );
}
function addSword(m: number, id: number): void {
  add(
    [
      [_, m, _],
      [_, m, _],
      [_, S, _],
    ],
    id,
  );
}

function addToolSet(mat: number, baseId: number): void {
  addPickaxe(mat, baseId);
  addAxe(mat, baseId + 1);
  addShovel(mat, baseId + 2);
  addSword(mat, baseId + 3);
}

export function registerToolRecipes(): void {
  const P = BlockType.PLANKS_OAK;
  const CB = BlockType.COBBLESTONE;
  addToolSet(P, BlockType.WOODEN_PICKAXE);
  addToolSet(CB, BlockType.STONE_PICKAXE);
  addToolSet(BlockType.IRON_INGOT, BlockType.IRON_PICKAXE);
  addToolSet(BlockType.GOLD_INGOT, BlockType.GOLD_PICKAXE);
  addToolSet(BlockType.DIAMOND, BlockType.DIAMOND_PICKAXE);
}

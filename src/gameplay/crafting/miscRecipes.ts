import { registerRecipe } from './recipeRegistry';
import { BlockType } from '../../world/block/blockType';

const P = BlockType.PLANKS_OAK;
const S = BlockType.STICK;
const _ = null;

export function registerMiscRecipes(): void {
  const SA = BlockType.SAND;
  const GP = BlockType.GUNPOWDER;
  const OB = BlockType.OBSIDIAN;
  const DI = BlockType.DIAMOND;
  const STR = BlockType.STRING;
  const FL = BlockType.FLINT;
  const FE = BlockType.FEATHER;

  // ── Bow recipe (sticks diagonal + strings vertical right) ──
  registerRecipe({
    grid: [
      [_, S, STR],
      [S, _, STR],
      [_, S, STR],
    ],
    result: { type: BlockType.BOW, count: 1 },
    gridSize: 3,
  });
  // ── Arrow recipe (flint + stick + feather) ──
  registerRecipe({
    grid: [[FL], [S], [FE]],
    result: { type: BlockType.ARROW, count: 4 },
    gridSize: 3,
  });
  // ── TNT recipe (5 gunpowder cross + 4 sand corners) ──
  registerRecipe({
    grid: [
      [SA, GP, SA],
      [GP, GP, GP],
      [SA, GP, SA],
    ],
    result: { type: BlockType.TNT, count: 1 },
    gridSize: 3,
  });
  // ── Enchanting Table recipe ──
  registerRecipe({
    grid: [
      [_, DI, _],
      [OB, P, OB],
      [OB, P, OB],
    ],
    result: { type: BlockType.ENCHANTING_TABLE, count: 1 },
    gridSize: 3,
  });
  // ── Sign recipe (6 planks top 2 rows + 1 stick bottom center) ──
  registerRecipe({
    grid: [
      [P, P, P],
      [P, P, P],
      [_, S, _],
    ],
    result: { type: BlockType.SIGN, count: 3 },
    gridSize: 3,
  });
  // ── Boat recipe (5 planks U-shape) ──
  registerRecipe({
    grid: [
      [P, _, P],
      [P, P, P],
    ],
    result: { type: BlockType.BOAT, count: 1 },
    gridSize: 3,
  });
}

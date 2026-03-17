import { registerRecipe } from './recipeRegistry';
import { BlockType } from '../../world/block/blockType';

const _ = null;
const S = BlockType.STICK;
const CB = BlockType.COBBLESTONE;
const ST = BlockType.STONE;
const P = BlockType.PLANKS_OAK;
const RD = BlockType.REDSTONE_DUST;
const RT = BlockType.REDSTONE_TORCH;
const II = BlockType.IRON_INGOT;
const GI = BlockType.GOLD_INGOT;

function addBothSizes(grid: (number | null)[][], result: { type: number; count: number }): void {
  registerRecipe({ grid, result, gridSize: 2 });
  registerRecipe({ grid, result, gridSize: 3 });
}

function registerSimpleRedstoneRecipes(): void {
  addBothSizes([[RD], [S]], { type: RT, count: 1 });
  addBothSizes([[CB], [S]], { type: BlockType.LEVER, count: 1 });
  addBothSizes([[ST]], { type: BlockType.BUTTON_STONE, count: 1 });
  addBothSizes([[P]], { type: BlockType.BUTTON_WOOD, count: 1 });
  addBothSizes([[ST, ST]], { type: BlockType.PRESSURE_PLATE_STONE, count: 1 });
  addBothSizes([[P, P]], { type: BlockType.PRESSURE_PLATE_WOOD, count: 1 });
}

function registerComplexRedstoneRecipes(): void {
  registerRecipe({
    grid: [
      [RT, RD, RT],
      [ST, ST, ST],
    ],
    result: { type: BlockType.REPEATER, count: 1 },
    gridSize: 3,
  });
  registerRecipe({
    grid: [
      [P, P, P],
      [CB, II, CB],
      [CB, RD, CB],
    ],
    result: { type: BlockType.PISTON, count: 1 },
    gridSize: 3,
  });
  registerRecipe({
    grid: [
      [_, RD, _],
      [RD, BlockType.LANTERN, RD],
      [_, RD, _],
    ],
    result: { type: BlockType.REDSTONE_LAMP, count: 1 },
    gridSize: 3,
  });
}

function registerRailRecipes(): void {
  registerRecipe({
    grid: [
      [II, _, II],
      [II, S, II],
      [II, _, II],
    ],
    result: { type: BlockType.RAIL, count: 16 },
    gridSize: 3,
  });
  registerRecipe({
    grid: [
      [GI, _, GI],
      [GI, S, GI],
      [GI, RD, GI],
    ],
    result: { type: BlockType.POWERED_RAIL, count: 6 },
    gridSize: 3,
  });
}

function registerDoorRedstoneRecipes(): void {
  registerRecipe({
    grid: [
      [II, II],
      [II, II],
      [II, II],
    ],
    result: { type: BlockType.IRON_DOOR, count: 1 },
    gridSize: 3,
  });
  registerRecipe({
    grid: [
      [P, P],
      [P, P],
      [P, P],
    ],
    result: { type: BlockType.TRAPDOOR_OAK, count: 2 },
    gridSize: 3,
  });
}

export function registerRedstoneRecipes(): void {
  registerSimpleRedstoneRecipes();
  registerComplexRedstoneRecipes();
  registerRailRecipes();
  registerDoorRedstoneRecipes();
}

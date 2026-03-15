import type { Recipe } from './recipe';
import { BlockType } from '../../world/block/blockType';

const P = BlockType.PLANKS_OAK;
const CB = BlockType.COBBLESTONE;
const S = BlockType.STICK;
const _ = null;

const recipes: Recipe[] = [];

export function getAllRecipes(): readonly Recipe[] {
  return recipes;
}

export function registerRecipe(recipe: Recipe): void {
  recipes.push(recipe);
}

function add(
  grid: (number | null)[][],
  result: { type: number; count: number },
  gridSize: 2 | 3,
): void {
  recipes.push({ grid, result, gridSize });
}

function addBoth(grid: (number | null)[][], result: { type: number; count: number }): void {
  add(grid, result, 2);
  add(grid, result, 3);
}

function addToolSet(mat: number, material: string, baseId: number): void {
  addPickaxe(mat, baseId);
  addAxe(mat, baseId + 1);
  addShovel(mat, baseId + 2);
  addSword(mat, baseId + 3);
  void material;
}

function addPickaxe(m: number, id: number): void {
  add(
    [
      [m, m, m],
      [_, S, _],
      [_, S, _],
    ],
    { type: id, count: 1 },
    3,
  );
}
function addAxe(m: number, id: number): void {
  add(
    [
      [m, m, _],
      [m, S, _],
      [_, S, _],
    ],
    { type: id, count: 1 },
    3,
  );
}
function addShovel(m: number, id: number): void {
  add(
    [
      [_, m, _],
      [_, S, _],
      [_, S, _],
    ],
    { type: id, count: 1 },
    3,
  );
}
function addSword(m: number, id: number): void {
  add(
    [
      [_, m, _],
      [_, m, _],
      [_, S, _],
    ],
    { type: id, count: 1 },
    3,
  );
}

// ── Wood → Planks ──
addBoth([[BlockType.WOOD_OAK]], { type: P, count: 4 });
addBoth([[BlockType.WOOD_BIRCH]], { type: P, count: 4 });
addBoth([[BlockType.WOOD_SPRUCE]], { type: P, count: 4 });

// ── Planks → Sticks ──
addBoth([[P], [P]], { type: S, count: 4 });

// ── Planks → Crafting Table (2x2) ──
addBoth(
  [
    [P, P],
    [P, P],
  ],
  { type: BlockType.CRAFTING_TABLE, count: 1 },
);
// ── Sand → Sandstone (2x2) ──
const SA = BlockType.SAND;
addBoth(
  [
    [SA, SA],
    [SA, SA],
  ],
  { type: BlockType.SANDSTONE, count: 1 },
);
// ── Stone → Stone Bricks (2x2) ──
const ST0 = BlockType.STONE;
addBoth(
  [
    [ST0, ST0],
    [ST0, ST0],
  ],
  { type: BlockType.STONE_BRICKS, count: 4 },
);
// ── Coal Block (9 coal → obsidian placeholder) ──
const C = BlockType.COAL;
add(
  [
    [C, C, C],
    [C, C, C],
    [C, C, C],
  ],
  { type: BlockType.OBSIDIAN, count: 1 },
  3,
);

// ── Tool recipes ──
addToolSet(P, 'wood', BlockType.WOODEN_PICKAXE);
addToolSet(CB, 'stone', BlockType.STONE_PICKAXE);
addToolSet(BlockType.IRON_INGOT, 'iron', BlockType.IRON_PICKAXE);
addToolSet(BlockType.GOLD_INGOT, 'gold', BlockType.GOLD_PICKAXE);
addToolSet(BlockType.DIAMOND, 'diamond', BlockType.DIAMOND_PICKAXE);

// ── Torch recipe (coal + stick) ──
addBoth([[C], [S]], { type: BlockType.TORCH, count: 4 });

// ── Chest recipe (8 planks ring) ──
add(
  [
    [P, P, P],
    [P, _, P],
    [P, P, P],
  ],
  { type: BlockType.CHEST, count: 1 },
  3,
);
// ── Furnace recipe (8 cobblestone ring) ──
add(
  [
    [CB, CB, CB],
    [CB, _, CB],
    [CB, CB, CB],
  ],
  { type: BlockType.FURNACE, count: 1 },
  3,
);
// ── Door recipes (2 columns of 3 planks) ──
add(
  [
    [P, P],
    [P, P],
    [P, P],
  ],
  { type: BlockType.DOOR_OAK, count: 3 },
  3,
);
const PB = BlockType.PLANKS_BIRCH;
add(
  [
    [PB, PB],
    [PB, PB],
    [PB, PB],
  ],
  { type: BlockType.DOOR_BIRCH, count: 3 },
  3,
);
const PS = BlockType.PLANKS_SPRUCE;
add(
  [
    [PS, PS],
    [PS, PS],
    [PS, PS],
  ],
  { type: BlockType.DOOR_SPRUCE, count: 3 },
  3,
);

// ── Slab recipes (3 across bottom row) ──
add([[P, P, P]], { type: BlockType.SLAB_OAK, count: 6 }, 3);
const ST = BlockType.STONE;
add([[ST, ST, ST]], { type: BlockType.SLAB_STONE, count: 6 }, 3);
add([[CB, CB, CB]], { type: BlockType.SLAB_COBBLE, count: 6 }, 3);

// ── Stair recipes (L-shape) ──
add(
  [
    [P, _, _],
    [P, P, _],
    [P, P, P],
  ],
  { type: BlockType.STAIRS_OAK, count: 4 },
  3,
);
add(
  [
    [ST, _, _],
    [ST, ST, _],
    [ST, ST, ST],
  ],
  { type: BlockType.STAIRS_STONE, count: 4 },
  3,
);
add(
  [
    [CB, _, _],
    [CB, CB, _],
    [CB, CB, CB],
  ],
  { type: BlockType.STAIRS_COBBLE, count: 4 },
  3,
);
// ── Bed recipe (3 wool + 3 planks) ──
const W = BlockType.WOOL;
add(
  [
    [W, W, W],
    [P, P, P],
  ],
  { type: BlockType.BED_HEAD, count: 1 },
  3,
);

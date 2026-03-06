import { BlockType } from './chunk';
import type { ItemStack } from '../ui/inventory';

// ─── Recipe definitions ───────────────────────────────────────────────────────

// Shaped recipe: `pattern` is a 2D array (rows × cols), already compact.
// `mirror: true` also checks the horizontally mirrored variant.
interface ShapedRecipe {
  kind:    'shaped';
  pattern: (BlockType | null)[][];
  output:  BlockType;
  count:   number;
  mirror?: boolean;
}

// Shapeless recipe: order-independent multiset match.
interface ShapelessRecipe {
  kind:   'shapeless';
  inputs: BlockType[];
  output: BlockType;
  count:  number;
}

type Recipe = ShapedRecipe | ShapelessRecipe;

// ─── Ingredient aliases ───────────────────────────────────────────────────────

const P  = BlockType.OAK_PLANKS;
const S  = BlockType.STICK;
const CB = BlockType.COBBLESTONE;  // stone tools use cobblestone in Minecraft
const II = BlockType.IRON_INGOT;
const GI = BlockType.GOLD_INGOT;
const D  = BlockType.DIAMOND;
const _  = null;

// ─── Shared basic recipes (work in both 2×2 and 3×3) ────────────────────────

const BASIC: Recipe[] = [
  // Any wood log → 4 planks
  { kind: 'shapeless', inputs: [BlockType.WOOD],        output: BlockType.OAK_PLANKS, count: 4 },
  { kind: 'shapeless', inputs: [BlockType.BIRCH_WOOD],  output: BlockType.OAK_PLANKS, count: 4 },
  { kind: 'shapeless', inputs: [BlockType.SPRUCE_WOOD], output: BlockType.OAK_PLANKS, count: 4 },

  // 2 planks (vertical column) → 4 sticks
  { kind: 'shaped', pattern: [[P], [P]], output: BlockType.STICK, count: 4 },

  // 4 planks (2×2) → 1 crafting table
  { kind: 'shaped', pattern: [[P, P], [P, P]], output: BlockType.CRAFTING_TABLE, count: 1 },

  // 4 sand (2×2) → 1 sandstone
  { kind: 'shaped',
    pattern: [[BlockType.SAND, BlockType.SAND], [BlockType.SAND, BlockType.SAND]],
    output: BlockType.SANDSTONE, count: 1 },

  // 4 stone (2×2) → 4 stone bricks
  { kind: 'shaped',
    pattern: [[BlockType.STONE, BlockType.STONE], [BlockType.STONE, BlockType.STONE]],
    output: BlockType.STONE_BRICKS, count: 4 },

  // Sand → glass  (smelting substitute, no furnace yet)
  { kind: 'shapeless', inputs: [BlockType.SAND], output: BlockType.GLASS, count: 1 },

  // Ore smelting substitutes (1 ore → 1 ingot/gem, no furnace needed)
  { kind: 'shapeless', inputs: [BlockType.IRON_ORE],    output: BlockType.IRON_INGOT, count: 1 },
  { kind: 'shapeless', inputs: [BlockType.GOLD_ORE],    output: BlockType.GOLD_INGOT, count: 1 },
  { kind: 'shapeless', inputs: [BlockType.DIAMOND_ORE], output: BlockType.DIAMOND,    count: 1 },
];

// ─── 3×3-only tool recipes ────────────────────────────────────────────────────

const TOOLS: Recipe[] = [
  // ── Wooden tools ─────────────────────────────────────────────────────────────
  // Pickaxe:  P P P
  //           _ S _
  //           _ S _
  { kind: 'shaped', pattern: [[P, P, P], [_, S, _], [_, S, _]], output: BlockType.WOODEN_PICKAXE, count: 1 },

  // Axe:      P P _      _ P P
  //           P S _  or  _ S P
  //           _ S _      _ S _
  { kind: 'shaped', pattern: [[P, P, _], [P, S, _], [_, S, _]], output: BlockType.WOODEN_AXE, count: 1, mirror: true },

  // Sword:    _ P _
  //           _ P _
  //           _ S _
  { kind: 'shaped', pattern: [[_, P, _], [_, P, _], [_, S, _]], output: BlockType.WOODEN_SWORD, count: 1 },

  // Shovel:   _ P _
  //           _ S _
  //           _ S _
  { kind: 'shaped', pattern: [[P],  [S], [S]], output: BlockType.WOODEN_SHOVEL, count: 1 },

  // ── Stone tools (use cobblestone, like Minecraft) ─────────────────────────
  { kind: 'shaped', pattern: [[CB, CB, CB], [_, S, _], [_, S, _]], output: BlockType.STONE_PICKAXE, count: 1 },
  { kind: 'shaped', pattern: [[CB, CB, _], [CB, S, _], [_, S, _]], output: BlockType.STONE_AXE,     count: 1, mirror: true },
  { kind: 'shaped', pattern: [[_, CB, _], [_, CB, _], [_, S, _]],  output: BlockType.STONE_SWORD,   count: 1 },
  { kind: 'shaped', pattern: [[CB], [S], [S]],                      output: BlockType.STONE_SHOVEL,  count: 1 },

  // ── Iron tools ────────────────────────────────────────────────────────────
  { kind: 'shaped', pattern: [[II, II, II], [_, S, _], [_, S, _]], output: BlockType.IRON_PICKAXE,  count: 1 },
  { kind: 'shaped', pattern: [[II, II, _], [II, S, _], [_, S, _]], output: BlockType.IRON_AXE,      count: 1, mirror: true },
  { kind: 'shaped', pattern: [[_, II, _], [_, II, _], [_, S, _]],  output: BlockType.IRON_SWORD,    count: 1 },
  { kind: 'shaped', pattern: [[II], [S], [S]],                      output: BlockType.IRON_SHOVEL,   count: 1 },

  // ── Gold tools ────────────────────────────────────────────────────────────
  { kind: 'shaped', pattern: [[GI, GI, GI], [_, S, _], [_, S, _]], output: BlockType.GOLD_PICKAXE,  count: 1 },
  { kind: 'shaped', pattern: [[GI, GI, _], [GI, S, _], [_, S, _]], output: BlockType.GOLD_AXE,      count: 1, mirror: true },
  { kind: 'shaped', pattern: [[_, GI, _], [_, GI, _], [_, S, _]],  output: BlockType.GOLD_SWORD,    count: 1 },
  { kind: 'shaped', pattern: [[GI], [S], [S]],                      output: BlockType.GOLD_SHOVEL,   count: 1 },

  // ── Diamond tools ─────────────────────────────────────────────────────────
  { kind: 'shaped', pattern: [[D, D, D], [_, S, _], [_, S, _]], output: BlockType.DIAMOND_PICKAXE, count: 1 },
  { kind: 'shaped', pattern: [[D, D, _], [D, S, _], [_, S, _]], output: BlockType.DIAMOND_AXE,     count: 1, mirror: true },
  { kind: 'shaped', pattern: [[_, D, _], [_, D, _], [_, S, _]], output: BlockType.DIAMOND_SWORD,   count: 1 },
  { kind: 'shaped', pattern: [[D], [S], [S]],                    output: BlockType.DIAMOND_SHOVEL,  count: 1 },
];

// ─── Per-grid recipe tables ───────────────────────────────────────────────────

const RECIPES_2x2: Recipe[] = BASIC;
const RECIPES_3x3: Recipe[] = [...BASIC, ...TOOLS];

// ─── Compact grid helper ──────────────────────────────────────────────────────
// Strips empty border rows and columns, returning the minimal bounding rectangle.

function compactGrid(flat: (BlockType | null)[], cols: number): (BlockType | null)[][] {
  const rows = flat.length / cols;
  let mat: (BlockType | null)[][] = [];
  for (let r = 0; r < rows; r++) mat.push(flat.slice(r * cols, (r + 1) * cols) as (BlockType | null)[]);

  // Trim empty rows top / bottom
  while (mat.length && mat[0].every(c => c === null))          mat.shift();
  while (mat.length && mat[mat.length - 1].every(c => c === null)) mat.pop();
  if (!mat.length) return [];

  // Find left/right bounds
  let minC = cols, maxC = -1;
  for (const row of mat) {
    for (let c = 0; c < cols; c++) {
      if (row[c] !== null) { if (c < minC) minC = c; if (c > maxC) maxC = c; }
    }
  }
  if (maxC < 0) return [];
  return mat.map(row => row.slice(minC, maxC + 1));
}

// ─── Matching ─────────────────────────────────────────────────────────────────

function gridsEqual(a: (BlockType | null)[][], b: (BlockType | null)[][]): boolean {
  if (a.length !== b.length) return false;
  for (let r = 0; r < a.length; r++) {
    if (a[r].length !== b[r].length) return false;
    for (let c = 0; c < a[r].length; c++) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

function mirrorH(pattern: (BlockType | null)[][]): (BlockType | null)[][] {
  return pattern.map(row => [...row].reverse());
}

function match(recipes: Recipe[], flat: (BlockType | null)[], cols: number): ItemStack | null {
  const gridCompact = compactGrid(flat, cols);

  for (const r of recipes) {
    if (r.kind === 'shaped') {
      if (gridsEqual(gridCompact, r.pattern)) return { type: r.output, count: r.count };
      if (r.mirror && gridsEqual(gridCompact, mirrorH(r.pattern))) return { type: r.output, count: r.count };
    } else {
      const items = flat.filter((x): x is BlockType => x !== null);
      if (items.length !== r.inputs.length) continue;
      const sg = [...items].sort((a, b) => a - b);
      const si = [...r.inputs].sort((a, b) => a - b);
      if (sg.every((v, i) => v === si[i])) return { type: r.output, count: r.count };
    }
  }
  return null;
}

export function matchRecipe2x2(grid: (BlockType | null)[]): ItemStack | null {
  return match(RECIPES_2x2, grid, 2);
}

export function matchRecipe3x3(grid: (BlockType | null)[]): ItemStack | null {
  return match(RECIPES_3x3, grid, 3);
}

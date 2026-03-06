import { BlockType } from './chunk';

// ─── Recipe types ─────────────────────────────────────────────────────────────

/** Shaped: all 4 grid positions must match exactly (null = empty). */
interface ShapedRecipe {
  kind:   'shaped';
  inputs: (BlockType | null)[];  // 4 entries: [TL, TR, BL, BR]
  output: BlockType;
}

/** Shapeless: grid must contain exactly these items in any positions. */
interface ShapelessRecipe {
  kind:   'shapeless';
  inputs: BlockType[];           // no nulls, sorted order doesn't matter
  output: BlockType;
}

type Recipe = ShapedRecipe | ShapelessRecipe;

// ─── Recipe table ─────────────────────────────────────────────────────────────

const RECIPES: Recipe[] = [
  // ── Shaped ─────────────────────────────────────────────────────────────────

  // 4× SAND (2×2) → SANDSTONE
  {
    kind:   'shaped',
    inputs: [BlockType.SAND, BlockType.SAND, BlockType.SAND, BlockType.SAND],
    output: BlockType.SANDSTONE,
  },
  // 4× STONE (2×2) → STONE_BRICKS
  {
    kind:   'shaped',
    inputs: [BlockType.STONE, BlockType.STONE, BlockType.STONE, BlockType.STONE],
    output: BlockType.STONE_BRICKS,
  },
  // 4× COBBLESTONE (2×2) → 1× STONE (re-smelt shortcut)
  {
    kind:   'shaped',
    inputs: [
      BlockType.COBBLESTONE, BlockType.COBBLESTONE,
      BlockType.COBBLESTONE, BlockType.COBBLESTONE,
    ],
    output: BlockType.STONE,
  },

  // ── Shapeless ──────────────────────────────────────────────────────────────

  // 1× any wood log → OAK_PLANKS
  { kind: 'shapeless', inputs: [BlockType.WOOD],        output: BlockType.OAK_PLANKS },
  { kind: 'shapeless', inputs: [BlockType.BIRCH_WOOD],  output: BlockType.OAK_PLANKS },
  { kind: 'shapeless', inputs: [BlockType.SPRUCE_WOOD], output: BlockType.OAK_PLANKS },

  // 1× SAND → GLASS
  { kind: 'shapeless', inputs: [BlockType.SAND], output: BlockType.GLASS },

  // 1× RED_SAND → RED_SANDSTONE (same block for now — let's keep it OAK_PLANKS for fun)
  // 2× DIRT in any pattern → COARSE_DIRT? (no such block) — skip
];

// ─── Matching ─────────────────────────────────────────────────────────────────

/**
 * Given a 4-slot craft grid [TL, TR, BL, BR], returns the matching output
 * or null if no recipe matches.
 * Shaped recipes are checked first (exact match wins over shapeless).
 */
export function matchRecipe(grid: (BlockType | null)[]): BlockType | null {
  for (const r of RECIPES) {
    if (r.kind === 'shaped') {
      if (
        grid[0] === r.inputs[0] &&
        grid[1] === r.inputs[1] &&
        grid[2] === r.inputs[2] &&
        grid[3] === r.inputs[3]
      ) return r.output;
    } else {
      const items = grid.filter((x): x is BlockType => x !== null);
      if (items.length !== r.inputs.length) continue;
      const sortedGrid   = [...items].sort((a, b) => a - b);
      const sortedInputs = [...r.inputs].sort((a, b) => a - b);
      if (sortedGrid.every((v, i) => v === sortedInputs[i])) return r.output;
    }
  }
  return null;
}

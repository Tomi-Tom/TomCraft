/**
 * @file miscRecipes.ts
 * @description Registers bow, arrow, TNT, sign, boat plus food and tool item shaped recipes
 * @author Tomi-Tom
 */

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

  registerFoodItemRecipes();
  registerToolItemRecipes();
}

// ── Roadmap food item recipes (#387-#447) ────────────────────────────────────
// Ingredients verified against blockType.ts. Skipped recipes (missing
// ingredient) are documented in the task report, not here.
function registerFoodItemRecipes(): void {
  const WH = BlockType.WHEAT;
  const MK = BlockType.MILK_BUCKET;
  const EG = BlockType.EGG;
  const SG = BlockType.SUGAR;

  // CAKE — 3 milk bottom, sugar+egg+sugar middle, 3 wheat top (vanilla simplified)
  registerRecipe({
    grid: [
      [WH, WH, WH],
      [SG, EG, SG],
      [MK, MK, MK],
    ],
    result: { type: BlockType.CAKE, count: 1 },
    gridSize: 3,
  });
  // COOKIE — 2 wheat + 1 sugar (no cocoa; substitute) → 8
  registerRecipe({
    grid: [
      [WH, WH],
      [WH, SG],
    ],
    result: { type: BlockType.COOKIE, count: 8 },
    gridSize: 2,
  });
  // SUGAR — 1 wheat → 1 sugar (no sugar cane; substitute)
  registerRecipe({
    grid: [[WH]],
    result: { type: BlockType.SUGAR, count: 1 },
    gridSize: 2,
  });
  // GOLDEN_APPLE — 8 gold ingot around 1 apple (vanilla exact)
  const GI = BlockType.GOLD_INGOT;
  const AP = BlockType.APPLE;
  registerRecipe({
    grid: [
      [GI, GI, GI],
      [GI, AP, GI],
      [GI, GI, GI],
    ],
    result: { type: BlockType.GOLDEN_APPLE, count: 1 },
    gridSize: 3,
  });
  // GOLDEN_CARROT — 8 gold ingot around 1 carrot (vanilla exact)
  const CR = BlockType.CARROT;
  registerRecipe({
    grid: [
      [GI, GI, GI],
      [GI, CR, GI],
      [GI, GI, GI],
    ],
    result: { type: BlockType.GOLDEN_CARROT, count: 1 },
    gridSize: 3,
  });
}

// ── Roadmap tool/misc item recipes (#387-#447) ───────────────────────────────
function registerToolItemRecipes(): void {
  const II = BlockType.IRON_INGOT;
  const RD = BlockType.REDSTONE_DUST;
  const STR = BlockType.STRING;
  const FL = BlockType.FLINT;

  // FLINT_AND_STEEL — flint + iron ingot
  registerRecipe({
    grid: [[II, FL]],
    result: { type: BlockType.FLINT_AND_STEEL, count: 1 },
    gridSize: 2,
  });
  // COMPASS — 4 iron ingot around redstone dust
  registerRecipe({
    grid: [
      [II, _, II],
      [_, RD, _],
      [II, _, II],
    ],
    result: { type: BlockType.COMPASS, count: 1 },
    gridSize: 3,
  });
  // BUCKET — 3 iron ingot V-shape
  registerRecipe({
    grid: [
      [II, _, II],
      [_, II, _],
    ],
    result: { type: BlockType.BUCKET, count: 1 },
    gridSize: 3,
  });
  // FISHING_ROD — 2 sticks + 2 strings diagonal
  registerRecipe({
    grid: [
      [_, _, S],
      [_, S, STR],
      [S, _, STR],
    ],
    result: { type: BlockType.FISHING_ROD, count: 1 },
    gridSize: 3,
  });
  // SHEARS — 2 iron ingot
  registerRecipe({
    grid: [
      [II, _],
      [_, II],
    ],
    result: { type: BlockType.SHEARS, count: 1 },
    gridSize: 2,
  });
  // SADDLE — non-vanilla substitute (leather + leather + iron ingot)
  const LT = BlockType.LEATHER;
  registerRecipe({
    grid: [
      [LT, LT, _],
      [II, _, _],
    ],
    result: { type: BlockType.SADDLE, count: 1 },
    gridSize: 3,
  });
}

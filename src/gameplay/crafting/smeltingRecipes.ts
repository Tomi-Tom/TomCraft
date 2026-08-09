/**
 * @file smeltingRecipes.ts
 * @description Furnace smelting map (input to output and cook time) and per-item fuel burn durations
 * @author Tomi-Tom
 */

// ─── Smelting recipes and fuel durations ─────────────────────────────────────
import { BlockType } from '../../world/block/blockType';

export interface SmeltingRecipe {
  output: number;
  count: number;
  cookTime: number; // seconds
}

const smeltingMap = new Map<number, SmeltingRecipe>();

function addSmelt(input: number, output: number, count: number, cookTime: number): void {
  smeltingMap.set(input, { output, count, cookTime });
}

addSmelt(BlockType.IRON_ORE, BlockType.IRON_INGOT, 1, 10);
addSmelt(BlockType.GOLD_ORE, BlockType.GOLD_INGOT, 1, 10);
addSmelt(BlockType.SAND, BlockType.GLASS, 1, 10);
addSmelt(BlockType.COBBLESTONE, BlockType.STONE, 1, 10);
addSmelt(BlockType.WOOD_OAK, BlockType.COAL, 1, 10);
addSmelt(BlockType.WOOD_BIRCH, BlockType.COAL, 1, 10);
addSmelt(BlockType.WOOD_SPRUCE, BlockType.COAL, 1, 10);
addSmelt(BlockType.RAW_BEEF, BlockType.COOKED_BEEF, 1, 10);
addSmelt(BlockType.RAW_PORK, BlockType.COOKED_PORK, 1, 10);
addSmelt(BlockType.RAW_CHICKEN, BlockType.COOKED_CHICKEN, 1, 10);
// NETHERITE_INGOT substitute (#380-#385): vanilla smelts 4 netherite_scrap +
// 4 gold_ingot in a crafting grid. This engine has no netherite_scrap, so
// smelting a NETHERITE_BLOCK (BlockType.NETHERITE_BLOCK=181) yields one
// NETHERITE_INGOT. Non-vanilla but self-consistent for this engine.
addSmelt(BlockType.NETHERITE_BLOCK, BlockType.NETHERITE_INGOT, 1, 10);
// Note: COPPER_INGOT has no smelting source yet (copper_ore block is not
// implemented as a minable block). It will be obtainable once copper ore
// mining is added in a later roadmap step.

// ── Roadmap food smelting (#387-#447) ──────────────────────────────────────
addSmelt(BlockType.POTATO, BlockType.BAKED_POTATO, 1, 10);

export function getSmeltingRecipe(input: number): SmeltingRecipe | undefined {
  return smeltingMap.get(input);
}

// ── Fuel durations (in seconds) ──────────────────────────────────────────────

const fuelMap = new Map<number, number>();

function addFuel(type: number, seconds: number): void {
  fuelMap.set(type, seconds);
}

addFuel(BlockType.COAL, 80);
addFuel(BlockType.PLANKS_OAK, 15);
addFuel(BlockType.PLANKS_BIRCH, 15);
addFuel(BlockType.PLANKS_SPRUCE, 15);
addFuel(BlockType.WOOD_OAK, 15);
addFuel(BlockType.WOOD_BIRCH, 15);
addFuel(BlockType.WOOD_SPRUCE, 15);
addFuel(BlockType.STICK, 5);
addFuel(BlockType.FENCE, 15);

export function getFuelDuration(type: number): number {
  return fuelMap.get(type) ?? 0;
}

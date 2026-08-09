/**
 * @file armorRecipes.ts
 * @description Registers 3x3 shaped armor recipes for leather, iron, gold and diamond sets
 * @author Tomi-Tom
 */

import { registerRecipe } from './recipeRegistry';
import { BlockType } from '../../world/block/blockType';

const _ = null;

function addArmor(m: number, h: number, c: number, l: number, b: number): void {
  const grid3 = (g: (number | null)[][]): ReturnType<typeof Object> => ({
    grid: g,
    result: { type: 0, count: 1 },
    gridSize: 3 as const,
  });
  const helmet = grid3([
    [m, m, m],
    [m, _, m],
    [_, _, _],
  ]);
  helmet.result.type = h;
  registerRecipe(helmet);
  const chest = grid3([
    [m, _, m],
    [m, m, m],
    [m, m, m],
  ]);
  chest.result.type = c;
  registerRecipe(chest);
  const legs = grid3([
    [m, m, m],
    [m, _, m],
    [m, _, m],
  ]);
  legs.result.type = l;
  registerRecipe(legs);
  const boots = grid3([
    [_, _, _],
    [m, _, m],
    [m, _, m],
  ]);
  boots.result.type = b;
  registerRecipe(boots);
}

export function registerArmorRecipes(): void {
  const LT = BlockType.LEATHER;
  addArmor(
    LT,
    BlockType.LEATHER_HELMET,
    BlockType.LEATHER_CHESTPLATE,
    BlockType.LEATHER_LEGGINGS,
    BlockType.LEATHER_BOOTS,
  );
  const IR = BlockType.IRON_INGOT;
  addArmor(
    IR,
    BlockType.IRON_HELMET,
    BlockType.IRON_CHESTPLATE,
    BlockType.IRON_LEGGINGS,
    BlockType.IRON_BOOTS,
  );
  const GI = BlockType.GOLD_INGOT;
  addArmor(
    GI,
    BlockType.GOLD_HELMET,
    BlockType.GOLD_CHESTPLATE,
    BlockType.GOLD_LEGGINGS,
    BlockType.GOLD_BOOTS,
  );
  const DI = BlockType.DIAMOND;
  addArmor(
    DI,
    BlockType.DIAMOND_HELMET,
    BlockType.DIAMOND_CHESTPLATE,
    BlockType.DIAMOND_LEGGINGS,
    BlockType.DIAMOND_BOOTS,
  );
}

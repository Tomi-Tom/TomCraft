/**
 * @file craftingResolver.ts
 * @description Matches a crafting grid against registered recipes, trimming empty rows and trying mirrors
 * @author Tomi-Tom
 */

import { getAllRecipes } from './recipeRegistry';
import { isTagCell, type RecipeCell } from './recipe';
import { hasTag } from '../data/itemTags';

export interface CraftResult {
  type: number;
  count: number;
}

/** The user-facing grid is always concrete BlockType ids (or null). The
 *  recipe-side grid may contain TagSlots ({ tag: ItemTag }) introduced in
 *  Phase 2.2 — a TagSlot accepts any item carrying that tag. */
export function matchRecipe(grid: (number | null)[][], gridSize: 2 | 3): CraftResult | null {
  const compact = compactConcreteGrid(grid);
  if (compact.length === 0) return null;

  const recipes = getAllRecipes();
  for (const recipe of recipes) {
    if (recipe.gridSize !== gridSize) continue;
    const compactRecipe = compactRecipeGrid(recipe.grid);
    if (gridsMatch(compact, compactRecipe)) {
      return { type: recipe.result.type, count: recipe.result.count };
    }
    if (gridsMatch(compact, mirrorGrid(compactRecipe))) {
      return { type: recipe.result.type, count: recipe.result.count };
    }
  }
  return null;
}

function isEmpty(cell: RecipeCell | number | null): boolean {
  return cell === null;
}

function compactConcreteGrid(grid: (number | null)[][]): (number | null)[][] {
  return compactGridGeneric(grid) as (number | null)[][];
}

function compactRecipeGrid(grid: RecipeCell[][]): RecipeCell[][] {
  return compactGridGeneric(grid) as RecipeCell[][];
}

function compactGridGeneric(grid: (RecipeCell | null)[][]): (RecipeCell | null)[][] {
  const rows = grid.filter((row) => row.some((cell) => !isEmpty(cell)));
  if (rows.length === 0) return [];

  const cols = rows[0].length;
  let minC = cols;
  let maxC = -1;

  for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      if (!isEmpty(row[c])) {
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }
  if (maxC < 0) return [];
  return rows.map((row) => row.slice(minC, maxC + 1));
}

function cellMatches(input: number | null, recipeCell: RecipeCell): boolean {
  if (recipeCell === null) return input === null;
  if (input === null) return false;
  if (isTagCell(recipeCell)) return hasTag(input, recipeCell.tag);
  return input === recipeCell;
}

function gridsMatch(input: (number | null)[][], recipe: RecipeCell[][]): boolean {
  if (input.length !== recipe.length) return false;
  for (let r = 0; r < input.length; r++) {
    if (input[r].length !== recipe[r].length) return false;
    for (let c = 0; c < input[r].length; c++) {
      if (!cellMatches(input[r][c], recipe[r][c])) return false;
    }
  }
  return true;
}

function mirrorGrid(grid: RecipeCell[][]): RecipeCell[][] {
  return grid.map((row) => [...row].reverse());
}

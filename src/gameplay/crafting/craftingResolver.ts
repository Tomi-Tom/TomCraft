import { getAllRecipes } from './recipeRegistry';

export interface CraftResult {
  type: number;
  count: number;
}

export function matchRecipe(grid: (number | null)[][], gridSize: 2 | 3): CraftResult | null {
  const compact = compactGrid(grid);
  if (compact.length === 0) return null;

  const recipes = getAllRecipes();
  for (const recipe of recipes) {
    if (recipe.gridSize !== gridSize) continue;
    const compactRecipe = compactGrid(recipe.grid);
    if (gridsMatch(compact, compactRecipe)) {
      return { type: recipe.result.type, count: recipe.result.count };
    }
    if (gridsMatch(compact, mirrorGrid(compactRecipe))) {
      return { type: recipe.result.type, count: recipe.result.count };
    }
  }
  return null;
}

function compactGrid(grid: (number | null)[][]): (number | null)[][] {
  const rows = grid.filter((row) => row.some((cell) => cell !== null));
  if (rows.length === 0) return [];

  const cols = rows[0].length;
  let minC = cols;
  let maxC = -1;

  for (const row of rows) {
    for (let c = 0; c < row.length; c++) {
      if (row[c] !== null) {
        if (c < minC) minC = c;
        if (c > maxC) maxC = c;
      }
    }
  }

  if (maxC < 0) return [];
  return rows.map((row) => row.slice(minC, maxC + 1));
}

function gridsMatch(a: (number | null)[][], b: (number | null)[][]): boolean {
  if (a.length !== b.length) return false;
  for (let r = 0; r < a.length; r++) {
    if (a[r].length !== b[r].length) return false;
    for (let c = 0; c < a[r].length; c++) {
      if (a[r][c] !== b[r][c]) return false;
    }
  }
  return true;
}

function mirrorGrid(grid: (number | null)[][]): (number | null)[][] {
  return grid.map((row) => [...row].reverse());
}

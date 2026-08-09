/**
 * @file recipe.ts
 * @description Recipe types: grid cells as block ids, item-tag slots or empty, with tag-cell guard
 * @author Tomi-Tom
 */

import type { ItemTag } from '../data/itemTags';

/** Grid cell may be:
 *   - a BlockType id → exact match
 *   - { tag: ItemTag } → any item carrying the tag matches (Phase 2.2)
 *   - null → empty
 */
export type RecipeCell = number | { tag: ItemTag } | null;

export interface Recipe {
  grid: RecipeCell[][];
  result: { type: number; count: number };
  gridSize: 2 | 3;
}

export function isTagCell(cell: RecipeCell): cell is { tag: ItemTag } {
  return cell !== null && typeof cell === 'object' && 'tag' in cell;
}

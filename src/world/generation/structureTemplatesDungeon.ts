/**
 * @file structureTemplatesDungeon.ts
 * @description Three underground dungeon layouts (two-room, L-shaped, circular) with spawners and chests
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, hollowBox, box } from './structureBlueprints';

export function buildDungeon(hash: number, baseY: number): StructureBlock[] {
  const variant = ((hash >>> 0) % 3) as 0 | 1 | 2;
  switch (variant) {
    case 0:
      return buildDungeonA(baseY);
    case 1:
      return buildDungeonB(baseY);
    case 2:
      return buildDungeonC(baseY);
  }
}

/** Variant A: 2-room dungeon */
function buildDungeonA(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY,
    y1 = baseY + 4;
  dungeonARooms(b, y0, y1);
  dungeonADetails(b, y0, y1);
  return b;
}

function dungeonARooms(b: StructureBlock[], y0: number, y1: number): void {
  hollowBox(b, -3, y0, -2, 3, y1, 2, BlockType.COBBLESTONE);
  box(b, -2, y0 + 1, -1, 2, y0 + 3, 1, BlockType.AIR);
  hollowBox(b, 4, y0, -2, 8, y1, 2, BlockType.COBBLESTONE);
  box(b, 5, y0 + 1, -1, 7, y0 + 3, 1, BlockType.AIR);
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 3, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 4, ry: y0 + dy, rz: 0, type: BlockType.AIR });
    b.push({ rx: 3, ry: y0 + dy, rz: -1, type: BlockType.AIR });
    b.push({ rx: 4, ry: y0 + dy, rz: -1, type: BlockType.AIR });
  }
}

function dungeonADetails(b: StructureBlock[], y0: number, y1: number): void {
  for (const [cx, cz] of [
    [-3, -2],
    [-3, 2],
    [3, -2],
    [3, 2],
    [4, -2],
    [4, 2],
    [8, -2],
    [8, 2],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });
  b.push({ rx: -2, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 5, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 7, ry: y0 + 2, rz: -2, type: BlockType.TORCH });
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });
  b.push({ rx: -2, ry: y0 + 1, rz: 1, type: BlockType.CHEST });
  b.push({ rx: 7, ry: y0 + 1, rz: 1, type: BlockType.CHEST });
}

/** Variant B: L-shaped */
function buildDungeonB(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY,
    y1 = baseY + 4;
  dungeonBRooms(b, y0, y1);
  dungeonBDetails(b, y0, y1);
  return b;
}

function dungeonBRooms(b: StructureBlock[], y0: number, y1: number): void {
  hollowBox(b, -1, y0, -3, 1, y1, 3, BlockType.COBBLESTONE);
  box(b, 0, y0 + 1, -2, 0, y0 + 3, 2, BlockType.AIR);
  hollowBox(b, 1, y0, 1, 5, y1, 5, BlockType.COBBLESTONE);
  box(b, 2, y0 + 1, 2, 4, y0 + 3, 4, BlockType.AIR);
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 1, ry: y0 + dy, rz: 2, type: BlockType.AIR });
    b.push({ rx: 1, ry: y0 + dy, rz: 3, type: BlockType.AIR });
  }
}

function dungeonBDetails(b: StructureBlock[], y0: number, y1: number): void {
  for (const [cx, cz] of [
    [-1, -3],
    [-1, 3],
    [1, -3],
    [5, 1],
    [5, 5],
    [1, 5],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });
  b.push({ rx: 0, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: 3, ry: y0 + 2, rz: 1, type: BlockType.TORCH });
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });
  b.push({ rx: 3, ry: y0 + 1, rz: 3, type: BlockType.SPAWNER });
  b.push({ rx: 6, ry: y0 + 1, rz: 3, type: BlockType.CHEST });
}

/** Variant C: Circular chamber */
function buildDungeonC(baseY: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  const y0 = baseY,
    y1 = baseY + 4;
  dungeonCCentral(b, y0, y1);
  dungeonCCells(b, y0, y1);
  return b;
}

function dungeonCCentral(b: StructureBlock[], y0: number, y1: number): void {
  hollowBox(b, -3, y0, -3, 3, y1, 3, BlockType.COBBLESTONE);
  box(b, -2, y0 + 1, -2, 2, y0 + 3, 2, BlockType.AIR);
  for (const [cx, cz] of [
    [-3, -3],
    [-3, 3],
    [3, -3],
    [3, 3],
  ])
    for (let dy = 0; dy <= y1 - y0; dy++)
      b.push({ rx: cx, ry: y0 + dy, rz: cz, type: BlockType.MOSSY_STONE_BRICKS });
  b.push({ rx: -2, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: -3, type: BlockType.TORCH });
  b.push({ rx: -2, ry: y0 + 2, rz: 3, type: BlockType.TORCH });
  b.push({ rx: 2, ry: y0 + 2, rz: 3, type: BlockType.TORCH });
  b.push({ rx: 0, ry: y0 + 1, rz: 0, type: BlockType.SPAWNER });
}

function dungeonCCells(b: StructureBlock[], y0: number, y1: number): void {
  // North cell
  hollowBox(b, -1, y0, -6, 1, y1, -4, BlockType.COBBLESTONE);
  box(b, 0, y0 + 1, -5, 0, y0 + 3, -5, BlockType.AIR);
  for (let dy = 1; dy <= 3; dy++) {
    b.push({ rx: 0, ry: y0 + dy, rz: -3, type: BlockType.AIR });
    b.push({ rx: -1, ry: y0 + dy, rz: -3, type: BlockType.AIR });
  }
  // East cell
  hollowBox(b, 4, y0, -1, 6, y1, 1, BlockType.COBBLESTONE);
  box(b, 5, y0 + 1, 0, 5, y0 + 3, 0, BlockType.AIR);
  for (let dy = 1; dy <= 3; dy++) {
    for (const rx of [3, 4]) {
      b.push({ rx, ry: y0 + dy, rz: 0, type: BlockType.AIR });
      b.push({ rx, ry: y0 + dy, rz: -1, type: BlockType.AIR });
    }
  }
  // West cell
  hollowBox(b, -6, y0, -1, -4, y1, 1, BlockType.COBBLESTONE);
  box(b, -5, y0 + 1, 0, -5, y0 + 3, 0, BlockType.AIR);
  for (let dy = 1; dy <= 3; dy++) {
    for (const rx of [-3, -4]) {
      b.push({ rx, ry: y0 + dy, rz: 0, type: BlockType.AIR });
      b.push({ rx, ry: y0 + dy, rz: -1, type: BlockType.AIR });
    }
  }
  // Chests
  b.push({ rx: 0, ry: y0 + 1, rz: -5, type: BlockType.CHEST });
  b.push({ rx: 5, ry: y0 + 1, rz: 0, type: BlockType.CHEST });
  b.push({ rx: -5, ry: y0 + 1, rz: 0, type: BlockType.CHEST });
}

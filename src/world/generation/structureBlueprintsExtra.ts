/**
 * @file structureBlueprintsExtra.ts
 * @description Blueprints for totem pole, watchtower, igloo and spruce chalet structures
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { type StructureBlock, floor, walls, pillar } from './structureBlueprints';

export function roofRow(
  b: StructureBlock[],
  dz: number,
  planks: BlockType,
  profile: ReadonlyArray<[number, number]>,
): void {
  for (const [rx, ry] of profile) b.push({ rx, ry, rz: dz, type: planks });
}

export function buildTotem(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  pillar(b, 0, 1, 5, 0, BlockType.WOOD_SPRUCE);
  b.push({ rx: -1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 1, ry: 3, rz: 0, type: BlockType.WOOD_SPRUCE });
  b.push({ rx: 0, ry: 5, rz: 0, type: BlockType.LEAVES_SPRUCE });
  return b;
}

export function buildWatchtower(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (const [x, z] of [
    [-2, -2],
    [2, -2],
    [-2, 2],
    [2, 2],
  ])
    pillar(b, x, 1, 12, z, BlockType.WOOD_SPRUCE);
  addWatchtowerPlatforms(b);
  pillar(b, 0, 1, 11, -2, BlockType.LADDER);
  return b;
}

function addWatchtowerPlatforms(b: StructureBlock[]): void {
  floor(b, -2, 5, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  for (const y of [6, 10]) {
    b.push({ rx: 2, ry: y, rz: 0, type: BlockType.GLASS });
    b.push({ rx: -2, ry: y, rz: 0, type: BlockType.GLASS });
  }
  floor(b, -2, 9, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  floor(b, -3, 12, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 13, -3, 3, 13, 3, BlockType.FENCE);
  floor(b, -2, 14, -2, 2, 2, BlockType.PLANKS_SPRUCE);
  b.push({ rx: 0, ry: 14, rz: 0, type: BlockType.CRAFTING_TABLE });
}

export function buildIgloo(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  for (let dy = 0; dy <= 2; dy++) {
    const lr = dy === 2 ? 1 : 3 - dy;
    for (let dx = -lr; dx <= lr; dx++)
      for (let dz = -lr; dz <= lr; dz++)
        if (dx * dx + dz * dz <= lr * lr + 1)
          if (dy === 0 || dy === 2 || Math.abs(dx) === lr || Math.abs(dz) === lr)
            b.push({ rx: dx, ry: dy + 1, rz: dz, type: BlockType.SNOW_BLOCK });
  }
  b.push({ rx: 0, ry: 1, rz: -2, type: BlockType.AIR });
  floor(b, -2, 0, -2, 2, 2, BlockType.SNOW_BLOCK);
  return b;
}

export function buildChalet(_hash: number): StructureBlock[] {
  const b: StructureBlock[] = [];
  floor(b, -3, 0, -3, 3, 3, BlockType.PLANKS_SPRUCE);
  walls(b, -3, 1, -3, 3, 4, 3, BlockType.WOOD_SPRUCE);
  b.push({ rx: 0, ry: 1, rz: -3, type: BlockType.AIR });
  b.push({ rx: 0, ry: 2, rz: -3, type: BlockType.AIR });
  b.push({ rx: 3, ry: 2, rz: 0, type: BlockType.GLASS });
  b.push({ rx: -3, ry: 2, rz: 0, type: BlockType.GLASS });
  const p: [number, number][] = [
    [-4, 5],
    [-3, 6],
    [-2, 7],
    [-1, 7],
    [0, 7],
    [1, 7],
    [2, 7],
    [3, 6],
    [4, 5],
  ];
  for (let dz = -4; dz <= 4; dz++) roofRow(b, dz, BlockType.PLANKS_SPRUCE, p);
  pillar(b, 2, 5, 8, 2, BlockType.COBBLESTONE);
  return b;
}

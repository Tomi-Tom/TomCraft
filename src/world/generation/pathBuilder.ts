/**
 * @file pathBuilder.ts
 * @description Traces biome-appropriate 2-wide surface paths, aborting across water or steep cliffs
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { Biome } from './biome';
import { SEA_LEVEL } from '../../core/utils/constants';
import type { StructureBlock } from './structureBlueprints';

const MAX_PATH_LEN = 64;
const PATH_WIDTH = 2;

export function tracePath(
  x1: number,
  z1: number,
  x2: number,
  z2: number,
  surfaceAt: (wx: number, wz: number) => number,
  biome: Biome,
): StructureBlock[] {
  const dist = Math.sqrt((x2 - x1) ** 2 + (z2 - z1) ** 2);
  if (dist > MAX_PATH_LEN || dist < 3) return [];
  const steps = Math.ceil(dist);
  const blocks: StructureBlock[] = [];
  const pathBlock = getPathBlock(biome);
  const addLanterns =
    biome === Biome.PLAINS ||
    biome === Biome.SAVANNA ||
    biome === Biome.SNOW ||
    biome === Biome.TAIGA;
  let prevY = surfaceAt(x1, z1);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const wx = Math.round(x1 + (x2 - x1) * t);
    const wz = Math.round(z1 + (z2 - z1) * t);
    const sy = surfaceAt(wx, wz);
    if (sy <= SEA_LEVEL) return []; // crosses water — abort
    if (Math.abs(sy - prevY) > 3) return []; // cliff — abort
    prevY = sy;
    for (let pw = 0; pw < PATH_WIDTH; pw++) {
      const perpX = Math.round((-(z2 - z1) / dist) * pw);
      const perpZ = Math.round(((x2 - x1) / dist) * pw);
      blocks.push({ rx: wx + perpX, ry: sy, rz: wz + perpZ, type: pathBlock });
    }
    if (addLanterns && i > 0 && i % 8 === 0) {
      blocks.push({ rx: wx, ry: sy + 1, rz: wz - 1, type: BlockType.FENCE });
      blocks.push({ rx: wx, ry: sy + 2, rz: wz - 1, type: BlockType.LANTERN });
    }
  }
  return blocks;
}

function getPathBlock(biome: Biome): BlockType {
  switch (biome) {
    case Biome.DESERT:
    case Biome.MESA:
      return BlockType.SANDSTONE;
    case Biome.SNOW:
    case Biome.TAIGA:
      return BlockType.COBBLESTONE;
    case Biome.FOREST:
    case Biome.BIRCH_FOREST:
    case Biome.JUNGLE:
      return BlockType.DIRT;
    default:
      return BlockType.GRAVEL;
  }
}

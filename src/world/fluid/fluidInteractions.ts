/**
 * @file fluidInteractions.ts
 * @description Water/lava contact rules turning fluids into obsidian or cobblestone
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isWater, isLava } from '../block/blockRegistry';
import { isSourceBlock } from './fluidType';
import { getWorldBlock, setWorldBlock, remeshWithNeighbors } from './fluidUtils';

const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function handleWaterTouchingLava(
  cm: ChunkManager,
  bus: EventBus,
  nx: number,
  ny: number,
  nz: number,
  neighbor: BlockType,
): void {
  const result = isSourceBlock(neighbor) ? BlockType.OBSIDIAN : BlockType.COBBLESTONE;
  setWorldBlock(cm, nx, ny, nz, result);
  remeshWithNeighbors(cm, bus, nx, nz);
}

function handleLavaTouchingWater(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  block: BlockType,
): void {
  const result = isSourceBlock(block) ? BlockType.OBSIDIAN : BlockType.COBBLESTONE;
  setWorldBlock(cm, x, y, z, result);
  remeshWithNeighbors(cm, bus, x, z);
}

/**
 * Check for fluid interactions (water + lava = stone/obsidian).
 * Returns true if the block at (x,y,z) was consumed.
 */
export function processFluidInteractions(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  block: BlockType,
): boolean {
  for (const [dx, dy, dz] of DIRS) {
    const nx = x + dx,
      ny = y + dy,
      nz = z + dz;
    if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
    const neighbor = getWorldBlock(cm, nx, ny, nz);
    if (isWater(block) && isLava(neighbor)) {
      handleWaterTouchingLava(cm, bus, nx, ny, nz, neighbor);
      return false;
    }
    if (isLava(block) && isWater(neighbor)) {
      handleLavaTouchingWater(cm, bus, x, y, z, block);
      return true;
    }
  }
  return false;
}

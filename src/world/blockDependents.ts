/**
 * Cascade-break dependent blocks when their support is removed.
 * Flowers/grass on top, ladders on the side.
 *
 * @author Tomi-Tom
 */

import type { ChunkManager } from './chunk/chunkManager';
import type { EventBus } from '../core/events/eventBus';
import { BlockType } from './block/blockType';
import { isCrossSprite, isSolid } from './block/blockRegistry';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../core/utils/constants';

function getBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const c = cm.get(worldToChunk(wx), worldToChunk(wz));
  return c ? c.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) : BlockType.AIR;
}

function setBlock(cm: ChunkManager, wx: number, wy: number, wz: number, bt: BlockType): void {
  const c = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (c) c.setBlock(worldToLocal(wx), wy, worldToLocal(wz), bt);
}

/** Break the block above if it's a flower/grass (cross-sprite). */
function breakAboveCrossSprite(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const above = getBlock(cm, x, y + 1, z);
  if (above !== BlockType.AIR && isCrossSprite(above)) {
    setBlock(cm, x, y + 1, z, BlockType.AIR);
    bus.emit('BlockBroken', { x, y: y + 1, z, blockType: above });
  }
}

/** Break adjacent ladders that no longer have a solid support behind them. */
function breakUnsupportedLadders(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const neighbors: [number, number][] = [
    [x - 1, z],
    [x + 1, z],
    [x, z - 1],
    [x, z + 1],
  ];
  for (const [nx, nz] of neighbors) {
    if (getBlock(cm, nx, y, nz) !== BlockType.LADDER) continue;
    // Check if ladder still has any adjacent solid block
    const hasSupport =
      isSolid(getBlock(cm, nx - 1, y, nz)) ||
      isSolid(getBlock(cm, nx + 1, y, nz)) ||
      isSolid(getBlock(cm, nx, y, nz - 1)) ||
      isSolid(getBlock(cm, nx, y, nz + 1));
    if (!hasSupport) {
      setBlock(cm, nx, y, nz, BlockType.AIR);
      bus.emit('BlockBroken', { x: nx, y, z: nz, blockType: BlockType.LADDER });
    }
  }
}

/** Break dependent blocks (flowers on top, ladders on side). */
export function breakDependents(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  bus: EventBus,
): void {
  breakAboveCrossSprite(x, y, z, cm, bus);
  breakUnsupportedLadders(x, y, z, cm, bus);
}

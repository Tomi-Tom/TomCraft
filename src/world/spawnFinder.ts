/**
 * @file spawnFinder.ts
 * @description Spirals outward to find a safe spawn column with solid ground and player-sized headroom
 * @author Tomi-Tom
 */

import { ChunkManager } from './chunk/chunkManager';
import { CHUNK_HEIGHT } from '../core/utils/constants';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { isSolid, isFluid } from './block/blockRegistry';

export interface SpawnPos {
  x: number;
  y: number;
  z: number;
}

/** Find a safe spawn position. Spirals outward up to 64 blocks to avoid water/lava. */
export function findSpawnPos(cm: ChunkManager, wx: number, wz: number): SpawnPos {
  for (let r = 0; r <= 64; r += 2) {
    for (let dz = -r; dz <= r; dz += 2) {
      for (let dx = -r; dx <= r; dx += 2) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const sx = wx + dx,
          sz = wz + dz;
        const y = scanColumn(cm, sx, sz);
        if (y > 0 && hasHeadroom(cm, sx, y, sz)) return { x: sx, y, z: sz };
      }
    }
  }
  return { x: wx, y: 50, z: wz };
}

/** @deprecated Use findSpawnPos instead */
export function findSpawnY(cm: ChunkManager, wx: number, wz: number): number {
  return findSpawnPos(cm, wx, wz).y;
}

function scanColumn(cm: ChunkManager, wx: number, wz: number): number {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return -1;
  const lx = worldToLocal(wx),
    lz = worldToLocal(wz);
  for (let y = CHUNK_HEIGHT - 3; y >= 0; y--) {
    const block = chunk.getBlock(lx, y, lz);
    if (isFluid(block)) return -1;
    if (isSolid(block)) return y + 1;
  }
  return -1;
}

/** Ensure 2 blocks of air above spawn, ground below is solid, and no overlap with adjacent solid blocks. */
function hasHeadroom(cm: ChunkManager, wx: number, y: number, wz: number): boolean {
  if (y + 2 >= CHUNK_HEIGHT) return false;
  // Verify the ground block (Y-1) is actually solid (not air or fluid)
  if (!blockIsSolidGround(cm, wx, y - 1, wz)) return false;
  // Check a 3x2x3 volume to account for player width (~0.6 blocks)
  for (let dy = 0; dy < 2; dy++)
    for (let dz = -1; dz <= 1; dz++)
      for (let dx = -1; dx <= 1; dx++) {
        if (blockIsSolid(cm, wx + dx, y + dy, wz + dz)) return false;
      }
  return true;
}

function blockIsSolid(cm: ChunkManager, wx: number, wy: number, wz: number): boolean {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return wy < 0;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return false;
  const b = chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
  return isSolid(b) || isFluid(b);
}

/** Check that a block is solid ground (not air, not fluid). */
function blockIsSolidGround(cm: ChunkManager, wx: number, wy: number, wz: number): boolean {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return wy < 0;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return false;
  return isSolid(chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz)));
}

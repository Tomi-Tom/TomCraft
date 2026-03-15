import { ChunkManager } from './chunk/chunkManager';
import { CHUNK_HEIGHT } from '../core/utils/constants';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { isSolid } from './block/blockRegistry';
import { BlockType } from './block/blockType';

/** Find a safe spawn Y at world position (wx, wz). Avoids water. */
export function findSpawnY(cm: ChunkManager, wx: number, wz: number): number {
  // Try the requested position first, then spiral outward to find dry land
  for (let r = 0; r <= 16; r += 4) {
    for (let dz = -r; dz <= r; dz += Math.max(4, 1)) {
      for (let dx = -r; dx <= r; dx += Math.max(4, 1)) {
        if (r > 0 && Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
        const y = scanColumn(cm, wx + dx, wz + dz);
        if (y > 0) return y;
      }
    }
  }
  return 50;
}

function scanColumn(cm: ChunkManager, wx: number, wz: number): number {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return -1;
  const lx = worldToLocal(wx),
    lz = worldToLocal(wz);
  for (let y = CHUNK_HEIGHT - 2; y >= 0; y--) {
    const block = chunk.getBlock(lx, y, lz);
    if (block === BlockType.WATER) return -1;
    if (isSolid(block)) return y + 1;
  }
  return -1;
}

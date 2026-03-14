import { ChunkManager } from './chunk/chunkManager';
import { CHUNK_HEIGHT } from '../core/utils/constants';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { isSolid } from './block/blockRegistry';

/** Find a safe spawn Y at world position (wx, wz). Returns y+1 (feet position above ground). */
export function findSpawnY(cm: ChunkManager, wx: number, wz: number): number {
  const cx = worldToChunk(wx);
  const cz = worldToChunk(wz);
  const chunk = cm.get(cx, cz);
  if (!chunk) return 50; // fallback

  const lx = worldToLocal(wx);
  const lz = worldToLocal(wz);

  // Scan from top down to find first solid block
  for (let y = CHUNK_HEIGHT - 2; y >= 0; y--) {
    if (isSolid(chunk.getBlock(lx, y, lz))) {
      return y + 1; // spawn on top of the solid block
    }
  }
  return 50; // fallback if no ground found
}

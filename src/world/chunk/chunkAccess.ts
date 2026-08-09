/**
 * @file chunkAccess.ts
 * @description World-space block access and chunk remeshing shared by every
 * caller that edits the world.
 *
 * These helpers used to be copy-pasted in `blockEvents`, `fluidUtils` and
 * `fallingBlockSystem`, which meant chunk-border handling had three places to
 * get right. One copy also skipped the light propagation the others did.
 *
 * @author Tomi-Tom
 */

import type { ChunkManager } from './chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import type { Chunk } from './chunk';
import { worldToChunk, worldToLocal } from './chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { buildChunkMesh } from '../meshing/meshBuilder';
import { propagateLight } from '../lighting/lightMap';
import type { NeighborChunks } from '../meshing/greedyMesher';

/** The four horizontally adjacent chunks, used for seamless borders. */
export function getNeighbors(cm: ChunkManager, cx: number, cz: number): NeighborChunks {
  return {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
}

/** Block at world coordinates; AIR outside the vertical range or unloaded chunks. */
export function getWorldBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

/** Write a block at world coordinates. No-op outside range or unloaded chunks. */
export function setWorldBlock(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  block: BlockType,
): void {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
}

/** Rebuild a chunk's mesh and publish it. `relight` re-runs light propagation. */
export function remeshChunk(
  cm: ChunkManager,
  bus: EventBus,
  cx: number,
  cz: number,
  relight = true,
): void {
  const chunk: Chunk | null | undefined = cm.get(cx, cz);
  if (!chunk) return;
  const neighbors = getNeighbors(cm, cx, cz);
  if (relight) propagateLight(chunk, neighbors);
  bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, neighbors) });
}

/** Same as {@link remeshChunk}, addressed by world coordinates. */
export function remeshChunkAt(
  cm: ChunkManager,
  bus: EventBus,
  wx: number,
  wz: number,
  relight = true,
): void {
  remeshChunk(cm, bus, worldToChunk(wx), worldToChunk(wz), relight);
}

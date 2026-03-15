import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { worldToChunk, worldToLocal } from '../chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { FLUID_LEVEL_MAX } from '../chunk/chunk';
import { buildChunkMesh } from '../meshing/meshBuilder';
import type { NeighborChunks } from '../meshing/greedyMesher';

export function getWorldBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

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

export function getFluidLevel(cm: ChunkManager, wx: number, wy: number, wz: number): number {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return 0;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return 0;
  return chunk.getFluidLevel(worldToLocal(wx), wy, worldToLocal(wz));
}

export function setFluidLevel(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  level: number,
): void {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setFluidLevel(worldToLocal(wx), wy, worldToLocal(wz), level);
}

export { FLUID_LEVEL_MAX };

function getNeighbors(cm: ChunkManager, cx: number, cz: number): NeighborChunks {
  return {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
}

function remeshChunkAt(cm: ChunkManager, bus: EventBus, wx: number, wz: number): void {
  const cx = worldToChunk(wx),
    cz = worldToChunk(wz);
  const chunk = cm.get(cx, cz);
  if (!chunk) return;
  bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, getNeighbors(cm, cx, cz)) });
}

export function remeshWithNeighbors(cm: ChunkManager, bus: EventBus, x: number, z: number): void {
  remeshChunkAt(cm, bus, x, z);
  const lx = worldToLocal(x),
    lz = worldToLocal(z);
  if (lx === 0) remeshChunkAt(cm, bus, x - 1, z);
  if (lx === CHUNK_WIDTH - 1) remeshChunkAt(cm, bus, x + 1, z);
  if (lz === 0) remeshChunkAt(cm, bus, x, z - 1);
  if (lz === CHUNK_DEPTH - 1) remeshChunkAt(cm, bus, x, z + 1);
}

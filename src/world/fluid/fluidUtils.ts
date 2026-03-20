import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { worldToChunk, worldToLocal } from '../chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { FLUID_LEVEL_MAX } from '../chunk/chunk';
import { type FluidDef, getFluidForBlock } from './fluidType';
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

// ── Batched remesh system ──

const pendingRemesh = new Set<string>();

export function markChunkForRemesh(_cm: ChunkManager, wx: number, wz: number): void {
  const cx = worldToChunk(wx),
    cz = worldToChunk(wz);
  pendingRemesh.add(`${cx},${cz}`);
  const lx = worldToLocal(wx),
    lz = worldToLocal(wz);
  if (lx === 0) pendingRemesh.add(`${cx - 1},${cz}`);
  if (lx === CHUNK_WIDTH - 1) pendingRemesh.add(`${cx + 1},${cz}`);
  if (lz === 0) pendingRemesh.add(`${cx},${cz - 1}`);
  if (lz === CHUNK_DEPTH - 1) pendingRemesh.add(`${cx},${cz + 1}`);
}

export function flushFluidRemesh(cm: ChunkManager, bus: EventBus): void {
  for (const key of pendingRemesh) {
    const [cx, cz] = key.split(',').map(Number);
    const chunk = cm.get(cx, cz);
    if (!chunk) continue;
    bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, getNeighbors(cm, cx, cz)) });
  }
  pendingRemesh.clear();
}

// ── Fluid block helpers ──

const REPLACEABLE = new Set<BlockType>([
  BlockType.AIR,
  BlockType.TALL_GRASS,
  BlockType.FLOWER_RED,
  BlockType.FLOWER_YELLOW,
  BlockType.DANDELION,
  BlockType.POPPY,
  BlockType.FERN,
]);

export function canFluidReplace(b: BlockType): boolean {
  return REPLACEABLE.has(b);
}

/** Get effective fluid level, treating source blocks as maxDistance+1. */
export function effectiveLevel(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): number {
  const b = getWorldBlock(cm, x, y, z);
  if (b === f.sourceBlock) return Math.min(FLUID_LEVEL_MAX, f.maxDistance + 1);
  if (getFluidForBlock(b) !== f) return 0;
  return getFluidLevel(cm, x, y, z);
}

/** Place a flowing fluid block. Returns true if the block actually changed. */
export function placeFlowing(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
  level: number,
): boolean {
  const clamped = Math.min(level, FLUID_LEVEL_MAX - 1);
  const curBlock = getWorldBlock(cm, x, y, z);
  const curLevel = getFluidLevel(cm, x, y, z);
  if (curBlock === f.flowingBlock && curLevel === clamped) return false;
  setWorldBlock(cm, x, y, z, f.flowingBlock);
  setFluidLevel(cm, x, y, z, clamped);
  return true;
}

export function removeFluid(cm: ChunkManager, x: number, y: number, z: number): void {
  setWorldBlock(cm, x, y, z, BlockType.AIR);
  setFluidLevel(cm, x, y, z, 0);
}

import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from './chunk/chunkManager';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';
import { buildChunkMesh } from './meshing/meshBuilder';
import type { NeighborChunks } from './meshing/greedyMesher';
import { BlockType } from './block/blockType';
import { transforms } from '../gameplay/components/transform';
import { itemDrops } from '../gameplay/components/itemDrop';

function isGravityBlock(block: BlockType): boolean {
  return block === BlockType.SAND || block === BlockType.GRAVEL || block === BlockType.RED_SAND;
}

function getNeighbors(cm: ChunkManager, cx: number, cz: number): NeighborChunks {
  return {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
}

function remeshChunkAt(cm: ChunkManager, bus: EventBus, wx: number, wz: number): void {
  const cx = worldToChunk(wx);
  const cz = worldToChunk(wz);
  const chunk = cm.get(cx, cz);
  if (!chunk) return;
  const neighbors = getNeighbors(cm, cx, cz);
  bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, neighbors) });
}

function remeshWithNeighbors(cm: ChunkManager, bus: EventBus, x: number, z: number): void {
  remeshChunkAt(cm, bus, x, z);
  const lx = worldToLocal(x);
  const lz = worldToLocal(z);
  if (lx === 0) remeshChunkAt(cm, bus, x - 1, z);
  if (lx === CHUNK_WIDTH - 1) remeshChunkAt(cm, bus, x + 1, z);
  if (lz === 0) remeshChunkAt(cm, bus, x, z - 1);
  if (lz === CHUNK_DEPTH - 1) remeshChunkAt(cm, bus, x, z + 1);
}

function getWorldBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function setWorldBlock(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  block: BlockType,
): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
}

function applyGravityBlocks(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
): void {
  let checkY = y + 1;
  let landY = y;
  while (checkY < 64) {
    const block = getWorldBlock(cm, x, checkY, z);
    if (!isGravityBlock(block)) break;
    setWorldBlock(cm, x, checkY, z, BlockType.AIR);
    setWorldBlock(cm, x, landY, z, block);
    remeshChunkAt(cm, bus, x, z);
    landY++;
    checkY++;
  }
}

function spawnItemDrop(ecs: EcsWorld, x: number, y: number, z: number, blockType: number): void {
  const e = ecs.spawn();
  transforms.set(e, { x, y: y + 0.25, z, rx: 0, ry: 0, rz: 0 });
  itemDrops.set(e, { blockType, count: 1, age: 0, bobOffset: Math.random() * Math.PI * 2 });
}

export function registerBlockEvents(ecs: EcsWorld, cm: ChunkManager, bus: EventBus): void {
  bus.on<{ x: number; y: number; z: number; blockType?: number }>('BlockBroken', (ev) => {
    remeshWithNeighbors(cm, bus, ev.x, ev.z);
    if (ev.blockType && ev.blockType > 0) {
      spawnItemDrop(ecs, ev.x + 0.5, ev.y + 0.5, ev.z + 0.5, ev.blockType);
    }
    applyGravityBlocks(cm, bus, ev.x, ev.y, ev.z);
  });
  bus.on<{ x: number; y: number; z: number }>('BlockPlaced', (ev) => {
    remeshWithNeighbors(cm, bus, ev.x, ev.z);
  });
}

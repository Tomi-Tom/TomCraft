import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { fallingBlocks } from '../components/fallingBlock';
import { BlockType } from '../../world/block/blockType';
import { isFluid } from '../../world/block/blockRegistry';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { buildChunkMesh } from '../../world/meshing/meshBuilder';
import type { NeighborChunks } from '../../world/meshing/greedyMesher';
import { onBlockChangedForFluids } from '../../world/fluid/fluidSimulation';

const GRAVITY = 22;

function getWorldBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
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
  if (wy < 0 || wy >= CHUNK_HEIGHT) return;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
}

function remeshAt(cm: ChunkManager, bus: EventBus, wx: number, wz: number): void {
  const cx = worldToChunk(wx),
    cz = worldToChunk(wz);
  const chunk = cm.get(cx, cz);
  if (!chunk) return;
  const n: NeighborChunks = {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
  bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, n) });
}

function canFallInto(b: BlockType): boolean {
  return b === BlockType.AIR || isFluid(b);
}

export function spawnFallingBlock(
  ecs: EcsWorld,
  blockType: BlockType,
  x: number,
  y: number,
  z: number,
): void {
  const e = ecs.spawn();
  transforms.set(e, { x: x + 0.5, y, z: z + 0.5, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, { dx: 0, dy: -0.5, dz: 0 });
  fallingBlocks.set(e, { blockType, originX: x, originY: y, originZ: z });
}

export function isGravityBlock(block: BlockType): boolean {
  return block === BlockType.SAND || block === BlockType.GRAVEL || block === BlockType.RED_SAND;
}

function despawn(entity: number, ecs: EcsWorld): void {
  transforms.remove(entity);
  velocities.remove(entity);
  fallingBlocks.remove(entity);
  ecs.despawn(entity);
}

function landBlock(
  entity: number,
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  bx: number,
  landY: number,
  bt: BlockType,
): void {
  if (landY >= CHUNK_HEIGHT) {
    despawn(entity, ecs);
    return;
  }
  const at = getWorldBlock(cm, bx, landY, Math.floor(transforms.get(entity)!.z)); // eslint-disable-line @typescript-eslint/no-non-null-assertion
  const bz = Math.floor(transforms.get(entity)!.z); // eslint-disable-line @typescript-eslint/no-non-null-assertion
  if (canFallInto(at)) {
    setWorldBlock(cm, bx, landY, bz, bt);
    remeshAt(cm, bus, bx, bz);
    onBlockChangedForFluids(cm, bx, landY, bz);
  }
  despawn(entity, ecs);
}

function updateOne(e: number, dt: number, ecs: EcsWorld, cm: ChunkManager, bus: EventBus): void {
  const tf = transforms.get(e),
    vel = velocities.get(e),
    fb = fallingBlocks.get(e);
  if (!tf || !vel || !fb) return;
  vel.dy -= GRAVITY * dt;
  if (vel.dy < -50) vel.dy = -50;
  const newY = tf.y + vel.dy * dt;
  const bx = Math.floor(tf.x),
    checkY = Math.floor(newY);
  if (checkY < 0) {
    despawn(e, ecs);
    return;
  }
  if (!canFallInto(getWorldBlock(cm, bx, checkY, Math.floor(tf.z)))) {
    landBlock(e, ecs, cm, bus, bx, checkY + 1, fb.blockType as BlockType);
    return;
  }
  tf.y = newY;
}

export function createFallingBlockSystem(ecs: EcsWorld, cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'fallingBlock',
    update(dt: number): void {
      for (const e of queryEntities([transforms, velocities, fallingBlocks]))
        updateOne(e, dt, ecs, cm, bus);
    },
  };
}

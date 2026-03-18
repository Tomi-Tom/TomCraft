import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from './chunk/chunkManager';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../core/utils/constants';
import { buildChunkMesh } from './meshing/meshBuilder';
import type { NeighborChunks } from './meshing/greedyMesher';
import { BlockType } from './block/blockType';
import { isFluid, isWheatCrop } from './block/blockRegistry';
import { unregisterCrop } from '../gameplay/systems/cropSystem';
import { spawnFallingBlock, isGravityBlock } from '../gameplay/systems/fallingBlockSystem';
import { onBlockChangedForFluids } from './fluid/fluidSimulation';
import { setFluidLevel, FLUID_LEVEL_MAX } from './fluid/fluidUtils';
import {
  setTile,
  createChest,
  createFurnace,
  createSpawner,
  createSign,
  createRepeater,
  createComparator,
  createDispenser,
} from './block/tileEntity';
import { openSignUI } from '../ui/signUI';
import { registerSpawner } from '../gameplay/systems/spawnerSystem';
import { markLightsDirty } from '../render/effects/blockLights';
import {
  grantOreXp,
  grantMobXp,
  spawnMobDeathDrops,
  dropChestContents,
  dropFurnaceContents,
  dropBlockItems,
  cleanupTileEntity,
} from './blockEventHelpers';
import type { BlockUpdateScheduler } from './blockUpdateScheduler';
import { triggerRedstoneIfNeeded } from '../gameplay/systems/redstoneSystem';
import { orientRail, isRailBlock } from '../gameplay/systems/railSystem';
import { propagateLight } from './lighting/lightMap';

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
  const neighbors = getNeighbors(cm, cx, cz);
  propagateLight(chunk, {
    px: neighbors.px,
    nx: neighbors.nx,
    pz: neighbors.pz,
    nz: neighbors.nz,
  });
  bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(chunk, neighbors) });
}

function getWorldBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const c = cm.get(worldToChunk(wx), worldToChunk(wz));
  return c ? c.getBlock(worldToLocal(wx), wy, worldToLocal(wz)) : BlockType.AIR;
}

function setWorldBlock(
  cm: ChunkManager,
  wx: number,
  wy: number,
  wz: number,
  block: BlockType,
): void {
  const c = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (c) c.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
}

function applyGravityBlocks(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
): void {
  let checkY = y + 1;
  while (checkY < CHUNK_HEIGHT) {
    const block = getWorldBlock(cm, x, checkY, z);
    if (!isGravityBlock(block)) break;
    setWorldBlock(cm, x, checkY, z, BlockType.AIR);
    remeshChunkAt(cm, bus, x, z);
    spawnFallingBlock(ecs, block, x, checkY, z);
    checkY++;
  }
}

function checkGravityOnPlace(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
): void {
  const block = getWorldBlock(cm, x, y, z);
  if (!isGravityBlock(block)) return;
  const below = y > 0 ? getWorldBlock(cm, x, y - 1, z) : BlockType.BEDROCK;
  if (below === BlockType.AIR || isFluid(below)) {
    setWorldBlock(cm, x, y, z, BlockType.AIR);
    remeshChunkAt(cm, bus, x, z);
    spawnFallingBlock(ecs, block, x, y, z);
  }
}

function handleBlockBroken(
  ecs: EcsWorld,
  cm: ChunkManager,
  scheduler: BlockUpdateScheduler,
  bus: EventBus,
  ev: { x: number; y: number; z: number; blockType?: number },
): void {
  const bt = ev.blockType ?? 0;
  if (bt === BlockType.CHEST) dropChestContents(ecs, ev.x, ev.y, ev.z);
  if (bt === BlockType.FURNACE || bt === BlockType.FURNACE_LIT)
    dropFurnaceContents(ecs, ev.x, ev.y, ev.z);
  if (isWheatCrop(bt as BlockType)) unregisterCrop(ev.x, ev.y, ev.z);
  dropBlockItems(ecs, bt, ev.x, ev.y, ev.z);
  cleanupTileEntity(bt, ev.x, ev.y, ev.z);
  grantOreXp(bt as BlockType, bus);
  scheduler.schedule(ev.x, ev.y, ev.z, 0);
  triggerRedstoneIfNeeded(ev.x, ev.y, ev.z, cm);
  markLightsDirty();
}

function handleBlockPlaced(
  cm: ChunkManager,
  scheduler: BlockUpdateScheduler,
  ev: { x: number; y: number; z: number; blockType?: number },
): void {
  if (ev.blockType && isFluid(ev.blockType as BlockType))
    setFluidLevel(cm, ev.x, ev.y, ev.z, FLUID_LEVEL_MAX);
  if (ev.blockType === BlockType.CHEST) setTile(ev.x, ev.y, ev.z, createChest());
  if (ev.blockType === BlockType.FURNACE) setTile(ev.x, ev.y, ev.z, createFurnace());
  if (ev.blockType === BlockType.SPAWNER) {
    setTile(ev.x, ev.y, ev.z, createSpawner('zombie'));
    registerSpawner(ev.x, ev.y, ev.z);
  }
  if (ev.blockType === BlockType.SIGN) {
    const signData = createSign();
    setTile(ev.x, ev.y, ev.z, signData);
    openSignUI().then((lines) => {
      signData.lines = lines;
    });
  }
  if (ev.blockType === BlockType.REPEATER) setTile(ev.x, ev.y, ev.z, createRepeater());
  if (ev.blockType === BlockType.COMPARATOR) setTile(ev.x, ev.y, ev.z, createComparator());
  if (ev.blockType === BlockType.DISPENSER) setTile(ev.x, ev.y, ev.z, createDispenser());
  if (ev.blockType && isRailBlock(ev.blockType as BlockType)) orientRail(ev.x, ev.y, ev.z, cm);
  scheduler.schedule(ev.x, ev.y, ev.z, 0);
  triggerRedstoneIfNeeded(ev.x, ev.y, ev.z, cm);
  markLightsDirty();
}

let _flush: (() => void) | null = null;

function makeFlush(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): () => void {
  return () => {
    const chunksToRemesh = new Set<string>();
    scheduler.flush((x, y, z) => {
      const cx = worldToChunk(x),
        cz = worldToChunk(z);
      chunksToRemesh.add(`${cx},${cz}`);
      const lx = worldToLocal(x),
        lz = worldToLocal(z);
      if (lx === 0) chunksToRemesh.add(`${cx - 1},${cz}`);
      if (lx === CHUNK_WIDTH - 1) chunksToRemesh.add(`${cx + 1},${cz}`);
      if (lz === 0) chunksToRemesh.add(`${cx},${cz - 1}`);
      if (lz === CHUNK_DEPTH - 1) chunksToRemesh.add(`${cx},${cz + 1}`);
      applyGravityBlocks(ecs, cm, bus, x, y, z);
      checkGravityOnPlace(ecs, cm, bus, x, y, z);
      onBlockChangedForFluids(cm, x, y, z);
    });
    for (const key of chunksToRemesh) {
      const [cx, cz] = key.split(',').map(Number);
      remeshChunkAt(cm, bus, cx * CHUNK_WIDTH, cz * CHUNK_DEPTH);
    }
  };
}

export function registerBlockEvents(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): void {
  _flush = makeFlush(ecs, cm, bus, scheduler);
  bus.on('BlockBroken', (ev: { x: number; y: number; z: number; blockType?: number }) =>
    handleBlockBroken(ecs, cm, scheduler, bus, ev),
  );
  bus.on('BlockPlaced', (ev: { x: number; y: number; z: number; blockType?: number }) =>
    handleBlockPlaced(cm, scheduler, ev),
  );
  bus.on('EntityDied', (ev: { entity: number }) => {
    spawnMobDeathDrops(ecs, ev.entity);
    grantMobXp(ev.entity, bus);
  });
}
/** Flush scheduled block updates (remesh, gravity, fluids). Call once per tick. */
export function flushBlockUpdates(): void {
  _flush?.();
}

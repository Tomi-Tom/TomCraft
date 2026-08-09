/**
 * @file blockEvents.ts
 * @description Wires BlockBroken/BlockPlaced/EntityDied to drops, tile entities, gravity and remesh
 * @author Tomi-Tom
 */

import type { EcsWorld } from '../core/ecs/world';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkManager } from './chunk/chunkManager';
import { worldToChunk, worldToLocal } from './chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../core/utils/constants';
import { BlockType } from './block/blockType';
import { isFluid, isWheatCrop } from './block/blockRegistry';
import { breakDependents } from './blockDependents';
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
import { getWorldBlock, setWorldBlock, remeshChunkAt } from './chunk/chunkAccess';
import { queueRemesh } from './meshing/remeshQueue';

function applyGravityBlocks(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
): void {
  for (let cy = y + 1; cy < CHUNK_HEIGHT; cy++) {
    const block = getWorldBlock(cm, x, cy, z);
    if (!isGravityBlock(block)) break;
    setWorldBlock(cm, x, cy, z, BlockType.AIR);
    remeshChunkAt(cm, bus, x, z);
    spawnFallingBlock(ecs, block, x, cy, z);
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
  breakDependents(ev.x, ev.y, ev.z, cm, bus);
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
    // Chunks the player actually edited: rebuilt now, so the block they broke
    // or placed disappears/appears in the same frame.
    const editedChunks = new Set<string>();
    // Chunks that merely border an edit and only need their seam refreshed:
    // deferred, so editing on a chunk boundary costs one remesh instead of up
    // to five.
    const borderChunks = new Set<string>();
    scheduler.flush((x, y, z) => {
      const cx = worldToChunk(x),
        cz = worldToChunk(z);
      editedChunks.add(`${cx},${cz}`);
      const lx = worldToLocal(x),
        lz = worldToLocal(z);
      if (lx === 0) borderChunks.add(`${cx - 1},${cz}`);
      if (lx === CHUNK_WIDTH - 1) borderChunks.add(`${cx + 1},${cz}`);
      if (lz === 0) borderChunks.add(`${cx},${cz - 1}`);
      if (lz === CHUNK_DEPTH - 1) borderChunks.add(`${cx},${cz + 1}`);
      applyGravityBlocks(ecs, cm, bus, x, y, z);
      checkGravityOnPlace(ecs, cm, bus, x, y, z);
      onBlockChangedForFluids(cm, x, y, z);
    });
    for (const key of editedChunks) {
      const [cx, cz] = key.split(',').map(Number);
      remeshChunkAt(cm, bus, cx * CHUNK_WIDTH, cz * CHUNK_DEPTH);
    }
    for (const key of borderChunks) {
      if (editedChunks.has(key)) continue;
      const [cx, cz] = key.split(',').map(Number);
      queueRemesh(cx, cz);
    }
  };
}

type BlockEv = { x: number; y: number; z: number; blockType?: number };
export function registerBlockEvents(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  scheduler: BlockUpdateScheduler,
): void {
  _flush = makeFlush(ecs, cm, bus, scheduler);
  bus.on('BlockBroken', (ev: BlockEv) => handleBlockBroken(ecs, cm, scheduler, bus, ev));
  bus.on('BlockPlaced', (ev: BlockEv) => handleBlockPlaced(cm, scheduler, ev));
  bus.on('EntityDied', (ev: { entity: number }) => {
    spawnMobDeathDrops(ecs, ev.entity);
    grantMobXp(ev.entity, bus);
  });
}
export function flushBlockUpdates(): void {
  _flush?.();
}

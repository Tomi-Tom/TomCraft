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
import { transforms } from '../gameplay/components/transform';
import { velocities } from '../gameplay/components/velocity';
import { colliders } from '../gameplay/components/collider';
import { itemDrops } from '../gameplay/components/itemDrop';
import { spawnFallingBlock, isGravityBlock } from '../gameplay/systems/fallingBlockSystem';
import { onBlockChangedForFluids } from './fluid/fluidSimulation';
import { getBlockDrops, getMobLoot, rollLoot } from '../gameplay/data/lootTables';
import { mobTags } from '../gameplay/components/mobTag';
import { setFluidLevel, FLUID_LEVEL_MAX } from './fluid/fluidUtils';
import {
  removeTile,
  setTile,
  createChest,
  createFurnace,
  type ChestData,
  type FurnaceData,
} from './block/tileEntity';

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
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
}

/** Convert gravity blocks above a broken block into falling entities. */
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
    // Remove block from world and spawn falling entity
    setWorldBlock(cm, x, checkY, z, BlockType.AIR);
    remeshChunkAt(cm, bus, x, z);
    spawnFallingBlock(ecs, block, x, checkY, z);
    checkY++;
  }
}

/** Check if a gravity block was placed above air and should start falling. */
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

function spawnItemDrop(ecs: EcsWorld, x: number, y: number, z: number, blockType: number): void {
  const e = ecs.spawn();
  // Small random horizontal velocity for natural spread
  const angle = Math.random() * Math.PI * 2;
  const hSpeed = 1.0 + Math.random() * 1.5;
  transforms.set(e, { x, y: y + 0.25, z, rx: 0, ry: 0, rz: 0 });
  velocities.set(e, {
    dx: Math.cos(angle) * hSpeed,
    dy: 3.0, // pop upward
    dz: Math.sin(angle) * hSpeed,
  });
  colliders.set(e, { width: 0.25, height: 0.25, depth: 0.25 });
  itemDrops.set(e, { blockType, count: 1, age: 0, bobOffset: Math.random() * Math.PI * 2 });
}

function dropChestContents(ecs: EcsWorld, x: number, y: number, z: number): void {
  const tile = removeTile(x, y, z) as ChestData | undefined;
  if (!tile || tile.kind !== 'chest') return;
  for (const slot of tile.items) {
    if (slot) {
      for (let n = 0; n < slot.count; n++) spawnItemDrop(ecs, x + 0.5, y + 0.5, z + 0.5, slot.type);
    }
  }
}

function dropFurnaceContents(ecs: EcsWorld, x: number, y: number, z: number): void {
  const tile = removeTile(x, y, z) as FurnaceData | undefined;
  if (!tile || tile.kind !== 'furnace') return;
  const slots = [tile.input, tile.fuel, tile.output];
  for (const slot of slots) {
    if (slot) {
      for (let n = 0; n < slot.count; n++) spawnItemDrop(ecs, x + 0.5, y + 0.5, z + 0.5, slot.type);
    }
  }
}

function handleBlockBroken(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  ev: { x: number; y: number; z: number; blockType?: number },
): void {
  remeshWithNeighbors(cm, bus, ev.x, ev.z);
  const bt = ev.blockType ?? 0;
  if (bt === BlockType.CHEST) dropChestContents(ecs, ev.x, ev.y, ev.z);
  if (bt === BlockType.FURNACE || bt === BlockType.FURNACE_LIT)
    dropFurnaceContents(ecs, ev.x, ev.y, ev.z);
  if (isWheatCrop(bt as BlockType)) unregisterCrop(ev.x, ev.y, ev.z);
  if (bt > 0 && !isFluid(bt as BlockType)) {
    const customDrops = getBlockDrops(bt as BlockType);
    if (customDrops) {
      spawnLootDrops(ecs, ev.x + 0.5, ev.y + 0.5, ev.z + 0.5, customDrops);
    } else {
      const dropType = bt === BlockType.BED_FOOT ? BlockType.BED_HEAD : bt;
      spawnItemDrop(ecs, ev.x + 0.5, ev.y + 0.5, ev.z + 0.5, dropType);
    }
  }
  applyGravityBlocks(ecs, cm, bus, ev.x, ev.y, ev.z);
  onBlockChangedForFluids(cm, ev.x, ev.y, ev.z);
}

function handleBlockPlaced(
  ecs: EcsWorld,
  cm: ChunkManager,
  bus: EventBus,
  ev: { x: number; y: number; z: number; blockType?: number },
): void {
  remeshWithNeighbors(cm, bus, ev.x, ev.z);
  if (ev.blockType && isFluid(ev.blockType as BlockType))
    setFluidLevel(cm, ev.x, ev.y, ev.z, FLUID_LEVEL_MAX);
  if (ev.blockType === BlockType.CHEST) setTile(ev.x, ev.y, ev.z, createChest());
  if (ev.blockType === BlockType.FURNACE) setTile(ev.x, ev.y, ev.z, createFurnace());
  checkGravityOnPlace(ecs, cm, bus, ev.x, ev.y, ev.z);
  onBlockChangedForFluids(cm, ev.x, ev.y, ev.z);
}

export function registerBlockEvents(ecs: EcsWorld, cm: ChunkManager, bus: EventBus): void {
  bus.on('BlockBroken', (ev: { x: number; y: number; z: number; blockType?: number }) => {
    handleBlockBroken(ecs, cm, bus, ev);
  });
  bus.on('BlockPlaced', (ev: { x: number; y: number; z: number; blockType?: number }) => {
    handleBlockPlaced(ecs, cm, bus, ev);
  });
  bus.on('EntityDied', (ev: { entity: number }) => {
    spawnMobDeathDrops(ecs, ev.entity);
  });
}

import type { LootEntry } from '../gameplay/data/lootTables';

function spawnLootDrops(
  ecs: EcsWorld,
  x: number,
  y: number,
  z: number,
  entries: LootEntry[],
): void {
  for (const entry of entries) {
    const count = rollLoot(entry);
    for (let i = 0; i < count; i++) {
      spawnItemDrop(ecs, x, y, z, entry.type);
    }
  }
}

function spawnMobDeathDrops(ecs: EcsWorld, entity: number): void {
  const tf = transforms.get(entity);
  const mob = mobTags.get(entity);
  if (!tf || !mob) return;
  const loot = getMobLoot(mob.mobType);
  spawnLootDrops(ecs, tf.x, tf.y + 0.5, tf.z, loot);
}

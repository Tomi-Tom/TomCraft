import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { BlockType } from '../../world/block/blockType';
import { isRedstoneComponent } from './redstoneHelpers';
import { readWorldBlock, getWorldSignal, getAdjacentPositions } from './redstoneHelpers';
import { updateRedstoneAt } from './redstonePropagation';
import { onPistonPowerChange } from './pistonSystem';
import { updateRedstoneDoor, updateRedstoneTNT } from './redstoneComponents';

interface RedstoneUpdate {
  x: number;
  y: number;
  z: number;
}

const pendingUpdates: RedstoneUpdate[] = [];
const pendingSet = new Set<string>();

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/** Queue a redstone update at position (deduplicated). */
export function scheduleRedstoneUpdate(x: number, y: number, z: number): void {
  const key = posKey(x, y, z);
  if (pendingSet.has(key)) return;
  pendingSet.add(key);
  pendingUpdates.push({ x, y, z });
}

/** Check if a block change at (x,y,z) should trigger a redstone update. */
export function triggerRedstoneIfNeeded(
  x: number,
  y: number,
  z: number,
  chunks: ChunkManager,
): void {
  const bt = readWorldBlock(x, y, z, chunks);
  if (isRedstoneComponent(bt)) {
    scheduleRedstoneUpdate(x, y, z);
    return;
  }
  // Check neighbors — if any are redstone, schedule update there
  for (const nb of getAdjacentPositions(x, y, z)) {
    const nbt = readWorldBlock(nb.x, nb.y, nb.z, chunks);
    if (isRedstoneComponent(nbt)) {
      scheduleRedstoneUpdate(nb.x, nb.y, nb.z);
    }
  }
}

function isPiston(bt: BlockType): boolean {
  return bt === BlockType.PISTON || bt === BlockType.STICKY_PISTON;
}

const REDSTONE_DOOR_TYPES = new Set<BlockType>([
  BlockType.DOOR_OAK,
  BlockType.DOOR_OAK_OPEN,
  BlockType.DOOR_BIRCH,
  BlockType.DOOR_BIRCH_OPEN,
  BlockType.DOOR_SPRUCE,
  BlockType.DOOR_SPRUCE_OPEN,
  BlockType.IRON_DOOR,
  BlockType.IRON_DOOR_OPEN,
  BlockType.TRAPDOOR_OAK,
  BlockType.TRAPDOOR_OAK_OPEN,
  BlockType.FENCE_GATE_OAK,
  BlockType.FENCE_GATE_OAK_OPEN,
]);

function isDoorLike(bt: BlockType): boolean {
  return REDSTONE_DOOR_TYPES.has(bt);
}

function hasAdjacentPower(x: number, y: number, z: number, cm: ChunkManager): boolean {
  for (const nb of getAdjacentPositions(x, y, z)) {
    if (getWorldSignal(nb.x, nb.y, nb.z, cm) > 0) return true;
  }
  return false;
}

function checkNeighbour(
  x: number,
  y: number,
  z: number,
  chunks: ChunkManager,
  bus: EventBus,
  seenP: Set<string>,
  seenD: Set<string>,
  seenT: Set<string>,
): void {
  const key = posKey(x, y, z);
  const bt = readWorldBlock(x, y, z, chunks);
  if (!seenP.has(key) && isPiston(bt)) {
    seenP.add(key);
    onPistonPowerChange(x, y, z, hasAdjacentPower(x, y, z, chunks), chunks, bus);
  }
  if (!seenD.has(key) && isDoorLike(bt)) {
    seenD.add(key);
    updateRedstoneDoor(x, y, z, hasAdjacentPower(x, y, z, chunks), chunks, bus);
  }
  if (!seenT.has(key) && bt === BlockType.TNT) {
    seenT.add(key);
    updateRedstoneTNT(x, y, z, chunks);
  }
}

function processPending(chunks: ChunkManager, bus: EventBus): void {
  const batch = pendingUpdates.splice(0, pendingUpdates.length);
  pendingSet.clear();
  for (const { x, y, z } of batch) updateRedstoneAt(x, y, z, chunks);
  const seenP = new Set<string>();
  const seenD = new Set<string>();
  const seenT = new Set<string>();
  for (const { x, y, z } of batch) {
    checkNeighbour(x, y, z, chunks, bus, seenP, seenD, seenT);
    for (const nb of getAdjacentPositions(x, y, z)) {
      checkNeighbour(nb.x, nb.y, nb.z, chunks, bus, seenP, seenD, seenT);
    }
  }
}

export function createRedstoneSystem(
  chunks: ChunkManager,
  _scheduler: BlockUpdateScheduler,
  bus: EventBus,
): System {
  return {
    name: 'RedstoneSystem',
    update(_dt: number): void {
      if (pendingUpdates.length > 0) processPending(chunks, bus);
    },
  };
}

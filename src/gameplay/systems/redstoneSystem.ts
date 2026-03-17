import type { System } from '../../core/ecs/system';
import type { EventBus } from '../../core/events/eventBus';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { isRedstoneComponent } from './redstoneHelpers';
import { readWorldBlock } from './redstoneHelpers';
import { getAdjacentPositions } from './redstoneHelpers';
import { updateRedstoneAt } from './redstonePropagation';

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

function processPending(chunks: ChunkManager): void {
  const batch = pendingUpdates.splice(0, pendingUpdates.length);
  pendingSet.clear();
  for (const { x, y, z } of batch) {
    updateRedstoneAt(x, y, z, chunks);
  }
}

export function createRedstoneSystem(
  chunks: ChunkManager,
  _scheduler: BlockUpdateScheduler,
  _bus: EventBus,
): System {
  return {
    name: 'RedstoneSystem',
    update(_dt: number): void {
      if (pendingUpdates.length > 0) processPending(chunks);
    },
  };
}

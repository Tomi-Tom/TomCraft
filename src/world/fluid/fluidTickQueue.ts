/**
 * @file fluidTickQueue.ts
 * @description Delayed fluid update queue with dedup, per-tick cap and neighbor scheduling
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isFluid } from '../block/blockRegistry';
import { getFluidForBlock } from './fluidType';
import { getWorldBlock } from './fluidUtils';
import type { Chunk } from '../chunk/chunk';

interface FluidUpdate {
  x: number;
  y: number;
  z: number;
  ticksRemaining: number;
}

const MAX_UPDATES_PER_TICK = 256;
const pending: FluidUpdate[] = [];
const scheduled = new Set<string>();
const NEIGH_OFFS = [
  [0, 0, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
];

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function scheduleFluidUpdate(x: number, y: number, z: number, delay: number): void {
  const key = posKey(x, y, z);
  if (scheduled.has(key)) return;
  scheduled.add(key);
  pending.push({ x, y, z, ticksRemaining: delay });
}

export function scheduleNeighborFluidUpdates(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
): void {
  for (const [dx, dy, dz] of NEIGH_OFFS) {
    const ny = y + dy;
    if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
    const f = getFluidForBlock(getWorldBlock(cm, x + dx, ny, z + dz));
    if (f) scheduleFluidUpdate(x + dx, ny, z + dz, f.spreadDelay);
  }
}

export function tickFluidQueue(
  cm: ChunkManager,
  bus: EventBus,
  processBlock: (cm: ChunkManager, bus: EventBus, x: number, y: number, z: number) => void,
): void {
  if (pending.length === 0) return;
  const ready: FluidUpdate[] = [];
  let w = 0;
  for (let i = 0; i < pending.length; i++) {
    const u = pending[i];
    if (--u.ticksRemaining <= 0) {
      ready.push(u);
      scheduled.delete(posKey(u.x, u.y, u.z));
    } else pending[w++] = u;
  }
  pending.length = w;
  if (ready.length === 0) return;
  const limit = Math.min(ready.length, MAX_UPDATES_PER_TICK);
  for (let i = 0; i < limit; i++) processBlock(cm, bus, ready[i].x, ready[i].y, ready[i].z);
  for (let i = limit; i < ready.length; i++) {
    const u = ready[i],
      key = posKey(u.x, u.y, u.z);
    if (!scheduled.has(key)) {
      scheduled.add(key);
      pending.push({ x: u.x, y: u.y, z: u.z, ticksRemaining: 1 });
    }
  }
}

export function onBlockChangedForFluids(cm: ChunkManager, x: number, y: number, z: number): void {
  scheduleNeighborFluidUpdates(cm, x, y, z);
  const fluid = getFluidForBlock(getWorldBlock(cm, x, y, z));
  if (fluid) scheduleFluidUpdate(x, y, z, fluid.spreadDelay);
}

/** Schedule fluid updates for edge water blocks in a newly loaded chunk. */
export function scheduleChunkFluidUpdates(chunk: Chunk): void {
  const wx0 = chunk.cx * CHUNK_WIDTH,
    wz0 = chunk.cz * CHUNK_DEPTH;
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (!isFluid(block)) continue;
        const f = getFluidForBlock(block);
        if (!f) continue;
        // Only schedule if adjacent to air (edge of water body)
        if (
          (y > 0 && chunk.getBlock(x, y - 1, z) === BlockType.AIR) ||
          (y < CHUNK_HEIGHT - 1 && chunk.getBlock(x, y + 1, z) === BlockType.AIR) ||
          (x > 0 && chunk.getBlock(x - 1, y, z) === BlockType.AIR) ||
          (x < CHUNK_WIDTH - 1 && chunk.getBlock(x + 1, y, z) === BlockType.AIR) ||
          (z > 0 && chunk.getBlock(x, y, z - 1) === BlockType.AIR) ||
          (z < CHUNK_DEPTH - 1 && chunk.getBlock(x, y, z + 1) === BlockType.AIR) ||
          // Chunk edge — might border air in neighbor chunk
          x === 0 ||
          x === CHUNK_WIDTH - 1 ||
          z === 0 ||
          z === CHUNK_DEPTH - 1
        ) {
          scheduleFluidUpdate(wx0 + x, y, wz0 + z, f.spreadDelay);
        }
      }
}

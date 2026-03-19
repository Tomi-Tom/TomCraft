import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { getFluidForBlock } from './fluidType';
import { getWorldBlock } from './fluidUtils';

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

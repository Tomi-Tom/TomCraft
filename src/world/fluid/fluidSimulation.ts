import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isFluid } from '../block/blockRegistry';
import { type FluidDef, getFluidForBlock } from './fluidType';
import { processFluidInteractions } from './fluidInteractions';
import { remeshWithNeighbors, getWorldBlock, setWorldBlock } from './fluidUtils';

interface FluidUpdate {
  x: number;
  y: number;
  z: number;
  ticksRemaining: number;
}

const pending: FluidUpdate[] = [];
const scheduled = new Set<string>();
const DIRS_H = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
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
  const offsets = [
    [0, 0, 0],
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
    [0, 0, 1],
    [0, 0, -1],
  ];
  for (const [dx, dy, dz] of offsets) {
    const ny = y + dy;
    if (ny < 0 || ny >= CHUNK_HEIGHT) continue;
    const fluid = getFluidForBlock(getWorldBlock(cm, x + dx, ny, z + dz));
    if (fluid) scheduleFluidUpdate(x + dx, ny, z + dz, fluid.spreadDelay);
  }
}

function canReplace(b: BlockType): boolean {
  return (
    b === BlockType.AIR ||
    b === BlockType.TALL_GRASS ||
    b === BlockType.FLOWER_RED ||
    b === BlockType.FLOWER_YELLOW ||
    b === BlockType.DANDELION ||
    b === BlockType.POPPY ||
    b === BlockType.FERN
  );
}

function distToSource(cm: ChunkManager, sx: number, sy: number, sz: number, f: FluidDef): number {
  const visited = new Set<string>();
  const q: Array<[number, number, number, number]> = [[sx, sy, sz, 0]];
  visited.add(posKey(sx, sy, sz));
  while (q.length > 0) {
    const [cx, cy, cz, d] = q.shift()!; // eslint-disable-line @typescript-eslint/no-non-null-assertion
    if (d > f.maxDistance) continue;
    if (getWorldBlock(cm, cx, cy, cz) === f.sourceBlock) return d;
    const above = getWorldBlock(cm, cx, cy + 1, cz);
    if (above === f.sourceBlock || above === f.flowingBlock) return d;
    for (const [dx, dz] of DIRS_H) {
      const key = posKey(cx + dx, cy, cz + dz);
      if (visited.has(key)) continue;
      visited.add(key);
      const nb = getWorldBlock(cm, cx + dx, cy, cz + dz);
      if (nb === f.sourceBlock || nb === f.flowingBlock) q.push([cx + dx, cy, cz + dz, d + 1]);
    }
  }
  return f.maxDistance + 1;
}

function tryFlowDown(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): boolean {
  if (y <= 0) return false;
  const below = getWorldBlock(cm, x, y - 1, z);
  if (!canReplace(below)) return false;
  setWorldBlock(cm, x, y - 1, z, f.flowingBlock);
  scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
  remeshWithNeighbors(cm, bus, x, z);
  return true;
}

function spreadHorizontally(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
  level: number,
): boolean {
  if (level >= f.maxDistance) return false;
  let changed = false;
  for (const [dx, dz] of DIRS_H) {
    if (canReplace(getWorldBlock(cm, x + dx, y, z + dz))) {
      setWorldBlock(cm, x + dx, y, z + dz, f.flowingBlock);
      scheduleFluidUpdate(x + dx, y, z + dz, f.spreadDelay);
      changed = true;
    }
  }
  if (changed) remeshWithNeighbors(cm, bus, x, z);
  return changed;
}

function retractIfOrphaned(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): void {
  if (distToSource(cm, x, y, z, f) <= f.maxDistance) return;
  setWorldBlock(cm, x, y, z, BlockType.AIR);
  remeshWithNeighbors(cm, bus, x, z);
  for (const [dx, dz] of DIRS_H) {
    const nb = getWorldBlock(cm, x + dx, y, z + dz);
    if (nb === f.flowingBlock) scheduleFluidUpdate(x + dx, y, z + dz, f.spreadDelay);
  }
  const below = getWorldBlock(cm, x, y - 1, z);
  if (below === f.flowingBlock) scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
}

function updateFluidBlock(cm: ChunkManager, bus: EventBus, x: number, y: number, z: number): void {
  const block = getWorldBlock(cm, x, y, z);
  const fluid = getFluidForBlock(block);
  if (!fluid) return;
  if (processFluidInteractions(cm, bus, x, y, z, block)) return;
  const isSource = block === fluid.sourceBlock;
  if (!tryFlowDown(cm, bus, x, y, z, fluid)) {
    const below = getWorldBlock(cm, x, y - 1, z);
    if (!(isFluid(below) && getFluidForBlock(below) === fluid)) {
      const level = isSource ? 0 : distToSource(cm, x, y, z, fluid);
      spreadHorizontally(cm, bus, x, y, z, fluid, level);
    }
  }
  if (!isSource) retractIfOrphaned(cm, bus, x, y, z, fluid);
}

export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
  const ready: FluidUpdate[] = [];
  for (let i = pending.length - 1; i >= 0; i--) {
    if (--pending[i].ticksRemaining <= 0) {
      ready.push(pending[i]);
      scheduled.delete(posKey(pending[i].x, pending[i].y, pending[i].z));
      pending.splice(i, 1);
    }
  }
  const limit = Math.min(ready.length, 64);
  for (let i = 0; i < limit; i++) updateFluidBlock(cm, bus, ready[i].x, ready[i].y, ready[i].z);
  for (let i = limit; i < ready.length; i++) {
    pending.push({ ...ready[i], ticksRemaining: 1 });
    scheduled.add(posKey(ready[i].x, ready[i].y, ready[i].z));
  }
}

export function onBlockChangedForFluids(cm: ChunkManager, x: number, y: number, z: number): void {
  scheduleNeighborFluidUpdates(cm, x, y, z);
  const fluid = getFluidForBlock(getWorldBlock(cm, x, y, z));
  if (fluid) scheduleFluidUpdate(x, y, z, fluid.spreadDelay);
}

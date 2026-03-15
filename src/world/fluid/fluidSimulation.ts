import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isFluid } from '../block/blockRegistry';
import { type FluidDef, getFluidForBlock } from './fluidType';
import { processFluidInteractions } from './fluidInteractions';
import {
  remeshWithNeighbors,
  getWorldBlock,
  setWorldBlock,
  getFluidLevel,
  setFluidLevel,
  FLUID_LEVEL_MAX,
} from './fluidUtils';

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

function placeFluid(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
  level: number,
): void {
  setWorldBlock(cm, x, y, z, level >= FLUID_LEVEL_MAX ? f.sourceBlock : f.flowingBlock);
  setFluidLevel(cm, x, y, z, level);
}

function removeFluid(cm: ChunkManager, x: number, y: number, z: number): void {
  setWorldBlock(cm, x, y, z, BlockType.AIR);
  setFluidLevel(cm, x, y, z, 0);
}

function tryFlowDown(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
  _myLevel: number,
): boolean {
  if (y <= 0) return false;
  const below = getWorldBlock(cm, x, y - 1, z);
  if (canReplace(below)) {
    placeFluid(cm, x, y - 1, z, f, FLUID_LEVEL_MAX);
    scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
    remeshWithNeighbors(cm, bus, x, z);
    return true;
  }
  // Can flow into weaker same-type fluid
  const belowFluid = getFluidForBlock(below);
  if (belowFluid === f && getFluidLevel(cm, x, y - 1, z) < FLUID_LEVEL_MAX) {
    placeFluid(cm, x, y - 1, z, f, FLUID_LEVEL_MAX);
    scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
    remeshWithNeighbors(cm, bus, x, z);
    return true;
  }
  return false;
}

function spreadHorizontally(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
  myLevel: number,
): boolean {
  const newLevel = myLevel - 1;
  if (newLevel <= 0) return false;
  let changed = false;
  for (const [dx, dz] of DIRS_H) {
    const nx = x + dx,
      nz = z + dz;
    const nb = getWorldBlock(cm, nx, y, nz);
    if (canReplace(nb)) {
      placeFluid(cm, nx, y, nz, f, newLevel);
      scheduleFluidUpdate(nx, y, nz, f.spreadDelay);
      changed = true;
    } else if (getFluidForBlock(nb) === f && getFluidLevel(cm, nx, y, nz) < newLevel) {
      placeFluid(cm, nx, y, nz, f, newLevel);
      scheduleFluidUpdate(nx, y, nz, f.spreadDelay);
      changed = true;
    }
  }
  if (changed) remeshWithNeighbors(cm, bus, x, z);
  return changed;
}

function computeExpectedLevel(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): number {
  // Above: fluid falling from above = full level
  const above = getWorldBlock(cm, x, y + 1, z);
  if (getFluidForBlock(above) === f) return FLUID_LEVEL_MAX;
  // Horizontal: max neighbor level - 1
  let maxNeighbor = 0;
  for (const [dx, dz] of DIRS_H) {
    const nb = getWorldBlock(cm, x + dx, y, z + dz);
    if (getFluidForBlock(nb) === f) {
      maxNeighbor = Math.max(maxNeighbor, getFluidLevel(cm, x + dx, y, z + dz));
    }
  }
  return maxNeighbor > 0 ? maxNeighbor - 1 : 0;
}

function retractIfNeeded(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): void {
  const expected = computeExpectedLevel(cm, x, y, z, f);
  const current = getFluidLevel(cm, x, y, z);
  if (current <= expected) return;
  if (expected <= 0) {
    removeFluid(cm, x, y, z);
  } else {
    placeFluid(cm, x, y, z, f, expected);
  }
  remeshWithNeighbors(cm, bus, x, z);
  // Propagate retraction to neighbors
  for (const [dx, dz] of DIRS_H) {
    if (getFluidForBlock(getWorldBlock(cm, x + dx, y, z + dz)) === f)
      scheduleFluidUpdate(x + dx, y, z + dz, f.spreadDelay);
  }
  if (getFluidForBlock(getWorldBlock(cm, x, y - 1, z)) === f)
    scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
}

function updateFluidBlock(cm: ChunkManager, bus: EventBus, x: number, y: number, z: number): void {
  const block = getWorldBlock(cm, x, y, z);
  const fluid = getFluidForBlock(block);
  if (!fluid) return;
  if (processFluidInteractions(cm, bus, x, y, z, block)) return;
  const isSource = block === fluid.sourceBlock;
  const level = isSource ? FLUID_LEVEL_MAX : getFluidLevel(cm, x, y, z);
  if (!tryFlowDown(cm, bus, x, y, z, fluid, level)) {
    const below = getWorldBlock(cm, x, y - 1, z);
    if (!(isFluid(below) && getFluidForBlock(below) === fluid))
      spreadHorizontally(cm, bus, x, y, z, fluid, level);
  }
  if (!isSource) retractIfNeeded(cm, bus, x, y, z, fluid);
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

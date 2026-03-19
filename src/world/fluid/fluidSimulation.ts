import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { isFluid } from '../block/blockRegistry';
import { type FluidDef, getFluidForBlock } from './fluidType';
import { processFluidInteractions } from './fluidInteractions';
import {
  remeshWithNeighbors,
  getWorldBlock,
  setWorldBlock,
  getFluidLevel,
  setFluidLevel,
  canFluidReplace,
  effectiveLevel,
  placeFlowing,
  removeFluid,
  FLUID_LEVEL_MAX,
} from './fluidUtils';

interface FluidUpdate {
  x: number;
  y: number;
  z: number;
  ticksRemaining: number;
}

const MAX_UPDATES_PER_TICK = 256;
const pending: FluidUpdate[] = [];
const scheduled = new Set<string>();
const DIRS_H: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];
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
function sourceLevel(f: FluidDef): number {
  return Math.min(FLUID_LEVEL_MAX, f.maxDistance + 1);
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
  const belowLevel = effectiveLevel(cm, x, y - 1, z, f);
  const canFlow =
    canFluidReplace(below) || (getFluidForBlock(below) === f && belowLevel < FLUID_LEVEL_MAX - 1);
  if (!canFlow) return false;
  if (!placeFlowing(cm, x, y - 1, z, f, FLUID_LEVEL_MAX)) return true;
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
  myLevel: number,
): boolean {
  const nl = myLevel - 1;
  if (nl <= 0) return false;
  let changed = false;
  for (const [dx, dz] of DIRS_H) {
    const nx = x + dx,
      nz = z + dz;
    const nb = getWorldBlock(cm, nx, y, nz);
    const neighborLevel = effectiveLevel(cm, nx, y, nz, f);
    if (canFluidReplace(nb) || (getFluidForBlock(nb) === f && neighborLevel < nl)) {
      if (!placeFlowing(cm, nx, y, nz, f, nl)) continue;
      scheduleFluidUpdate(nx, y, nz, f.spreadDelay);
      remeshWithNeighbors(cm, bus, nx, nz);
      changed = true;
    }
  }
  return changed;
}

function computeExpectedLevel(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): number {
  const above = getWorldBlock(cm, x, y + 1, z);
  if (getFluidForBlock(above) === f) return sourceLevel(f) - 1;
  let maxNeighbor = 0;
  for (const [dx, dz] of DIRS_H)
    maxNeighbor = Math.max(maxNeighbor, effectiveLevel(cm, x + dx, y, z + dz, f));
  return maxNeighbor > 0 ? maxNeighbor - 1 : 0;
}

function scheduleRetractionNeighbors(
  cm: ChunkManager,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): void {
  for (const [dx, dz] of DIRS_H) {
    if (getFluidForBlock(getWorldBlock(cm, x + dx, y, z + dz)) === f)
      scheduleFluidUpdate(x + dx, y, z + dz, f.spreadDelay);
  }
  if (y > 0 && getFluidForBlock(getWorldBlock(cm, x, y - 1, z)) === f)
    scheduleFluidUpdate(x, y - 1, z, f.spreadDelay);
  if (y < CHUNK_HEIGHT - 1 && getFluidForBlock(getWorldBlock(cm, x, y + 1, z)) === f)
    scheduleFluidUpdate(x, y + 1, z, f.spreadDelay);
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
  if (expected <= 0) removeFluid(cm, x, y, z);
  else placeFlowing(cm, x, y, z, f, expected);
  remeshWithNeighbors(cm, bus, x, z);
  scheduleRetractionNeighbors(cm, x, y, z, f);
}

/** Spread fluid 1 block onto adjacent water surfaces; promote block below to source. */
function spreadOntoWaterSurface(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): void {
  if (y + 1 >= CHUNK_HEIGHT) return;
  for (const [dx, dz] of DIRS_H) {
    const nx = x + dx,
      nz = z + dz;
    if (getFluidForBlock(getWorldBlock(cm, nx, y, nz)) !== f) continue;
    if (!canFluidReplace(getWorldBlock(cm, nx, y + 1, nz))) continue;
    if (!placeFlowing(cm, nx, y + 1, nz, f, 1)) continue;
    const nLevel = effectiveLevel(cm, nx, y, nz, f);
    const srcLvl = sourceLevel(f);
    if (nLevel < srcLvl) {
      setWorldBlock(cm, nx, y, nz, f.sourceBlock);
      setFluidLevel(cm, nx, y, nz, srcLvl);
    }
    scheduleFluidUpdate(nx, y + 1, nz, f.spreadDelay);
    scheduleFluidUpdate(nx, y, nz, f.spreadDelay);
    remeshWithNeighbors(cm, bus, nx, nz);
  }
}

function updateFluidBlock(cm: ChunkManager, bus: EventBus, x: number, y: number, z: number): void {
  const block = getWorldBlock(cm, x, y, z);
  const fluid = getFluidForBlock(block);
  if (!fluid) return;
  if (processFluidInteractions(cm, bus, x, y, z, block)) return;
  const isSource = block === fluid.sourceBlock;
  const level = isSource ? sourceLevel(fluid) : getFluidLevel(cm, x, y, z);
  if (!tryFlowDown(cm, bus, x, y, z, fluid)) {
    const below = getWorldBlock(cm, x, y - 1, z);
    if (!(isFluid(below) && getFluidForBlock(below) === fluid))
      spreadHorizontally(cm, bus, x, y, z, fluid, level);
  }
  if (isSource) spreadOntoWaterSurface(cm, bus, x, y, z, fluid);
  if (!isSource) retractIfNeeded(cm, bus, x, y, z, fluid);
}

function collectReady(ready: FluidUpdate[]): void {
  let w = 0;
  for (let i = 0; i < pending.length; i++) {
    const u = pending[i];
    if (--u.ticksRemaining <= 0) {
      ready.push(u);
      scheduled.delete(posKey(u.x, u.y, u.z));
    } else pending[w++] = u;
  }
  pending.length = w;
}

function requeueOverflow(ready: FluidUpdate[], limit: number): void {
  for (let i = limit; i < ready.length; i++) {
    const u = ready[i],
      key = posKey(u.x, u.y, u.z);
    if (!scheduled.has(key)) {
      scheduled.add(key);
      pending.push({ x: u.x, y: u.y, z: u.z, ticksRemaining: 1 });
    }
  }
}

export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
  if (pending.length === 0) return;
  const ready: FluidUpdate[] = [];
  collectReady(ready);
  if (ready.length === 0) return;
  const limit = Math.min(ready.length, MAX_UPDATES_PER_TICK);
  for (let i = 0; i < limit; i++) updateFluidBlock(cm, bus, ready[i].x, ready[i].y, ready[i].z);
  requeueOverflow(ready, limit);
}

export function onBlockChangedForFluids(cm: ChunkManager, x: number, y: number, z: number): void {
  scheduleNeighborFluidUpdates(cm, x, y, z);
  const fluid = getFluidForBlock(getWorldBlock(cm, x, y, z));
  if (fluid) scheduleFluidUpdate(x, y, z, fluid.spreadDelay);
}

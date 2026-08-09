/**
 * @file fluidSimulation.ts
 * @description Fluid spread tick: downward flow, horizontal levels, retraction and source promotion
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { isFluid } from '../block/blockRegistry';
import { type FluidDef, getFluidForBlock } from './fluidType';
import { processFluidInteractions } from './fluidInteractions';
import {
  markChunkForRemesh,
  flushFluidRemesh,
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
import { scheduleFluidUpdate, tickFluidQueue } from './fluidTickQueue';

const DIRS_H: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function sourceLevel(f: FluidDef): number {
  return Math.min(FLUID_LEVEL_MAX, f.maxDistance + 1);
}

function tryFlowDown(
  cm: ChunkManager,
  _bus: EventBus,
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
  markChunkForRemesh(cm, x, z);
  return true;
}

function spreadHorizontally(
  cm: ChunkManager,
  _bus: EventBus,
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
      markChunkForRemesh(cm, nx, nz);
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
  if (getFluidForBlock(getWorldBlock(cm, x, y + 1, z)) === f) return sourceLevel(f) - 1;
  let max = 0;
  for (const [dx, dz] of DIRS_H) max = Math.max(max, effectiveLevel(cm, x + dx, y, z + dz, f));
  // Thin surface layers (level 1) are sustained by the source block below
  if (max === 0 && y > 0 && getWorldBlock(cm, x, y - 1, z) === f.sourceBlock) return 1;
  return max > 0 ? max - 1 : 0;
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
  _bus: EventBus,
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
  markChunkForRemesh(cm, x, z);
  scheduleRetractionNeighbors(cm, x, y, z, f);
}

/** Spread fluid 1 block onto adjacent water surfaces; promote block below to source. */
function spreadOntoWaterSurface(
  cm: ChunkManager,
  _bus: EventBus,
  x: number,
  y: number,
  z: number,
  f: FluidDef,
): void {
  if (y + 1 >= CHUNK_HEIGHT) return;
  // Only surface sources spread; skip if already fluid above (promoted sources)
  if (getFluidForBlock(getWorldBlock(cm, x, y + 1, z)) === f) return;
  for (const [dx, dz] of DIRS_H) {
    const nx = x + dx,
      nz = z + dz;
    if (getFluidForBlock(getWorldBlock(cm, nx, y, nz)) !== f) continue;
    if (!canFluidReplace(getWorldBlock(cm, nx, y + 1, nz))) continue;
    if (!placeFlowing(cm, nx, y + 1, nz, f, 1)) continue;
    if (effectiveLevel(cm, nx, y, nz, f) < sourceLevel(f)) {
      setWorldBlock(cm, nx, y, nz, f.sourceBlock);
      setFluidLevel(cm, nx, y, nz, sourceLevel(f));
    }
    // Don't schedule the thin layer — it's stable (sustained by source below).
    // Only schedule the promoted source so it can spread normally.
    scheduleFluidUpdate(nx, y, nz, f.spreadDelay);
    markChunkForRemesh(cm, nx, nz);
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

export { scheduleFluidUpdate, onBlockChangedForFluids } from './fluidTickQueue';

export function tickFluidSimulation(cm: ChunkManager, bus: EventBus): void {
  tickFluidQueue(cm, bus, updateFluidBlock);
  flushFluidRemesh(cm, bus);
}

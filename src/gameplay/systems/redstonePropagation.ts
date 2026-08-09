/**
 * @file redstonePropagation.ts
 * @description Redstone wire BFS: clear stale signals then re-propagate from sources under a tick budget
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import { BlockType } from '../../world/block/blockType';
import { REDSTONE_MAX_SIGNAL, REDSTONE_BUDGET_PER_TICK } from '../data/redstoneConstants';
import {
  type Pos,
  isRedstoneWire,
  isSignalSource,
  readWorldBlock,
  getWorldSignal,
  setWorldSignal,
  getAdjacentPositions,
} from './redstoneHelpers';

function posKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

/** Get the signal that a source block emits (independent of stored metadata). */
export function getSourceSignal(x: number, y: number, z: number, cm: ChunkManager): number {
  const bt = readWorldBlock(x, y, z, cm);
  if (bt === BlockType.REDSTONE_TORCH) return REDSTONE_MAX_SIGNAL;
  if (bt === BlockType.REPEATER_ON || bt === BlockType.COMPARATOR_ON) return REDSTONE_MAX_SIGNAL;
  if (isSignalSource(bt) && bt !== BlockType.REDSTONE_TORCH_OFF) {
    return getWorldSignal(x, y, z, cm);
  }
  return 0;
}

/** Clear stale signals outward from a changed position via BFS through wire. */
export function clearFrom(x: number, y: number, z: number, cm: ChunkManager): Pos[] {
  const visited = new Set<string>();
  const queue: Pos[] = [{ x, y, z }];
  const sources: Pos[] = [];
  let budget = REDSTONE_BUDGET_PER_TICK;
  let head = 0;
  while (head < queue.length && budget > 0) {
    const pos = queue[head++];
    const key = posKey(pos.x, pos.y, pos.z);
    if (visited.has(key)) continue;
    visited.add(key);
    budget--;
    const bt = readWorldBlock(pos.x, pos.y, pos.z, cm);
    if (isSignalSource(bt)) {
      sources.push(pos);
      continue;
    }
    const isOrigin = pos.x === x && pos.y === y && pos.z === z;
    if (!isRedstoneWire(bt) && !isOrigin) continue;
    if (isRedstoneWire(bt)) setWorldSignal(pos.x, pos.y, pos.z, 0, cm);
    for (const nb of getAdjacentPositions(pos.x, pos.y, pos.z)) {
      if (!visited.has(posKey(nb.x, nb.y, nb.z))) queue.push(nb);
    }
  }
  return sources;
}

/** BFS propagation from a source. Signal decrements by 1 per wire block. Strongest wins. */
export function propagateFrom(x: number, y: number, z: number, cm: ChunkManager): number {
  const bt = readWorldBlock(x, y, z, cm);
  const srcSignal = isSignalSource(bt) ? getSourceSignal(x, y, z, cm) : getWorldSignal(x, y, z, cm);
  if (srcSignal <= 0) return 0;
  return bfsPropagateWire(x, y, z, srcSignal, cm);
}

function seedWireNeighbors(
  sx: number,
  sy: number,
  sz: number,
  signal: number,
  cm: ChunkManager,
): Array<{ x: number; y: number; z: number; s: number }> {
  const queue: Array<{ x: number; y: number; z: number; s: number }> = [];
  for (const nb of getAdjacentPositions(sx, sy, sz)) {
    if (isRedstoneWire(readWorldBlock(nb.x, nb.y, nb.z, cm))) {
      queue.push({ ...nb, s: signal - 1 });
    }
  }
  return queue;
}

function bfsPropagateWire(
  sx: number,
  sy: number,
  sz: number,
  signal: number,
  cm: ChunkManager,
): number {
  const queue = seedWireNeighbors(sx, sy, sz, signal, cm);
  let updates = 0;
  let budget = REDSTONE_BUDGET_PER_TICK;
  let head = 0;
  while (head < queue.length && budget > 0) {
    const { x, y, z, s } = queue[head++];
    if (s <= 0) continue;
    const current = getWorldSignal(x, y, z, cm);
    if (s <= current) continue;
    budget--;
    updates++;
    setWorldSignal(x, y, z, s, cm);
    const next = s - 1;
    if (next <= 0) continue;
    for (const nb of getAdjacentPositions(x, y, z)) {
      if (isRedstoneWire(readWorldBlock(nb.x, nb.y, nb.z, cm))) {
        if (getWorldSignal(nb.x, nb.y, nb.z, cm) < next) {
          queue.push({ ...nb, s: next });
        }
      }
    }
  }
  return updates;
}

/** Full two-pass update: clear region then re-propagate from all active sources. */
export function updateRedstoneAt(x: number, y: number, z: number, cm: ChunkManager): void {
  // Pass 1: clear stale signals, collecting sources that border the cleared region
  const sources = clearFrom(x, y, z, cm);
  // Also add the changed position itself if it's now a source
  const bt = readWorldBlock(x, y, z, cm);
  if (isSignalSource(bt)) sources.push({ x, y, z });
  // Pass 2: re-propagate from all discovered sources
  for (const src of sources) propagateFrom(src.x, src.y, src.z, cm);
}

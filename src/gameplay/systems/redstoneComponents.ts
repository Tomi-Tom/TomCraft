/**
 * @file redstoneComponents.ts
 * @description Redstone component logic: levers, buttons, torches, repeaters, comparators, lamps, TNT
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import type { BlockUpdateScheduler } from '../../world/blockUpdateScheduler';
import { BlockType } from '../../world/block/blockType';
import { activateTNT } from './tntSystem';
import { REDSTONE_MAX_SIGNAL, BUTTON_PULSE_TICKS } from '../data/redstoneConstants';
import {
  getTile,
  type RepeaterData,
  type ComparatorData,
  type ChestData,
} from '../../world/block/tileEntity';
import {
  readWorldBlock,
  writeWorldBlock,
  setWorldSignal,
  getWorldSignal,
  getAdjacentPositions,
} from './redstoneHelpers';
import { scheduleRedstoneUpdate } from './redstoneSystem';

// ── Lever ON/OFF tracking ──
const activatedLevers = new Set<string>();
function leverKey(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function isLeverOn(x: number, y: number, z: number): boolean {
  return activatedLevers.has(leverKey(x, y, z));
}

export function toggleLever(
  x: number,
  y: number,
  z: number,
  chunks: ChunkManager,
  bus: EventBus,
): void {
  const key = leverKey(x, y, z);
  const turnOn = !activatedLevers.has(key);
  if (turnOn) {
    activatedLevers.add(key);
    setWorldSignal(x, y, z, REDSTONE_MAX_SIGNAL, chunks);
  } else {
    activatedLevers.delete(key);
    setWorldSignal(x, y, z, 0, chunks);
  }
  scheduleRedstoneUpdate(x, y, z);
  bus.emit('RedstoneToggle', { x, y, z, on: turnOn });
}

export function activateButton(
  x: number,
  y: number,
  z: number,
  chunks: ChunkManager,
  scheduler: BlockUpdateScheduler,
  bus: EventBus,
): void {
  setWorldSignal(x, y, z, REDSTONE_MAX_SIGNAL, chunks);
  scheduleRedstoneUpdate(x, y, z);
  bus.emit('RedstoneToggle', { x, y, z, on: true });
  scheduler.scheduleDelayed(x, y, z, 0, BUTTON_PULSE_TICKS);
}

export function deactivateButton(x: number, y: number, z: number, chunks: ChunkManager): void {
  setWorldSignal(x, y, z, 0, chunks);
  scheduleRedstoneUpdate(x, y, z);
}

export function updateTorch(x: number, y: number, z: number, chunks: ChunkManager): void {
  const bt = readWorldBlock(x, y, z, chunks);
  const powered = hasAdjacentSignal(x, y, z, chunks, true);
  if (bt === BlockType.REDSTONE_TORCH && powered) {
    writeWorldBlock(x, y, z, BlockType.REDSTONE_TORCH_OFF, chunks);
    scheduleRedstoneUpdate(x, y, z);
  } else if (bt === BlockType.REDSTONE_TORCH_OFF && !powered) {
    writeWorldBlock(x, y, z, BlockType.REDSTONE_TORCH, chunks);
    scheduleRedstoneUpdate(x, y, z);
  }
}

function hasAdjacentSignal(
  x: number,
  y: number,
  z: number,
  cm: ChunkManager,
  skipSelf: boolean,
): boolean {
  for (const nb of getAdjacentPositions(x, y, z)) {
    if (skipSelf && nb.x === x && nb.y === y && nb.z === z) continue;
    if (getWorldSignal(nb.x, nb.y, nb.z, cm) > 0) return true;
  }
  return false;
}

export function updateRepeater(
  x: number,
  y: number,
  z: number,
  chunks: ChunkManager,
  scheduler: BlockUpdateScheduler,
): void {
  const bt = readWorldBlock(x, y, z, chunks);
  const tile = getTile(x, y, z) as RepeaterData | undefined;
  const delay = tile?.delay ?? 1;
  const inputSignal = hasAdjacentSignal(x, y, z, chunks, false);
  if (inputSignal && bt === BlockType.REPEATER) {
    writeWorldBlock(x, y, z, BlockType.REPEATER_ON, chunks);
    setWorldSignal(x, y, z, REDSTONE_MAX_SIGNAL, chunks);
    scheduler.scheduleDelayed(x, y, z, 0, delay);
    scheduleRedstoneUpdate(x, y, z);
  } else if (!inputSignal && bt === BlockType.REPEATER_ON) {
    writeWorldBlock(x, y, z, BlockType.REPEATER, chunks);
    setWorldSignal(x, y, z, 0, chunks);
    scheduler.scheduleDelayed(x, y, z, 0, delay);
    scheduleRedstoneUpdate(x, y, z);
  }
}

export function updateComparator(x: number, y: number, z: number, chunks: ChunkManager): void {
  const tile = getTile(x, y, z) as ComparatorData | undefined;
  const mode = tile?.mode ?? 'compare';
  const rear = getMaxAdjacentSignal(x, y, z, chunks);
  const sides = 0; // simplified: no side detection
  const output = computeComparatorOutput(rear, sides, mode);
  const bt = readWorldBlock(x, y, z, chunks);
  if (output > 0 && bt === BlockType.COMPARATOR) {
    writeWorldBlock(x, y, z, BlockType.COMPARATOR_ON, chunks);
  } else if (output <= 0 && bt === BlockType.COMPARATOR_ON) {
    writeWorldBlock(x, y, z, BlockType.COMPARATOR, chunks);
  }
  setWorldSignal(x, y, z, output, chunks);
  scheduleRedstoneUpdate(x, y, z);
}

function computeComparatorOutput(
  rear: number,
  sides: number,
  mode: 'compare' | 'subtract',
): number {
  if (mode === 'compare') return rear >= sides ? rear : 0;
  return Math.max(rear - sides, 0);
}

function getMaxAdjacentSignal(x: number, y: number, z: number, cm: ChunkManager): number {
  let max = 0;
  for (const nb of getAdjacentPositions(x, y, z)) {
    const s = getWorldSignal(nb.x, nb.y, nb.z, cm);
    if (s > max) max = s;
  }
  return max;
}

export function updateLamp(x: number, y: number, z: number, chunks: ChunkManager): void {
  const bt = readWorldBlock(x, y, z, chunks);
  const powered = hasAdjacentSignal(x, y, z, chunks, false);
  if (powered && bt === BlockType.REDSTONE_LAMP) {
    writeWorldBlock(x, y, z, BlockType.REDSTONE_LAMP_ON, chunks);
  } else if (!powered && bt === BlockType.REDSTONE_LAMP_ON) {
    writeWorldBlock(x, y, z, BlockType.REDSTONE_LAMP, chunks);
  }
}

/** Activate TNT when it receives redstone power. */
export function updateRedstoneTNT(x: number, y: number, z: number, chunks: ChunkManager): void {
  const bt = readWorldBlock(x, y, z, chunks);
  if (bt !== BlockType.TNT) return;
  if (hasAdjacentSignal(x, y, z, chunks, false)) {
    writeWorldBlock(x, y, z, BlockType.AIR, chunks);
    activateTNT(x, y, z, 4.0);
  }
}

export function getContainerSignal(x: number, y: number, z: number): number {
  const tile = getTile(x, y, z) as ChestData | undefined;
  if (!tile || tile.kind !== 'chest') return 0;
  const filled = tile.items.filter((s) => s !== null).length;
  return Math.floor((filled / tile.items.length) * 15);
}

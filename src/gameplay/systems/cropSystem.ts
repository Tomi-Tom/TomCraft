/**
 * @file cropSystem.ts
 * @description Wheat crop growth ticker with farmland validation and nearby-water growth bonus
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk, worldToLocal } from '../../world/chunk/chunkCoord';
import { CHUNK_HEIGHT } from '../../core/utils/constants';
import { CROP_GROWTH_CHANCE } from '../data/gameplayConstants';

const WATER_MULTIPLIER = 2;
const TICK_INTERVAL = 1.0; // seconds between growth ticks
const WATER_RANGE = 4;

const crops = new Set<string>();
let tickAccum = 0;

function key(x: number, y: number, z: number): string {
  return `${x},${y},${z}`;
}

export function registerCrop(x: number, y: number, z: number): void {
  crops.add(key(x, y, z));
}

export function unregisterCrop(x: number, y: number, z: number): void {
  crops.delete(key(x, y, z));
}

const WHEAT_STAGES: BlockType[] = [
  BlockType.WHEAT_0,
  BlockType.WHEAT_1,
  BlockType.WHEAT_2,
  BlockType.WHEAT_3,
  BlockType.WHEAT_4,
  BlockType.WHEAT_5,
  BlockType.WHEAT_6,
  BlockType.WHEAT_7,
];

function isWheatCrop(block: BlockType): boolean {
  return block >= BlockType.WHEAT_0 && block <= BlockType.WHEAT_7;
}

function getNextStage(block: BlockType): BlockType | null {
  const idx = WHEAT_STAGES.indexOf(block);
  if (idx < 0 || idx >= WHEAT_STAGES.length - 1) return null;
  return WHEAT_STAGES[idx + 1];
}

function getBlock(cm: ChunkManager, wx: number, wy: number, wz: number): BlockType {
  if (wy < 0 || wy >= CHUNK_HEIGHT) return BlockType.AIR;
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return BlockType.AIR;
  return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
}

function setBlock(cm: ChunkManager, wx: number, wy: number, wz: number, b: BlockType): void {
  const chunk = cm.get(worldToChunk(wx), worldToChunk(wz));
  if (!chunk) return;
  chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), b);
}

function hasWaterNearby(cm: ChunkManager, x: number, y: number, z: number): boolean {
  for (let dx = -WATER_RANGE; dx <= WATER_RANGE; dx++) {
    for (let dz = -WATER_RANGE; dz <= WATER_RANGE; dz++) {
      const b = getBlock(cm, x + dx, y, z + dz);
      if (b === BlockType.WATER || b === BlockType.FLOWING_WATER) return true;
    }
  }
  return false;
}

export function createCropSystem(cm: ChunkManager, bus: EventBus): System {
  return {
    name: 'crops',
    update(dt: number): void {
      tickAccum += dt;
      if (tickAccum < TICK_INTERVAL) return;
      tickAccum -= TICK_INTERVAL;
      tickCrops(cm, bus);
    },
  };
}

function tickCrops(cm: ChunkManager, bus: EventBus): void {
  const toRemove: string[] = [];
  for (const k of crops) {
    const [xs, ys, zs] = k.split(',');
    const x = Number(xs),
      y = Number(ys),
      z = Number(zs);
    const block = getBlock(cm, x, y, z);
    if (!isWheatCrop(block)) {
      toRemove.push(k);
      continue;
    }
    const below = getBlock(cm, x, y - 1, z);
    if (below !== BlockType.FARMLAND) {
      toRemove.push(k);
      continue;
    }
    tryGrow(cm, bus, x, y, z, block);
  }
  for (const k of toRemove) crops.delete(k);
}

function tryGrow(
  cm: ChunkManager,
  bus: EventBus,
  x: number,
  y: number,
  z: number,
  block: BlockType,
): void {
  let chance = CROP_GROWTH_CHANCE;
  if (hasWaterNearby(cm, x, y - 1, z)) chance *= WATER_MULTIPLIER;
  if (Math.random() > chance) return;
  const next = getNextStage(block);
  if (!next) return;
  setBlock(cm, x, y, z, next);
  bus.emit('BlockPlaced', { x, y, z, blockType: next });
}

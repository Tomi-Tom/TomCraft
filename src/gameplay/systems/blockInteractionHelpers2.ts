/**
 * @file blockInteractionHelpers2.ts
 * @description Seed planting, bow drawing and food eating attempts from the active hotbar slot
 * @author Tomi-Tom
 */

import type { ChunkManager } from '../../world/chunk/chunkManager';
import type { EventBus } from '../../core/events/eventBus';
import type { RayHit } from './blockRaycast';
import { readBlock, writeBlock } from './blockRaycast';
import { inventories } from '../components/inventory';
import { BlockType } from '../../world/block/blockType';
import { canEat, startEating } from './eatingSystem';
import { canUseBow, startBowCharge } from './bowSystem';
import { registerCrop } from './cropSystem';

const HOTBAR_OFFSET = 27;

export function tryPlantSeed(
  hit: RayHit,
  entity: number,
  hotbarSlot: number,
  chunks: ChunkManager,
  bus: EventBus,
  creative: boolean,
): boolean {
  const inv = inventories.get(entity);
  if (!inv) return false;
  const slotIdx = HOTBAR_OFFSET + hotbarSlot;
  const slot = inv.slots[slotIdx];
  if (!slot || slot.type !== BlockType.WHEAT_SEEDS || slot.count <= 0) return false;
  const clicked = readBlock(hit.x, hit.y, hit.z, chunks);
  if (clicked !== BlockType.FARMLAND) return false;
  const py = hit.y + 1;
  if (readBlock(hit.x, py, hit.z, chunks) !== BlockType.AIR) return false;
  writeBlock(hit.x, py, hit.z, BlockType.WHEAT_0, chunks);
  registerCrop(hit.x, py, hit.z);
  if (!creative) {
    slot.count -= 1;
    if (slot.count <= 0) inv.slots[slotIdx] = null;
  }
  bus.emit('BlockPlaced', { x: hit.x, y: py, z: hit.z, blockType: BlockType.WHEAT_0 });
  return true;
}

export function tryUseBow(entity: number, hotbarSlot: number): boolean {
  if (!canUseBow(entity, hotbarSlot)) return false;
  startBowCharge();
  return true;
}

export function tryEat(entity: number, hotbarSlot: number): boolean {
  if (!canEat(entity, hotbarSlot)) return false;
  const inv = inventories.get(entity);
  if (!inv) return false;
  const slot = inv.slots[HOTBAR_OFFSET + hotbarSlot];
  if (!slot) return false;
  startEating(slot.type as BlockType, HOTBAR_OFFSET + hotbarSlot);
  return true;
}

/**
 * @file blockInteractionHelpers.ts
 * @description Mining helpers: hardness, tool speed, durability cost, placeability and AABB overlap checks
 * @author Tomi-Tom
 */

import { queryEntities } from '../../core/ecs/query';
import { isSolid, getBlockDef, isFluid } from '../../world/block/blockRegistry';
import { isFlowingBlock } from '../../world/fluid/fluidType';
import { BlockType } from '../../world/block/blockType';
import { transforms } from '../components/transform';
import { playerTags } from '../components/playerTag';
import { inventories } from '../components/inventory';
import { getToolDef, getEffectiveCategory, isToolItem } from './toolDefs';
import { queueDurabilityCost } from './durabilitySystem';
import { getEnchantLevel } from '../data/enchantments';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { readBlock } from './blockRaycast';

export function overlapsAABB(
  bx: number,
  by: number,
  bz: number,
  tf: { x: number; y: number; z: number },
  col: { width: number; height: number },
): boolean {
  const hw = col.width / 2;
  return (
    tf.x - hw < bx + 1 &&
    tf.x + hw > bx &&
    tf.y < by + 1 &&
    tf.y + col.height > by &&
    tf.z - hw < bz + 1 &&
    tf.z + hw > bz
  );
}

export function blockHardness(block: BlockType): number {
  if (block === BlockType.AIR) return -1;
  if (isFlowingBlock(block)) return -1;
  const def = getBlockDef(block);
  if (!def) return -1;
  if (def.hardness < 0) return -1;
  return def.hardness || 0.1;
}

export function miningSpeedFor(block: BlockType, hotbarSlot: number): number {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return 1;
  const slot = inventories.get(ps[0])?.slots[hotbarSlot];
  const tool = slot ? getToolDef(slot.type) : null;
  let speed = tool && tool.category === getEffectiveCategory(block) ? tool.miningSpeed : 1;
  const effLevel = getEnchantLevel(slot?.enchantments, 'efficiency');
  if (effLevel > 0) speed *= 1 + effLevel * 0.3;
  return speed;
}

export function consumeDurability(hotbarSlot: number): void {
  const ps = queryEntities([transforms, playerTags]);
  if (ps.length === 0) return;
  if (playerTags.get(ps[0])?.creative) return;
  queueDurabilityCost(ps[0], hotbarSlot, 1);
}

export function isCreative(): boolean {
  const ps = queryEntities([transforms, playerTags]);
  return ps.length > 0 && playerTags.get(ps[0])?.creative === true;
}

const NON_PLACEABLE = new Set([
  BlockType.STICK,
  BlockType.COAL,
  BlockType.IRON_INGOT,
  BlockType.GOLD_INGOT,
  BlockType.DIAMOND,
  BlockType.RAW_BEEF,
  BlockType.COOKED_BEEF,
  BlockType.RAW_PORK,
  BlockType.COOKED_PORK,
  BlockType.RAW_CHICKEN,
  BlockType.COOKED_CHICKEN,
  BlockType.BREAD,
  BlockType.APPLE,
  BlockType.LEATHER,
  BlockType.FEATHER,
  BlockType.STRING,
  BlockType.BONE,
  BlockType.ROTTEN_FLESH,
  BlockType.GUNPOWDER,
  BlockType.FLINT,
  BlockType.WHEAT_SEEDS,
  BlockType.WHEAT,
  BlockType.ARROW,
  BlockType.BOW,
  BlockType.SHIELD,
  BlockType.BOAT,
]);

export function isPlaceableBlock(type: number): boolean {
  if (type === BlockType.AIR || isToolItem(type) || NON_PLACEABLE.has(type as BlockType))
    return false;
  return (
    isSolid(type as BlockType) ||
    isFluid(type as BlockType) ||
    getBlockDef(type as BlockType) !== undefined
  );
}

export function hasAdjacentSolid(
  px: number,
  py: number,
  pz: number,
  chunks: ChunkManager,
): boolean {
  return (
    isSolid(readBlock(px - 1, py, pz, chunks)) ||
    isSolid(readBlock(px + 1, py, pz, chunks)) ||
    isSolid(readBlock(px, py, pz - 1, chunks)) ||
    isSolid(readBlock(px, py, pz + 1, chunks))
  );
}

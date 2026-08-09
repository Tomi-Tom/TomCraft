/**
 * @file lightUtils.ts
 * @description Per-block light emission levels and the opaque light-blocker predicate
 * @author Tomi-Tom
 */

import { BlockType } from '../block/blockType';
import { isSolid, isTransparent } from '../block/blockRegistry';

/** Returns the light emission level (0-15) for a given block type. */
export function getLightEmission(block: BlockType): number {
  switch (block) {
    case BlockType.LANTERN:
      return 15;
    case BlockType.LAVA:
    case BlockType.FLOWING_LAVA:
      return 15;
    case BlockType.REDSTONE_LAMP_ON:
      return 15;
    case BlockType.TORCH:
      return 14;
    case BlockType.REDSTONE_TORCH:
      return 7;
    case BlockType.FURNACE_LIT:
      return 13;
    default:
      return 0;
  }
}

/** Returns true if the block fully blocks light propagation. */
export function isLightBlocker(block: BlockType): boolean {
  return isSolid(block) && !isTransparent(block);
}

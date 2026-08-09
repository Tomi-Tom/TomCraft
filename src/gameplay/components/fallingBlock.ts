/**
 * @file fallingBlock.ts
 * @description Falling-block component storing the block type and its origin world position
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface FallingBlock {
  blockType: number;
  /** World position where it originated */
  originX: number;
  originY: number;
  originZ: number;
}

export const fallingBlocks = new ComponentStore<FallingBlock>();

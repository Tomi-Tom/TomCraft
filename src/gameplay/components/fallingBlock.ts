import { ComponentStore } from '../../core/ecs/component';

export interface FallingBlock {
  blockType: number;
  /** World position where it originated */
  originX: number;
  originY: number;
  originZ: number;
}

export const fallingBlocks = new ComponentStore<FallingBlock>();

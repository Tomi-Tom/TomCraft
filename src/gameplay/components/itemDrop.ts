/**
 * @file itemDrop.ts
 * @description Item-drop component storing block type, stack count, age and bobbing offset
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface ItemDrop {
  blockType: number;
  count: number;
  age: number;
  bobOffset: number;
}

export const itemDrops = new ComponentStore<ItemDrop>();

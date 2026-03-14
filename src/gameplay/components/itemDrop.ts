import { ComponentStore } from '../../core/ecs/component';

export interface ItemDrop {
  blockType: number;
  count: number;
  age: number;
  bobOffset: number;
}

export const itemDrops = new ComponentStore<ItemDrop>();

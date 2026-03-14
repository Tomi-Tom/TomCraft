import { ComponentStore } from '../../core/ecs/component';

export interface InventorySlot {
  type: number;
  count: number;
  durability?: number;
}

export interface Inventory {
  slots: Array<InventorySlot | null>;
  size: number;
}

export const inventories = new ComponentStore<Inventory>();

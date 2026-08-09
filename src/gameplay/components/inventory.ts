/**
 * @file inventory.ts
 * @description Inventory component store: slot array with type, count, durability and enchantments
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';

export interface InventorySlot {
  type: number;
  count: number;
  durability?: number;
  enchantments?: Record<string, number>;
}

export interface Inventory {
  slots: Array<InventorySlot | null>;
  size: number;
}

export const inventories = new ComponentStore<Inventory>();

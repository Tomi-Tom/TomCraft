/**
 * @file durabilitySystem.ts
 * @description Deferred tool durability queue applying wear with Unbreaking rolls and item breakage
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { Entity } from '../../core/ecs/entity';
import { inventories } from '../components/inventory';
import { getToolDef, isToolItem } from './toolDefs';
import { getEnchantLevel } from '../data/enchantments';

/**
 * Pending durability costs queued by other systems (e.g. block
 * breaking, combat). Each entry identifies the entity + slot index
 * and the amount of durability to consume (usually 1).
 */
interface DurabilityCost {
  entity: Entity;
  slot: number;
  amount: number;
}

const pending: DurabilityCost[] = [];

export function queueDurabilityCost(entity: Entity, slot: number, amount: number): void {
  pending.push({ entity, slot, amount });
}

export function initSlotDurability(itemType: number): number | undefined {
  const def = getToolDef(itemType);
  return def ? def.durability : undefined;
}

export function createDurabilitySystem(): System {
  return {
    name: 'durability',
    update(): void {
      processPending();
    },
  };
}

function processPending(): void {
  while (pending.length > 0) {
    const cost = pending.pop();
    if (!cost) break;
    applyCost(cost);
  }
}

function applyCost(cost: DurabilityCost): void {
  const inv = inventories.get(cost.entity);
  if (!inv) return;

  const slot = inv.slots[cost.slot];
  if (!slot || !isToolItem(slot.type)) return;

  if (slot.durability === undefined) {
    slot.durability = initSlotDurability(slot.type);
  }
  if (slot.durability === undefined) return;

  const ubLevel = getEnchantLevel(slot.enchantments, 'unbreaking');
  if (ubLevel > 0 && Math.random() > 1 / (ubLevel + 1)) return;

  slot.durability -= cost.amount;
  if (slot.durability <= 0) {
    inv.slots[cost.slot] = null;
  }
}

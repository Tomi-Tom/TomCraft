/**
 * @file armor.ts
 * @description Armor slot component plus slot mapping, defense points and per-piece durability damage
 * @author Tomi-Tom
 */

import { ComponentStore } from '../../core/ecs/component';
import { BlockType } from '../../world/block/blockType';
import type { InventorySlot } from './inventory';

export interface ArmorSlots {
  helmet: InventorySlot | null;
  chestplate: InventorySlot | null;
  leggings: InventorySlot | null;
  boots: InventorySlot | null;
}

export const armorSlots = new ComponentStore<ArmorSlots>();

type SlotName = keyof ArmorSlots;

const ARMOR_SLOT_MAP: Partial<Record<number, SlotName>> = {
  [BlockType.LEATHER_HELMET]: 'helmet',
  [BlockType.LEATHER_CHESTPLATE]: 'chestplate',
  [BlockType.LEATHER_LEGGINGS]: 'leggings',
  [BlockType.LEATHER_BOOTS]: 'boots',
  [BlockType.IRON_HELMET]: 'helmet',
  [BlockType.IRON_CHESTPLATE]: 'chestplate',
  [BlockType.IRON_LEGGINGS]: 'leggings',
  [BlockType.IRON_BOOTS]: 'boots',
  [BlockType.GOLD_HELMET]: 'helmet',
  [BlockType.GOLD_CHESTPLATE]: 'chestplate',
  [BlockType.GOLD_LEGGINGS]: 'leggings',
  [BlockType.GOLD_BOOTS]: 'boots',
  [BlockType.DIAMOND_HELMET]: 'helmet',
  [BlockType.DIAMOND_CHESTPLATE]: 'chestplate',
  [BlockType.DIAMOND_LEGGINGS]: 'leggings',
  [BlockType.DIAMOND_BOOTS]: 'boots',
};

const ARMOR_POINTS: Partial<Record<number, number>> = {
  [BlockType.LEATHER_HELMET]: 1,
  [BlockType.LEATHER_CHESTPLATE]: 3,
  [BlockType.LEATHER_LEGGINGS]: 2,
  [BlockType.LEATHER_BOOTS]: 1,
  [BlockType.IRON_HELMET]: 2,
  [BlockType.IRON_CHESTPLATE]: 6,
  [BlockType.IRON_LEGGINGS]: 5,
  [BlockType.IRON_BOOTS]: 2,
  [BlockType.GOLD_HELMET]: 2,
  [BlockType.GOLD_CHESTPLATE]: 5,
  [BlockType.GOLD_LEGGINGS]: 3,
  [BlockType.GOLD_BOOTS]: 1,
  [BlockType.DIAMOND_HELMET]: 3,
  [BlockType.DIAMOND_CHESTPLATE]: 8,
  [BlockType.DIAMOND_LEGGINGS]: 6,
  [BlockType.DIAMOND_BOOTS]: 3,
};

const ARMOR_DURABILITY: Partial<Record<number, number>> = {
  [BlockType.LEATHER_HELMET]: 55,
  [BlockType.LEATHER_CHESTPLATE]: 55,
  [BlockType.LEATHER_LEGGINGS]: 55,
  [BlockType.LEATHER_BOOTS]: 55,
  [BlockType.IRON_HELMET]: 165,
  [BlockType.IRON_CHESTPLATE]: 165,
  [BlockType.IRON_LEGGINGS]: 165,
  [BlockType.IRON_BOOTS]: 165,
  [BlockType.GOLD_HELMET]: 77,
  [BlockType.GOLD_CHESTPLATE]: 77,
  [BlockType.GOLD_LEGGINGS]: 77,
  [BlockType.GOLD_BOOTS]: 77,
  [BlockType.DIAMOND_HELMET]: 363,
  [BlockType.DIAMOND_CHESTPLATE]: 363,
  [BlockType.DIAMOND_LEGGINGS]: 363,
  [BlockType.DIAMOND_BOOTS]: 363,
};

export function isArmor(type: number): boolean {
  return ARMOR_SLOT_MAP[type] !== undefined;
}

export function getArmorSlot(type: number): SlotName | null {
  return ARMOR_SLOT_MAP[type] ?? null;
}

export function getArmorPoints(slots: ArmorSlots): number {
  let total = 0;
  for (const piece of [slots.helmet, slots.chestplate, slots.leggings, slots.boots]) {
    if (piece) total += ARMOR_POINTS[piece.type] ?? 0;
  }
  return total;
}

export function getArmorMaxDurability(type: number): number {
  return ARMOR_DURABILITY[type] ?? 0;
}

export function damageArmorPieces(slots: ArmorSlots): void {
  for (const key of ['helmet', 'chestplate', 'leggings', 'boots'] as SlotName[]) {
    const piece = slots[key];
    if (!piece) continue;
    const maxDur = getArmorMaxDurability(piece.type);
    if (maxDur <= 0) continue;
    piece.durability = (piece.durability ?? maxDur) - 1;
    if (piece.durability <= 0) slots[key] = null;
  }
}

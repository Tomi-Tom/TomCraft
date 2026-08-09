/**
 * @file armorSlotUI.ts
 * @description Armor slot UI: builds equipment slots, handles equip/unequip clicks and refreshes icons
 * @author Tomi-Tom
 */

import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type InventorySlot } from '../gameplay/components/inventory';
import { armorSlots, isArmor, getArmorSlot, type ArmorSlots } from '../gameplay/components/armor';
import { renderSlot } from './slotRenderer';
import { showTooltip, hideTooltip } from './inventoryInteractions';

const ARMOR_NAMES: (keyof ArmorSlots)[] = ['helmet', 'chestplate', 'leggings', 'boots'];

export type ArmorEls = Record<keyof ArmorSlots, HTMLElement | null>;

export function createArmorEls(): ArmorEls {
  return { helmet: null, chestplate: null, leggings: null, boots: null };
}

export function getArmor(): ArmorSlots | undefined {
  const p = queryEntities([playerTags, inventories]);
  return p.length > 0 ? armorSlots.get(p[0]) : undefined;
}

export function buildArmorSlots(
  armorEls: ArmorEls,
  tipEl: HTMLElement | null,
  onArmorClick: (name: keyof ArmorSlots) => void,
): void {
  for (const name of ARMOR_NAMES) {
    const el = document.getElementById(`inv-armor-${name}`);
    if (!el) continue;
    armorEls[name] = el;
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      onArmorClick(name);
    });
    if (tipEl) {
      const tip = tipEl;
      el.addEventListener('mouseenter', () => {
        const armor = getArmor();
        showTooltip(el, armor?.[name] ?? null, tip);
      });
      el.addEventListener('mouseleave', () => hideTooltip(tip));
    }
  }
}

export function handleArmorClick(
  slot: keyof ArmorSlots,
  cursor: InventorySlot | null,
): { cursor: InventorySlot | null; changed: boolean } {
  const armor = getArmor();
  if (!armor) return { cursor, changed: false };
  const equipped = armor[slot];
  if (cursor && isArmor(cursor.type)) {
    const target = getArmorSlot(cursor.type);
    if (target !== slot) return { cursor, changed: false };
    armor[slot] = cursor;
    return { cursor: equipped, changed: true };
  } else if (!cursor && equipped) {
    armor[slot] = null;
    return { cursor: equipped, changed: true };
  }
  return { cursor, changed: false };
}

export function refreshArmorSlots(armorEls: ArmorEls): void {
  const armor = getArmor();
  for (const name of ARMOR_NAMES) {
    const el = armorEls[name];
    if (!el) continue;
    const piece = armor?.[name] ?? null;
    renderSlot(el, piece);
    const icon = el.querySelector('.inv-slot-armor-icon') as HTMLElement | null;
    if (icon) icon.style.display = piece ? 'none' : '';
  }
}

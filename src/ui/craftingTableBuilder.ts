/**
 * @file craftingTableBuilder.ts
 * @description Slot element factory and section builder shared by crafting-style inventory panels
 * @author Tomi-Tom
 */

import type { InventorySlot } from '../gameplay/components/inventory';
import { showTooltip, hideTooltip } from './inventoryInteractions';

export function mkSlot(
  click: (e: MouseEvent) => void,
  ctx: (e: MouseEvent) => void,
  getData: () => InventorySlot | null,
  tipEl: HTMLElement | null,
): HTMLElement {
  const el = document.createElement('div');
  el.className = 'inv-slot';
  el.addEventListener('click', click);
  el.addEventListener('contextmenu', ctx);
  if (tipEl) {
    el.addEventListener('mouseenter', () => showTooltip(el, getData(), tipEl));
    el.addEventListener('mouseleave', () => hideTooltip(tipEl));
  }
  return el;
}

export function buildSlotSection(
  containerId: string,
  arr: HTMLElement[],
  base: number,
  count: number,
  createSlot: (si: number) => HTMLElement,
): void {
  const ct = document.getElementById(containerId);
  if (!ct) return;
  for (let i = 0; i < count; i++) {
    const el = createSlot(base + i);
    ct.appendChild(el);
    arr.push(el);
  }
}

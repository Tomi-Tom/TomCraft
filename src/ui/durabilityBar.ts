/**
 * @file durabilityBar.ts
 * @description Appends a color-coded durability bar to tool slots based on remaining uses
 * @author Tomi-Tom
 */

// ─── Durability bar rendering for inventory / hotbar slots ────────────────────
import { getToolDef } from '../gameplay/systems/toolDefs';
import { isToolItem } from '../gameplay/systems/toolDefs';
import type { InventorySlot } from '../gameplay/components/inventory';

/** Return a CSS color string based on remaining durability ratio. */
function barColor(ratio: number): string {
  if (ratio > 0.5) return '#4caf50';
  if (ratio > 0.25) return '#ffeb3b';
  return '#f44336';
}

/**
 * If the slot holds a tool with durability data, append a 2px bar at the
 * bottom of `parent`. The bar width and colour reflect remaining durability.
 */
export function appendDurabilityBar(parent: HTMLElement, slot: InventorySlot | null): void {
  if (!slot) return;
  if (!isToolItem(slot.type)) return;
  if (slot.durability === undefined) return;

  const def = getToolDef(slot.type);
  if (!def) return;

  const ratio = Math.max(0, slot.durability / def.durability);
  if (ratio >= 1) return;

  const bar = document.createElement('div');
  bar.className = 'dur-bar';
  bar.style.cssText =
    `position:absolute;bottom:1px;left:2px;height:2px;` +
    `width:${Math.round(ratio * 100)}%;` +
    `background:${barColor(ratio)};pointer-events:none;`;
  parent.appendChild(bar);
}

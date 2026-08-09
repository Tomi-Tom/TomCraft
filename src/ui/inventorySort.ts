/**
 * @file inventorySort.ts
 * @description Sorts storage slots by block type, merging identical stacks and pushing gaps last
 * @author Tomi-Tom
 */

import type { Inventory, InventorySlot } from '../gameplay/components/inventory';

/** Sort storage slots by block type, stacking same-type items. */
export function sortStorageSlots(inv: Inventory, start: number, count: number): void {
  const end = start + count;
  // Stack same-type items
  for (let i = start; i < end; i++) {
    const a = inv.slots[i];
    if (!a) continue;
    for (let j = i + 1; j < end; j++) {
      const b = inv.slots[j];
      if (b && b.type === a.type) {
        a.count += b.count;
        inv.slots[j] = null;
      }
    }
  }
  // Sort non-null by type, nulls at end
  const items = inv.slots.slice(start, end).filter((s): s is InventorySlot => s !== null);
  items.sort((a, b) => a.type - b.type);
  for (let i = start; i < end; i++) inv.slots[i] = items[i - start] ?? null;
}

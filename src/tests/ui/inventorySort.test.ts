/**
 * Phase 7.A — coverage for src/ui/inventorySort.ts (was 0%). The sort
 * function is small but central: it runs every time the player presses
 * the inventory "sort" button, so a regression directly trashes player
 * inventories.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { sortStorageSlots } from '../../ui/inventorySort';
import type { Inventory, InventorySlot } from '../../gameplay/components/inventory';

function inv(slots: (InventorySlot | null)[]): Inventory {
  return { slots, size: slots.length };
}

function s(type: number, count: number): InventorySlot {
  return { type, count };
}

describe('sortStorageSlots', () => {
  it('stacks two same-type slots into one', () => {
    const i = inv([s(1, 5), s(1, 3), null]);
    sortStorageSlots(i, 0, 3);
    expect(i.slots[0]).toEqual({ type: 1, count: 8 });
    expect(i.slots[1]).toBeNull();
    expect(i.slots[2]).toBeNull();
  });

  it('stacks N same-type slots into the first one', () => {
    const i = inv([s(2, 1), s(2, 2), s(2, 3), s(2, 4)]);
    sortStorageSlots(i, 0, 4);
    expect(i.slots[0]).toEqual({ type: 2, count: 10 });
    expect(i.slots[1]).toBeNull();
    expect(i.slots[2]).toBeNull();
    expect(i.slots[3]).toBeNull();
  });

  it('sorts non-null slots by type ascending', () => {
    const i = inv([s(5, 1), s(2, 1), s(8, 1)]);
    sortStorageSlots(i, 0, 3);
    expect(i.slots[0]?.type).toBe(2);
    expect(i.slots[1]?.type).toBe(5);
    expect(i.slots[2]?.type).toBe(8);
  });

  it('packs nulls at the end after sorting', () => {
    const i = inv([null, s(3, 1), null, s(1, 1), null]);
    sortStorageSlots(i, 0, 5);
    expect(i.slots[0]?.type).toBe(1);
    expect(i.slots[1]?.type).toBe(3);
    expect(i.slots[2]).toBeNull();
    expect(i.slots[3]).toBeNull();
    expect(i.slots[4]).toBeNull();
  });

  it('combines stacking + sorting in one pass', () => {
    const i = inv([s(5, 2), s(2, 1), s(5, 3), s(8, 1), s(2, 4)]);
    sortStorageSlots(i, 0, 5);
    expect(i.slots[0]).toEqual({ type: 2, count: 5 });
    expect(i.slots[1]).toEqual({ type: 5, count: 5 });
    expect(i.slots[2]).toEqual({ type: 8, count: 1 });
    expect(i.slots[3]).toBeNull();
    expect(i.slots[4]).toBeNull();
  });

  it('does not touch slots outside [start, start+count)', () => {
    // Hotbar at index 6-7 should NOT be sorted
    const i = inv([s(5, 1), s(2, 1), null, null, null, null, s(99, 7), s(100, 1)]);
    sortStorageSlots(i, 0, 6);
    expect(i.slots[6]).toEqual({ type: 99, count: 7 });
    expect(i.slots[7]).toEqual({ type: 100, count: 1 });
  });

  it('is a no-op on an empty range', () => {
    const i = inv([s(1, 1), s(2, 1)]);
    const before = JSON.parse(JSON.stringify(i.slots));
    sortStorageSlots(i, 5, 0);
    expect(i.slots).toEqual(before);
  });

  it('is a no-op on an all-null range', () => {
    const i = inv([null, null, null]);
    sortStorageSlots(i, 0, 3);
    expect(i.slots).toEqual([null, null, null]);
  });

  it('preserves total item counts (no item creation/destruction)', () => {
    const i = inv([s(1, 3), s(2, 5), s(1, 2), s(3, 1), s(2, 4)]);
    const totalBefore = i.slots.reduce((sum, slot) => sum + (slot?.count ?? 0), 0);
    sortStorageSlots(i, 0, 5);
    const totalAfter = i.slots.reduce((sum, slot) => sum + (slot?.count ?? 0), 0);
    expect(totalAfter).toBe(totalBefore);
  });
});

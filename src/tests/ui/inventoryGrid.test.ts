/**
 * Phase 2.9.2 — InventoryGrid component coverage. Mocks itemIcons
 * and textureAtlas (they need a Canvas / atlas pipeline that's not
 * available in jsdom) and verifies the layout, refresh, and
 * click-routing behaviour.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../ui/itemIcons', () => ({
  getItemIconDataUrl: () => 'data:image/png;base64,fake',
}));
vi.mock('../../render/textureAtlas', () => ({
  getAtlasCanvas: () => document.createElement('canvas'),
}));

import { createInventoryGrid, STANDARD_INVENTORY_LAYOUT } from '../../ui/components/inventoryGrid';
import type { SlotData } from '../../ui/components/slot';

beforeEach(() => {
  document.body.innerHTML = '';
});

function makeParent(): HTMLElement {
  const el = document.createElement('div');
  document.body.appendChild(el);
  return el;
}

describe('createInventoryGrid', () => {
  it('builds one DOM element per slot in each range', () => {
    const storage = makeParent();
    const hotbar = makeParent();
    const data = new Map<number, SlotData>();
    const grid = createInventoryGrid({
      ranges: [
        { kind: 'inv', start: 0, count: 27, parent: storage },
        { kind: 'hotbar', start: 27, count: 9, parent: hotbar },
      ],
      source: (i) => data.get(i) ?? null,
    });
    expect(storage.children).toHaveLength(27);
    expect(hotbar.children).toHaveLength(9);
    expect(grid.elements.size).toBe(36);
  });

  it('refresh() re-reads source and updates the DOM in place', () => {
    const parent = makeParent();
    const data = new Map<number, SlotData>();
    const grid = createInventoryGrid({
      ranges: [{ kind: 'inv', start: 0, count: 3, parent }],
      source: (i) => data.get(i) ?? null,
    });
    expect(parent.querySelector('.inv-slot-count')).toBeNull();
    data.set(0, { type: 1, count: 5 });
    grid.refresh();
    expect(parent.querySelector('.inv-slot-count')?.textContent).toBe('5');
  });

  it('refreshSlot() updates only one slot', () => {
    const parent = makeParent();
    const data = new Map<number, SlotData>();
    const grid = createInventoryGrid({
      ranges: [{ kind: 'inv', start: 0, count: 3, parent }],
      source: (i) => data.get(i) ?? null,
    });
    data.set(0, { type: 1, count: 5 });
    data.set(1, { type: 2, count: 9 });
    grid.refreshSlot(0);
    // Only slot 0 was re-rendered; slot 1 still empty
    const slots = parent.querySelectorAll('.inv-slot');
    expect(slots[0].querySelector('.inv-slot-count')?.textContent).toBe('5');
    expect(slots[1].querySelector('.inv-slot-count')).toBeNull();
  });

  it('click handler receives the slot index', () => {
    const parent = makeParent();
    const fn = vi.fn();
    const data = new Map<number, SlotData>([
      [0, { type: 1, count: 1 }],
      [1, { type: 2, count: 1 }],
    ]);
    createInventoryGrid({
      ranges: [{ kind: 'inv', start: 0, count: 2, parent }],
      source: (i) => data.get(i) ?? null,
      onLeftClick: fn,
    });
    const slots = parent.querySelectorAll('.inv-slot');
    slots[1].dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(fn).toHaveBeenCalledWith(1, expect.any(MouseEvent));
  });

  it('STANDARD_INVENTORY_LAYOUT has the expected magic numbers', () => {
    expect(STANDARD_INVENTORY_LAYOUT.STORAGE_OFFSET).toBe(0);
    expect(STANDARD_INVENTORY_LAYOUT.STORAGE_COUNT).toBe(27);
    expect(STANDARD_INVENTORY_LAYOUT.HOTBAR_OFFSET).toBe(27);
    expect(STANDARD_INVENTORY_LAYOUT.HOTBAR_COUNT).toBe(9);
    expect(STANDARD_INVENTORY_LAYOUT.TOTAL).toBe(36);
  });

  it('refreshSlot() of an unknown index is a safe no-op', () => {
    const parent = makeParent();
    const grid = createInventoryGrid({
      ranges: [{ kind: 'inv', start: 0, count: 1, parent }],
      source: () => null,
    });
    expect(() => grid.refreshSlot(99)).not.toThrow();
  });
});

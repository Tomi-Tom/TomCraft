/**
 * @file slotRenderer.ts
 * @description Slot rendering with cursor swap/merge, right-click split and inventory insertion
 * @author Tomi-Tom
 */

// ─── Shared slot rendering and inventory helpers ─────────────────────────────
import type { Inventory, InventorySlot } from '../gameplay/components/inventory';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';
import { appendDurabilityBar } from './durabilityBar';

const STORAGE_START = 0;
const STORAGE_COUNT = 27;
const HOTBAR_START = 27;
const HOTBAR_COUNT = 9;

export function renderSlot(el: HTMLElement | null, slot: InventorySlot | null): void {
  if (!el) return;
  el.innerHTML = '';
  if (!slot) return;
  const atlas = getAtlasCanvas();
  if (atlas) {
    const img = document.createElement('img');
    img.src = getItemIconDataUrl(slot.type, atlas);
    img.style.cssText =
      'width:85%;height:85%;margin:7.5%;image-rendering:pixelated;pointer-events:none;';
    el.appendChild(img);
  }
  if (slot.count > 1) {
    const b = document.createElement('span');
    b.className = 'inv-count';
    b.textContent = String(slot.count);
    el.appendChild(b);
  }
  appendDurabilityBar(el, slot);
}

/** Swap or merge cursor with an inventory slot; returns updated cursor. */
export function swapOrMerge(
  cursor: InventorySlot | null,
  slot: InventorySlot | null,
  set: (s: InventorySlot | null) => void,
): InventorySlot | null {
  if (!cursor) {
    if (!slot) return null;
    set(null);
    return { ...slot };
  }
  if (!slot) {
    set({ ...cursor });
    return null;
  }
  if (cursor.type === slot.type) {
    const t = cursor.count + slot.count;
    set({ type: slot.type, count: Math.min(64, t) });
    return t > 64 ? { type: cursor.type, count: t - 64 } : null;
  }
  set({ ...cursor });
  return { ...slot };
}

/** Right-click: pick up half, or place one item. Returns updated cursor. */
export function rightClickSlot(
  cursor: InventorySlot | null,
  slot: InventorySlot | null,
  set: (s: InventorySlot | null) => void,
): InventorySlot | null {
  if (!cursor) {
    if (!slot) return null;
    const h = Math.ceil(slot.count / 2);
    set(slot.count - h > 0 ? { type: slot.type, count: slot.count - h } : null);
    return { type: slot.type, count: h };
  }
  if (!slot || slot.type === cursor.type) {
    set({ type: cursor.type, count: (slot?.count ?? 0) + 1 });
    return cursor.count <= 1 ? null : { type: cursor.type, count: cursor.count - 1 };
  }
  return cursor;
}

/** Take crafting result into cursor. Returns updated cursor, decrements grid. */
export function takeResult(
  cursor: InventorySlot | null,
  output: InventorySlot | null,
  grid: (InventorySlot | null)[],
): InventorySlot | null {
  if (!output) return cursor;
  if (cursor && cursor.type !== output.type) return cursor;
  const newCur = cursor
    ? { type: cursor.type, count: cursor.count + output.count }
    : { type: output.type, count: output.count };
  for (let i = 0; i < grid.length; i++) {
    const s = grid[i];
    if (s) {
      s.count--;
      if (s.count <= 0) grid[i] = null;
    }
  }
  return newCur;
}

/** Return grid items to inventory and clear grid. */
export function returnGrid(grid: (InventorySlot | null)[], inv: Inventory | undefined): void {
  for (let i = 0; i < grid.length; i++) {
    const s = grid[i];
    if (s && inv) addToInv(inv, s.type, s.count);
    grid[i] = null;
  }
}

/** Return cursor items to inventory and nullify. */
export function returnCursor(
  cursor: InventorySlot | null,
  inv: Inventory | undefined,
): InventorySlot | null {
  if (!cursor) return null;
  if (inv) addToInv(inv, cursor.type, cursor.count);
  return null;
}

/** Update cursor display element. */
export function renderCursor(cursorEl: HTMLElement, cursor: InventorySlot | null): void {
  if (!cursor) cursorEl.style.display = 'none';
  else {
    cursorEl.style.display = 'block';
    renderSlot(cursorEl, cursor);
  }
}

export function addToInv(inv: Inventory, type: number, count: number): void {
  let rem = count;
  const ranges = [
    [HOTBAR_START, HOTBAR_START + HOTBAR_COUNT],
    [STORAGE_START, STORAGE_START + STORAGE_COUNT],
  ];
  for (const [s, e] of ranges) {
    for (let i = s; i < e && rem > 0; i++) {
      const sl = inv.slots[i];
      if (sl && sl.type === type && sl.count < 64) {
        const a = Math.min(rem, 64 - sl.count);
        sl.count += a;
        rem -= a;
      }
    }
  }
  for (const [s, e] of ranges) {
    for (let i = s; i < e && rem > 0; i++) {
      if (!inv.slots[i]) {
        inv.slots[i] = { type, count: Math.min(rem, 64) };
        rem -= Math.min(rem, 64);
      }
    }
  }
}

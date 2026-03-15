// ─── Shared inventory interactions: drag, shift-click, tooltips ──────────────
import type { Inventory, InventorySlot } from '../gameplay/components/inventory';
import { BLOCK_NAMES } from './blockNames';

const STORAGE_START = 0;
const STORAGE_COUNT = 27;
const HOTBAR_START = 27;
const HOTBAR_COUNT = 9;

export interface DragState {
  active: boolean;
  button: 0 | 2;
  indices: number[];
  startCursor: InventorySlot | null;
  originalSlots: Map<number, InventorySlot | null>;
}

export function createDragState(): DragState {
  return {
    active: false,
    button: 0,
    indices: [],
    startCursor: null,
    originalSlots: new Map(),
  };
}

export function startDrag(state: DragState, button: 0 | 2, cursor: InventorySlot | null): void {
  if (!cursor) return;
  state.active = true;
  state.button = button;
  state.indices = [];
  state.startCursor = { ...cursor };
  state.originalSlots = new Map();
}

export function canAddDragSlot(
  state: DragState,
  slotIdx: number,
  current: InventorySlot | null,
): boolean {
  if (!state.active || !state.startCursor) return false;
  if (state.indices.includes(slotIdx)) return false;
  if (current && current.type !== state.startCursor.type) return false;
  if (current && current.count >= 64) return false;
  return true;
}

export function addDragSlot(
  state: DragState,
  slotIdx: number,
  current: InventorySlot | null,
): void {
  state.indices.push(slotIdx);
  if (!state.originalSlots.has(slotIdx)) {
    state.originalSlots.set(slotIdx, current ? { ...current } : null);
  }
}

/** Compute the preview distribution for left-drag. */
export function computeLeftDragPreview(state: DragState, inv: Inventory): InventorySlot | null {
  if (!state.startCursor) return null;
  const total = state.startCursor.count;
  const n = state.indices.length;
  if (n === 0) return { ...state.startCursor };
  const perSlot = Math.floor(total / n);
  if (perSlot < 1) return { ...state.startCursor };
  applyDragToSlots(state, inv, perSlot);
  const used = perSlot * n;
  return total - used > 0 ? { type: state.startCursor.type, count: total - used } : null;
}

function applyDragToSlots(state: DragState, inv: Inventory, perSlot: number): void {
  const type = state.startCursor?.type;
  if (type === undefined) return;
  for (const idx of state.indices) {
    const orig = state.originalSlots.get(idx);
    const base = orig && orig.type === type ? orig.count : 0;
    inv.slots[idx] = { type, count: Math.min(64, base + perSlot) };
  }
}

/** Compute preview for right-drag (1 per slot). */
export function computeRightDragPreview(state: DragState, inv: Inventory): InventorySlot | null {
  if (!state.startCursor) return null;
  const type = state.startCursor.type;
  let remaining = state.startCursor.count;
  for (const idx of state.indices) {
    if (remaining <= 0) break;
    const orig = state.originalSlots.get(idx);
    const base = orig && orig.type === type ? orig.count : 0;
    if (base < 64) {
      inv.slots[idx] = { type, count: base + 1 };
      remaining--;
    }
  }
  return remaining > 0 ? { type, count: remaining } : null;
}

export function cancelDrag(state: DragState, inv: Inventory): void {
  for (const [idx, orig] of state.originalSlots) inv.slots[idx] = orig;
  resetDrag(state);
}

export function resetDrag(state: DragState): void {
  state.active = false;
  state.indices = [];
  state.startCursor = null;
  state.originalSlots = new Map();
}

/** Shift-click: move items between storage and hotbar. */
export function shiftClickMove(inv: Inventory, fromIdx: number): void {
  const isHotbar = fromIdx >= HOTBAR_START && fromIdx < HOTBAR_START + HOTBAR_COUNT;
  const toStart = isHotbar ? STORAGE_START : HOTBAR_START;
  const toEnd = isHotbar ? STORAGE_START + STORAGE_COUNT : HOTBAR_START + HOTBAR_COUNT;
  moveSlotToRange(inv, fromIdx, toStart, toEnd);
}

function moveSlotToRange(inv: Inventory, fromIdx: number, toStart: number, toEnd: number): void {
  const slot = inv.slots[fromIdx];
  if (!slot) return;
  let rem = slot.count;
  rem = stackIntoExisting(inv, slot.type, rem, toStart, toEnd);
  rem = fillEmpty(inv, slot.type, rem, toStart, toEnd);
  inv.slots[fromIdx] = rem > 0 ? { type: slot.type, count: rem } : null;
}

function stackIntoExisting(
  inv: Inventory,
  type: number,
  count: number,
  start: number,
  end: number,
): number {
  let rem = count;
  for (let i = start; i < end && rem > 0; i++) {
    const s = inv.slots[i];
    if (s && s.type === type && s.count < 64) {
      const add = Math.min(rem, 64 - s.count);
      s.count += add;
      rem -= add;
    }
  }
  return rem;
}

function fillEmpty(
  inv: Inventory,
  type: number,
  count: number,
  start: number,
  end: number,
): number {
  let rem = count;
  for (let i = start; i < end && rem > 0; i++) {
    if (!inv.slots[i]) {
      const put = Math.min(rem, 64);
      inv.slots[i] = { type, count: put };
      rem -= put;
    }
  }
  return rem;
}

/** Shift-click for crafting table: move between grid and inv. */
export function shiftClickCraftGrid(
  grid: (InventorySlot | null)[],
  gridIdx: number,
  inv: Inventory,
): void {
  const slot = grid[gridIdx];
  if (!slot) return;
  let rem = slot.count;
  rem = stackIntoExisting(inv, slot.type, rem, HOTBAR_START, HOTBAR_START + HOTBAR_COUNT);
  rem = stackIntoExisting(inv, slot.type, rem, STORAGE_START, STORAGE_START + STORAGE_COUNT);
  rem = fillEmpty(inv, slot.type, rem, HOTBAR_START, HOTBAR_START + HOTBAR_COUNT);
  rem = fillEmpty(inv, slot.type, rem, STORAGE_START, STORAGE_START + STORAGE_COUNT);
  grid[gridIdx] = rem > 0 ? { type: slot.type, count: rem } : null;
}

export function showTooltip(
  el: HTMLElement,
  slot: InventorySlot | null,
  tooltipEl: HTMLElement,
): void {
  if (!slot) {
    tooltipEl.style.display = 'none';
    return;
  }
  const name = BLOCK_NAMES[slot.type];
  if (!name) {
    tooltipEl.style.display = 'none';
    return;
  }
  tooltipEl.textContent = name;
  tooltipEl.style.display = 'block';
  const r = el.getBoundingClientRect();
  tooltipEl.style.left = `${r.left + r.width / 2 - tooltipEl.offsetWidth / 2}px`;
  tooltipEl.style.top = `${r.top - 30}px`;
}

export function hideTooltip(tooltipEl: HTMLElement): void {
  tooltipEl.style.display = 'none';
}

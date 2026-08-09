/**
 * InventoryGrid — Phase 2.9.2 foundation.
 *
 * The standard player inventory layout (storage 27 + hotbar 9 = 36) is
 * currently re-implemented in 6 places (inventoryUI, chestUI, furnaceUI,
 * enchantUI, tradeUI, craftingTableUI). Each invents its own slot-index
 * constants and looped render code.
 *
 * createInventoryGrid centralises the convention: pass the parent element
 * + the layout sections and get an object that owns the slot DOM nodes
 * and exposes refresh(). Per-screen migrations come later; this is the
 * shared API they will land on.
 *
 * @author Tomi-Tom
 */

import { createSlot, refreshSlot, type SlotData, type SlotConfig } from './slot';
import type { Disposable } from '../utils/disposable';

export interface SlotRange {
  /** Logical kind passed through to createSlot.kind. */
  kind: SlotConfig['kind'];
  /** First slot index (inclusive) inside the inventory.slots array. */
  start: number;
  /** Number of consecutive slots covered. */
  count: number;
  /** DOM element to append slots into. Each slot becomes a child. */
  parent: HTMLElement;
}

export interface InventoryGridConfig {
  ranges: SlotRange[];
  /** Read function returning the snapshot for a given slot index. The
   *  caller decides where the data lives (player inventory, chest tile
   *  entity, furnace fuel, etc.). */
  source: (slotIndex: number) => SlotData | null | undefined;
  /** Optional click/right-click/shift-click hooks. The slot index is
   *  passed through so one handler can route everything. */
  onLeftClick?: (slotIndex: number, ev: MouseEvent) => void;
  onRightClick?: (slotIndex: number, ev: MouseEvent) => void;
  onShiftClick?: (slotIndex: number, ev: MouseEvent) => void;
  onMouseEnter?: (slotIndex: number, ev: MouseEvent) => void;
  onMouseLeave?: (slotIndex: number, ev: MouseEvent) => void;
  /** Optional disposer; passed down so slot listeners auto-detach. */
  disposer?: Disposable;
}

export interface InventoryGrid {
  /** Re-read every slot from `source` and update the DOM in place. */
  refresh(): void;
  /** Re-render only one slot (cheaper for hover updates). */
  refreshSlot(slotIndex: number): void;
  /** All registered slot DOM elements, keyed by their inventory index. */
  readonly elements: ReadonlyMap<number, HTMLElement>;
}

/** Build the grid: append a slot element per (range × index) inside its
 *  parent. Returns an InventoryGrid handle. */
export function createInventoryGrid(cfg: InventoryGridConfig): InventoryGrid {
  const elements = new Map<number, HTMLElement>();

  for (const range of cfg.ranges) {
    for (let i = 0; i < range.count; i++) {
      const slotIndex = range.start + i;
      const el = createSlot({
        kind: range.kind,
        index: slotIndex,
        data: cfg.source(slotIndex),
        onLeftClick: cfg.onLeftClick && ((ev) => cfg.onLeftClick?.(slotIndex, ev)),
        onRightClick: cfg.onRightClick && ((ev) => cfg.onRightClick?.(slotIndex, ev)),
        onShiftClick: cfg.onShiftClick && ((ev) => cfg.onShiftClick?.(slotIndex, ev)),
        onMouseEnter: cfg.onMouseEnter && ((ev) => cfg.onMouseEnter?.(slotIndex, ev)),
        onMouseLeave: cfg.onMouseLeave && ((ev) => cfg.onMouseLeave?.(slotIndex, ev)),
        disposer: cfg.disposer,
      });
      range.parent.appendChild(el);
      elements.set(slotIndex, el);
    }
  }

  return {
    refresh(): void {
      for (const [slotIndex, el] of elements) {
        refreshSlot(el, cfg.source(slotIndex));
      }
    },
    refreshSlot(slotIndex: number): void {
      const el = elements.get(slotIndex);
      if (el) refreshSlot(el, cfg.source(slotIndex));
    },
    elements,
  };
}

/** Standard layout matching the existing inventory model: 27 storage
 *  slots [0..26] + 9 hotbar slots [27..35]. The 6 panels share these
 *  constants; centralising them removes the magic-number duplication. */
export const STANDARD_INVENTORY_LAYOUT = {
  STORAGE_OFFSET: 0,
  STORAGE_COUNT: 27,
  HOTBAR_OFFSET: 27,
  HOTBAR_COUNT: 9,
  TOTAL: 36,
} as const;

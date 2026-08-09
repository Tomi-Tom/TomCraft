/**
 * @file inventorySlotBuilder.ts
 * @description Builds inventory slot elements and routes clicks to storage, hotbar or craft grid
 * @author Tomi-Tom
 */

import type { InventorySlot, Inventory } from '../gameplay/components/inventory';
import { swapOrMerge, rightClickSlot } from './slotRenderer';
import {
  cancelDragRestore,
  shiftClickMove,
  shiftClickCraftGrid,
  showTooltip,
  hideTooltip,
  type DragState,
} from './inventoryInteractions';

const S0 = 0,
  H0 = 27;

export type SlotKind = 'storage' | 'hotbar' | 'craft';

export interface ClickCtx {
  drag: DragState;
  getCursor(): InventorySlot | null;
  setCursor(c: InventorySlot | null): void;
  craftGrid: (InventorySlot | null)[];
  getInv(): Inventory | undefined;
  recompute(): void;
  refresh(): void;
}

export function handleClick(e: MouseEvent, kind: SlotKind, idx: number, ctx: ClickCtx): void {
  if (ctx.drag.active) return;
  const inv = ctx.getInv();
  if (e.shiftKey) {
    if (!inv) return;
    if (kind === 'craft') {
      shiftClickCraftGrid(ctx.craftGrid, idx, inv);
      ctx.recompute();
    } else shiftClickMove(inv, kind === 'hotbar' ? H0 + idx : S0 + idx);
    ctx.refresh();
    return;
  }
  if (kind === 'craft') {
    ctx.setCursor(
      swapOrMerge(ctx.getCursor(), ctx.craftGrid[idx], (s) => {
        ctx.craftGrid[idx] = s;
      }),
    );
    ctx.recompute();
  } else if (inv) {
    const ri = kind === 'hotbar' ? H0 + idx : S0 + idx;
    ctx.setCursor(
      swapOrMerge(ctx.getCursor(), inv.slots[ri], (s) => {
        inv.slots[ri] = s;
      }),
    );
  }
  ctx.refresh();
}

export function handleRight(kind: SlotKind, idx: number, ctx: ClickCtx): void {
  if (ctx.drag.active) {
    ctx.setCursor(cancelDragRestore(ctx.drag, ctx.getInv()));
    ctx.refresh();
    return;
  }
  if (kind === 'craft') {
    if (!ctx.getCursor()) return;
    ctx.setCursor(
      rightClickSlot(ctx.getCursor(), ctx.craftGrid[idx], (s) => {
        ctx.craftGrid[idx] = s;
      }),
    );
    ctx.recompute();
  } else {
    const inv = ctx.getInv();
    if (!inv) return;
    const ri = kind === 'hotbar' ? H0 + idx : S0 + idx;
    ctx.setCursor(
      rightClickSlot(ctx.getCursor(), inv.slots[ri], (s) => {
        inv.slots[ri] = s;
      }),
    );
  }
  ctx.refresh();
}

export function buildSlotElement(
  kind: SlotKind,
  idx: number,
  tipEl: HTMLElement | null,
  ctx: ClickCtx,
  onMouseDown: (e: MouseEvent) => void,
): HTMLElement {
  const el = document.createElement('div');
  el.className = 'inv-slot';
  el.addEventListener('mousedown', onMouseDown);
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    handleClick(e, kind, idx, ctx);
  });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    handleRight(kind, idx, ctx);
  });
  if (tipEl) {
    const tip = tipEl;
    const slotData = (): InventorySlot | null =>
      kind === 'craft'
        ? (ctx.craftGrid[idx] ?? null)
        : (ctx.getInv()?.slots[kind === 'hotbar' ? H0 + idx : S0 + idx] ?? null);
    el.addEventListener('mouseenter', () => showTooltip(el, slotData(), tip));
    el.addEventListener('mouseleave', () => hideTooltip(tip));
  }
  return el;
}

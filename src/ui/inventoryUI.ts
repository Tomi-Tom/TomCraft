/**
 * @file inventoryUI.ts
 * @description Player inventory screen: storage, hotbar, 2x2 crafting, armor slots and 3D preview
 * @author Tomi-Tom
 */

import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import {
  createArmorEls,
  buildArmorSlots,
  handleArmorClick,
  refreshArmorSlots,
  type ArmorEls,
} from './armorSlotUI';
import { matchRecipe } from '../gameplay/crafting/craftingResolver';
import { renderSlot, takeResult, returnGrid, returnCursor, renderCursor } from './slotRenderer';
import { ensurePlayerPreview, updatePlayerPreview } from '../render/systems/playerPreview';
import {
  createDragState,
  resetDrag,
  tryDragAddSlot,
  type DragState,
  type DragPending,
} from './inventoryInteractions';
import { buildSlotElement, type SlotKind, type ClickCtx } from './inventorySlotBuilder';
import { sortStorageSlots } from './inventorySort';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

export class InventoryUI {
  private _isOpen = false;
  private cursor: InventorySlot | null = null;
  private craftGrid: (InventorySlot | null)[] = [null, null, null, null];
  private craftOutput: InventorySlot | null = null;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private readonly els: Record<SlotKind, HTMLElement[]> = { storage: [], hotbar: [], craft: [] };
  private craftResultEl: HTMLElement | null = null;
  private armorEls: ArmorEls = createArmorEls();
  private readonly onResume: () => void;
  private readonly drag: DragState = createDragState();
  private pending: DragPending | null = null;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-inventory') ?? document.createElement('div');
    this.cursorEl = document.getElementById('inv-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('inv-tooltip');
    this.buildAll();
    this.bindMouse();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }
  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.cursor = returnCursor(this.cursor, this.getInv());
    this.refresh();
    ensurePlayerPreview();
    this.startPreviewLoop();
  }
  close(): void {
    this._close();
    this.onResume();
  }
  closeForPause(): void {
    this._close();
  }

  private previewRaf = 0;
  private startPreviewLoop(): void {
    let last = performance.now();
    const tick = (): void => {
      if (!this._isOpen) return;
      const now = performance.now();
      updatePlayerPreview((now - last) / 1000);
      last = now;
      this.previewRaf = requestAnimationFrame(tick);
    };
    this.previewRaf = requestAnimationFrame(tick);
  }
  private _close(): void {
    this._isOpen = false;
    if (this.previewRaf) {
      cancelAnimationFrame(this.previewRaf);
      this.previewRaf = 0;
    }
    this.overlay.classList.add('hidden');
    this.cursor = returnCursor(this.cursor, this.getInv());
    returnGrid(this.craftGrid, this.getInv());
    this.craftOutput = null;
  }
  private clickCtx(): ClickCtx {
    return {
      drag: this.drag,
      getCursor: () => this.cursor,
      setCursor: (c) => {
        this.cursor = c;
      },
      craftGrid: this.craftGrid,
      getInv: () => this.getInv(),
      recompute: () => this.recompute(),
      refresh: () => this.refresh(),
    };
  }
  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
      if (!this.drag.active && !this.pending) return;
      const slot = (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest(
        '.inv-slot',
      ) as HTMLElement | null;
      if (slot) this.tryDrag(slot);
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.inv-panel')) {
        this.cursor = returnCursor(this.cursor, this.getInv());
        this.refresh();
      }
    });
    this.overlay.addEventListener('mouseup', () => {
      this.pending = null;
      if (this.drag.active) {
        resetDrag(this.drag);
        this.refresh();
      }
    });
  }
  private tryDrag(slot: HTMLElement): void {
    const ri = this.slotRI(slot);
    const inv = this.getInv();
    if (ri === null || !inv) return;
    const r = tryDragAddSlot(this.drag, this.pending, ri, this.cursor, inv);
    this.cursor = r.cursor;
    this.pending = r.pending;
    this.refresh();
  }
  private slotRI(el: HTMLElement): number | null {
    for (const k of ['storage', 'hotbar'] as const) {
      const i = this.els[k].indexOf(el);
      if (i >= 0) return k === 'hotbar' ? H0 + i : S0 + i;
    }
    return null;
  }
  private buildAll(): void {
    const ctx = this.clickCtx();
    this.buildGrids(ctx);
    this.bindCraftResult();
    this.bindSortButton();
    buildArmorSlots(this.armorEls, this.tipEl, (name) => {
      const r = handleArmorClick(name, this.cursor);
      this.cursor = r.cursor;
      if (r.changed) this.refresh();
    });
  }
  private buildGrids(ctx: ReturnType<InventoryUI['clickCtx']>): void {
    const grids: [string, SlotKind, number][] = [
      ['inv-storage-grid', 'storage', SC],
      ['inv-hotbar-grid', 'hotbar', HC],
      ['inv-craft-grid', 'craft', 4],
    ];
    for (const [id, kind, count] of grids) {
      const c = document.getElementById(id);
      if (!c) continue;
      for (let i = 0; i < count; i++) {
        const el = buildSlotElement(kind, i, this.tipEl, ctx, (e) => {
          if (kind === 'craft' || !this.cursor || (e.button !== 0 && e.button !== 2)) return;
          this.pending = { button: e.button as 0 | 2, ri: kind === 'hotbar' ? H0 + i : S0 + i };
        });
        c.appendChild(el);
        this.els[kind].push(el);
      }
    }
  }
  private bindCraftResult(): void {
    this.craftResultEl = document.getElementById('inv-craft-result');
    this.craftResultEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cursor = takeResult(this.cursor, this.craftOutput, this.craftGrid);
      this.recompute();
      this.refresh();
    });
  }
  private bindSortButton(): void {
    document.getElementById('inv-sort-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const inv = this.getInv();
      if (inv) {
        sortStorageSlots(inv, S0, SC);
        this.refresh();
      }
    });
  }
  private recompute(): void {
    const r0 = [this.craftGrid[0]?.type ?? null, this.craftGrid[1]?.type ?? null];
    const r1 = [this.craftGrid[2]?.type ?? null, this.craftGrid[3]?.type ?? null];
    this.craftOutput = matchRecipe([r0, r1], 2);
  }
  private refresh(): void {
    const inv = this.getInv();
    for (let i = 0; i < SC; i++) renderSlot(this.els.storage[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.els.hotbar[i], inv?.slots[H0 + i] ?? null);
    for (let i = 0; i < 4; i++) renderSlot(this.els.craft[i], this.craftGrid[i]);
    renderSlot(this.craftResultEl, this.craftOutput);
    refreshArmorSlots(this.armorEls);
    renderCursor(this.cursorEl, this.cursor);
  }
  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

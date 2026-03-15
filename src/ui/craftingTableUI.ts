// ─── CraftingTableUI — 3x3 crafting grid with inventory ──────────────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { matchRecipe } from '../gameplay/crafting/craftingResolver';
import { renderSlot, addToInv } from './slotRenderer';
import {
  createDragState,
  startDrag,
  canAddDragSlot,
  addDragSlot,
  computeLeftDragPreview,
  computeRightDragPreview,
  cancelDrag,
  resetDrag,
  shiftClickMove,
  shiftClickCraftGrid,
  showTooltip,
  hideTooltip,
  type DragState,
} from './inventoryInteractions';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

export class CraftingTableUI {
  private _isOpen = false;
  private grid: (InventorySlot | null)[] = new Array(9).fill(null) as (InventorySlot | null)[];
  private output: InventorySlot | null = null;
  private cursor: InventorySlot | null = null;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private readonly gridEls: HTMLElement[] = [];
  private readonly stEls: HTMLElement[] = [];
  private readonly hbEls: HTMLElement[] = [];
  private resultEl: HTMLElement | null = null;
  private readonly onResume: () => void;
  private readonly drag: DragState = createDragState();

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay =
      document.getElementById('screen-crafting-table') ?? document.createElement('div');
    this.cursorEl = document.getElementById('ct-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('ct-tooltip');
    this.buildGrid();
    this.buildInv();
    this.bindMouse();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }
  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.refresh();
  }
  close(): void {
    this._close();
    this.onResume();
  }
  closeForPause(): void {
    this._close();
  }
  private _close(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    this.retCursor();
    this.retGrid();
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => this.onMove(e));
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
        this.retCursor();
        this.refresh();
      }
    });
    this.overlay.addEventListener('mouseup', () => {
      if (this.drag.active) {
        resetDrag(this.drag);
        this.refresh();
      }
    });
  }

  private onMove(e: MouseEvent): void {
    if (this.cursor) {
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
    }
    if (!this.drag.active) return;
    const t = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const slot = t?.closest('.inv-slot') as HTMLElement | null;
    if (slot) this.tryDragAdd(slot);
  }

  private tryDragAdd(slot: HTMLElement): void {
    const ri = this.slotRI(slot);
    if (ri === null) return;
    const inv = this.getInv();
    if (!inv) return;
    const orig = this.drag.originalSlots.get(ri) ?? inv.slots[ri];
    if (!canAddDragSlot(this.drag, ri, orig)) return;
    addDragSlot(this.drag, ri, orig);
    this.cursor =
      this.drag.button === 0
        ? computeLeftDragPreview(this.drag, inv)
        : computeRightDragPreview(this.drag, inv);
    this.refresh();
  }

  private slotRI(el: HTMLElement): number | null {
    const si = this.stEls.indexOf(el);
    if (si >= 0) return S0 + si;
    const hi = this.hbEls.indexOf(el);
    if (hi >= 0) return H0 + hi;
    return null;
  }

  private buildGrid(): void {
    const el = document.getElementById('ct-grid');
    if (!el) return;
    for (let i = 0; i < 9; i++) {
      const s = this.mkGrid(i);
      el.appendChild(s);
      this.gridEls.push(s);
    }
    this.resultEl = document.getElementById('ct-result');
    this.resultEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.takeResult();
    });
  }

  private mkGrid(idx: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onGridClick(e, idx);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.gridRight(idx);
    });
    this.bindTip(el, () => this.grid[idx] ?? null);
    return el;
  }

  private onGridClick(e: MouseEvent, idx: number): void {
    if (e.shiftKey) {
      const inv = this.getInv();
      if (inv) shiftClickCraftGrid(this.grid, idx, inv);
      this.recompute();
      this.refresh();
      return;
    }
    this.gridClick(idx);
  }

  private buildInv(): void {
    const sg = document.getElementById('ct-inv-storage');
    if (sg)
      for (let i = 0; i < SC; i++) {
        const s = this.mkInv(S0 + i);
        sg.appendChild(s);
        this.stEls.push(s);
      }
    const hg = document.getElementById('ct-inv-hotbar');
    if (hg)
      for (let i = 0; i < HC; i++) {
        const s = this.mkInv(H0 + i);
        hg.appendChild(s);
        this.hbEls.push(s);
      }
  }

  private mkInv(si: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('mousedown', (e) => this.onInvDown(e, si));
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onInvClick(e, si);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.invRight(si);
    });
    this.bindTip(el, () => this.getInv()?.slots[si] ?? null);
    return el;
  }

  private bindTip(el: HTMLElement, get: () => InventorySlot | null): void {
    if (!this.tipEl) return;
    const tip = this.tipEl;
    el.addEventListener('mouseenter', () => showTooltip(el, get(), tip));
    el.addEventListener('mouseleave', () => hideTooltip(tip));
  }

  private onInvDown(e: MouseEvent, si: number): void {
    if (!this.cursor || (e.button !== 0 && e.button !== 2)) return;
    const inv = this.getInv();
    if (!inv) return;
    startDrag(this.drag, e.button as 0 | 2, this.cursor);
    addDragSlot(this.drag, si, inv.slots[si] ? { ...inv.slots[si] } : null);
    this.cursor =
      this.drag.button === 0
        ? computeLeftDragPreview(this.drag, inv)
        : computeRightDragPreview(this.drag, inv);
    this.refresh();
  }

  private onInvClick(e: MouseEvent, si: number): void {
    if (this.drag.active) return;
    if (e.shiftKey) {
      const inv = this.getInv();
      if (inv) shiftClickMove(inv, si);
      this.refresh();
      return;
    }
    this.invClick(si);
  }

  private gridClick(idx: number): void {
    const c = this.grid[idx];
    if (!this.cursor) {
      if (!c) return;
      this.cursor = { ...c };
      this.grid[idx] = null;
    } else if (!c) {
      this.grid[idx] = { ...this.cursor };
      this.cursor = null;
    } else if (c.type === this.cursor.type) {
      const t = c.count + this.cursor.count;
      this.grid[idx] = { type: c.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else {
      const t = { ...c };
      this.grid[idx] = { ...this.cursor };
      this.cursor = t;
    }
    this.recompute();
    this.refresh();
  }

  private gridRight(idx: number): void {
    if (this.drag.active) {
      const sc = this.drag.startCursor;
      const inv = this.getInv();
      if (inv) cancelDrag(this.drag, inv);
      this.cursor = sc;
      this.refresh();
      return;
    }
    if (!this.cursor) return;
    const c = this.grid[idx];
    if (!c || c.type === this.cursor.type) {
      this.grid[idx] = { type: this.cursor.type, count: (c?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
    this.recompute();
    this.refresh();
  }

  private invClick(si: number): void {
    const inv = this.getInv();
    if (!inv) return;
    const c = inv.slots[si];
    if (!this.cursor) {
      if (!c) return;
      this.cursor = { ...c };
      inv.slots[si] = null;
    } else if (!c) {
      inv.slots[si] = { ...this.cursor };
      this.cursor = null;
    } else if (c.type === this.cursor.type) {
      const t = c.count + this.cursor.count;
      inv.slots[si] = { type: c.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else {
      const t = { ...c };
      inv.slots[si] = { ...this.cursor };
      this.cursor = t;
    }
    this.refresh();
  }

  private invRight(si: number): void {
    if (this.drag.active) {
      const sc = this.drag.startCursor;
      const inv = this.getInv();
      if (inv) cancelDrag(this.drag, inv);
      this.cursor = sc;
      this.refresh();
      return;
    }
    const inv = this.getInv();
    if (!inv) return;
    const c = inv.slots[si];
    if (!this.cursor) {
      if (!c) return;
      const h = Math.ceil(c.count / 2);
      this.cursor = { type: c.type, count: h };
      inv.slots[si] = c.count - h > 0 ? { type: c.type, count: c.count - h } : null;
    } else if (!c || c.type === this.cursor.type) {
      inv.slots[si] = { type: this.cursor.type, count: (c?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
    this.refresh();
  }

  private takeResult(): void {
    if (!this.output) return;
    if (this.cursor && this.cursor.type !== this.output.type) return;
    if (this.cursor) this.cursor.count += this.output.count;
    else this.cursor = { type: this.output.type, count: this.output.count };
    for (let i = 0; i < 9; i++) {
      const s = this.grid[i];
      if (s) {
        s.count--;
        if (s.count <= 0) this.grid[i] = null;
      }
    }
    this.recompute();
    this.refresh();
  }

  private recompute(): void {
    const rows: (number | null)[][] = [];
    for (let r = 0; r < 3; r++)
      rows.push([
        this.grid[r * 3]?.type ?? null,
        this.grid[r * 3 + 1]?.type ?? null,
        this.grid[r * 3 + 2]?.type ?? null,
      ]);
    this.output = matchRecipe(rows, 3);
  }

  private retCursor(): void {
    if (!this.cursor) return;
    const inv = this.getInv();
    if (inv) addToInv(inv, this.cursor.type, this.cursor.count);
    this.cursor = null;
  }

  private retGrid(): void {
    const inv = this.getInv();
    for (let i = 0; i < 9; i++) {
      const s = this.grid[i];
      if (s && inv) addToInv(inv, s.type, s.count);
      this.grid[i] = null;
    }
    this.output = null;
  }

  private refresh(): void {
    const inv = this.getInv();
    for (let i = 0; i < 9; i++) renderSlot(this.gridEls[i], this.grid[i]);
    renderSlot(this.resultEl, this.output);
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    if (!this.cursor) this.cursorEl.style.display = 'none';
    else {
      this.cursorEl.style.display = 'block';
      renderSlot(this.cursorEl, this.cursor);
    }
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

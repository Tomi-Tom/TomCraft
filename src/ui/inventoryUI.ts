// ─── InventoryUI — 27 storage + 9 hotbar grid with 2x2 crafting ─────────────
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
type SlotKind = 'storage' | 'hotbar' | 'craft';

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
  private readonly onResume: () => void;
  private readonly drag: DragState = createDragState();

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
    this.returnCursor();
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
    this.returnCursor();
    this.returnCraft();
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => this.onMove(e));
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.inv-panel')) {
        this.returnCursor();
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
    for (const k of ['storage', 'hotbar'] as const) {
      const i = this.els[k].indexOf(el);
      if (i >= 0) return k === 'hotbar' ? H0 + i : S0 + i;
    }
    return null;
  }

  private buildAll(): void {
    const sg = document.getElementById('inv-storage-grid');
    if (sg)
      for (let i = 0; i < SC; i++) {
        const el = this.mk('storage', i);
        sg.appendChild(el);
        this.els.storage.push(el);
      }
    const hg = document.getElementById('inv-hotbar-grid');
    if (hg)
      for (let i = 0; i < HC; i++) {
        const el = this.mk('hotbar', i);
        hg.appendChild(el);
        this.els.hotbar.push(el);
      }
    const cg = document.getElementById('inv-craft-grid');
    if (cg)
      for (let i = 0; i < 4; i++) {
        const el = this.mk('craft', i);
        cg.appendChild(el);
        this.els.craft.push(el);
      }
    this.craftResultEl = document.getElementById('inv-craft-result');
    this.craftResultEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.takeResult();
    });
  }

  private mk(kind: SlotKind, idx: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('mousedown', (e) => this.onDown(e, kind, idx));
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClick(e, kind, idx);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onRight(e, kind, idx);
    });
    if (this.tipEl) {
      const tip = this.tipEl;
      el.addEventListener('mouseenter', () => showTooltip(el, this.slotData(kind, idx), tip));
      el.addEventListener('mouseleave', () => hideTooltip(tip));
    }
    return el;
  }

  private slotData(kind: SlotKind, i: number): InventorySlot | null {
    if (kind === 'craft') return this.craftGrid[i] ?? null;
    return this.getInv()?.slots[kind === 'hotbar' ? H0 + i : S0 + i] ?? null;
  }

  private onDown(e: MouseEvent, kind: SlotKind, idx: number): void {
    if (kind === 'craft' || !this.cursor || (e.button !== 0 && e.button !== 2)) return;
    const inv = this.getInv();
    if (!inv) return;
    const ri = kind === 'hotbar' ? H0 + idx : S0 + idx;
    startDrag(this.drag, e.button as 0 | 2, this.cursor);
    addDragSlot(this.drag, ri, inv.slots[ri] ? { ...inv.slots[ri] } : null);
    this.cursor =
      this.drag.button === 0
        ? computeLeftDragPreview(this.drag, inv)
        : computeRightDragPreview(this.drag, inv);
    this.refresh();
  }

  private onClick(e: MouseEvent, kind: SlotKind, idx: number): void {
    if (this.drag.active) return;
    if (e.shiftKey) {
      this.shiftClick(kind, idx);
      return;
    }
    if (kind === 'craft') {
      this.craftClick(idx);
      return;
    }
    const inv = this.getInv();
    if (!inv) return;
    this.swapMerge(inv, kind === 'hotbar' ? H0 + idx : S0 + idx);
    this.refresh();
  }

  private shiftClick(kind: SlotKind, idx: number): void {
    const inv = this.getInv();
    if (!inv) return;
    if (kind === 'craft') {
      shiftClickCraftGrid(this.craftGrid, idx, inv);
      this.recompute();
    } else {
      shiftClickMove(inv, kind === 'hotbar' ? H0 + idx : S0 + idx);
    }
    this.refresh();
  }

  private swapMerge(inv: Inventory, ri: number): void {
    const cur = inv.slots[ri];
    if (!this.cursor) {
      if (!cur) return;
      this.cursor = { ...cur };
      inv.slots[ri] = null;
    } else if (!cur) {
      inv.slots[ri] = { ...this.cursor };
      this.cursor = null;
    } else if (cur.type === this.cursor.type) {
      const t = cur.count + this.cursor.count;
      inv.slots[ri] = { type: cur.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else {
      const tmp = { ...cur };
      inv.slots[ri] = { ...this.cursor };
      this.cursor = tmp;
    }
  }

  private onRight(_e: MouseEvent, kind: SlotKind, idx: number): void {
    if (this.drag.active) {
      const sc = this.drag.startCursor;
      const inv = this.getInv();
      if (inv) cancelDrag(this.drag, inv);
      this.cursor = sc;
      this.refresh();
      return;
    }
    if (kind === 'craft') {
      this.craftRight(idx);
      return;
    }
    const inv = this.getInv();
    if (!inv) return;
    this.rightSlot(inv, kind === 'hotbar' ? H0 + idx : S0 + idx);
    this.refresh();
  }

  private rightSlot(inv: Inventory, ri: number): void {
    const cur = inv.slots[ri];
    if (!this.cursor) {
      if (!cur) return;
      const h = Math.ceil(cur.count / 2);
      this.cursor = { type: cur.type, count: h };
      inv.slots[ri] = cur.count - h > 0 ? { type: cur.type, count: cur.count - h } : null;
    } else if (!cur || cur.type === this.cursor.type) {
      inv.slots[ri] = { type: this.cursor.type, count: (cur?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
  }

  private craftClick(idx: number): void {
    const c = this.craftGrid[idx];
    if (!this.cursor) {
      if (!c) return;
      this.cursor = { ...c };
      this.craftGrid[idx] = null;
    } else if (!c) {
      this.craftGrid[idx] = { ...this.cursor };
      this.cursor = null;
    } else {
      const t = { ...c };
      this.craftGrid[idx] = { ...this.cursor };
      this.cursor = t;
    }
    this.recompute();
    this.refresh();
  }

  private craftRight(idx: number): void {
    if (!this.cursor) return;
    const c = this.craftGrid[idx];
    if (!c || c.type === this.cursor.type) {
      this.craftGrid[idx] = { type: this.cursor.type, count: (c?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
    this.recompute();
    this.refresh();
  }

  private takeResult(): void {
    if (!this.craftOutput) return;
    if (this.cursor && this.cursor.type !== this.craftOutput.type) return;
    if (this.cursor) this.cursor.count += this.craftOutput.count;
    else this.cursor = { type: this.craftOutput.type, count: this.craftOutput.count };
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s) {
        s.count--;
        if (s.count <= 0) this.craftGrid[i] = null;
      }
    }
    this.recompute();
    this.refresh();
  }

  private recompute(): void {
    const r0 = [this.craftGrid[0]?.type ?? null, this.craftGrid[1]?.type ?? null];
    const r1 = [this.craftGrid[2]?.type ?? null, this.craftGrid[3]?.type ?? null];
    this.craftOutput = matchRecipe([r0, r1], 2);
  }

  private returnCursor(): void {
    if (!this.cursor) return;
    const inv = this.getInv();
    if (inv) addToInv(inv, this.cursor.type, this.cursor.count);
    this.cursor = null;
  }

  private returnCraft(): void {
    const inv = this.getInv();
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s && inv) addToInv(inv, s.type, s.count);
      this.craftGrid[i] = null;
    }
    this.craftOutput = null;
  }

  private refresh(): void {
    const inv = this.getInv();
    for (let i = 0; i < SC; i++) renderSlot(this.els.storage[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.els.hotbar[i], inv?.slots[H0 + i] ?? null);
    for (let i = 0; i < 4; i++) renderSlot(this.els.craft[i], this.craftGrid[i]);
    renderSlot(this.craftResultEl, this.craftOutput);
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

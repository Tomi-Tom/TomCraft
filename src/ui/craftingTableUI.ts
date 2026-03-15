// ─── CraftingTableUI — 3x3 crafting grid with inventory ──────────────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { matchRecipe } from '../gameplay/crafting/craftingResolver';
import {
  renderSlot,
  swapOrMerge,
  rightClickSlot,
  takeResult,
  returnGrid,
  returnCursor,
  renderCursor,
} from './slotRenderer';
import {
  createDragState,
  resetDrag,
  cancelDragRestore,
  tryDragAddSlot,
  shiftClickMove,
  shiftClickCraftGrid,
  showTooltip,
  hideTooltip,
  type DragState,
  type DragPending,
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
  private pending: DragPending | null = null;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay =
      document.getElementById('screen-crafting-table') ?? document.createElement('div');
    this.cursorEl = document.getElementById('ct-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('ct-tooltip');
    this.buildAll();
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
    this.cursor = returnCursor(this.cursor, this.getInv());
    returnGrid(this.grid, this.getInv());
    this.output = null;
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
      if (!this.drag.active && !this.pending) return;
      const t = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      const slot = t?.closest('.inv-slot') as HTMLElement | null;
      if (slot) this.tryDrag(slot);
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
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
    const si = this.stEls.indexOf(el);
    if (si >= 0) return S0 + si;
    const hi = this.hbEls.indexOf(el);
    return hi >= 0 ? H0 + hi : null;
  }

  private mkSlot(
    click: (e: MouseEvent) => void,
    ctx: (e: MouseEvent) => void,
    getData: () => InventorySlot | null,
  ): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('click', click);
    el.addEventListener('contextmenu', ctx);
    if (this.tipEl) {
      const tip = this.tipEl;
      el.addEventListener('mouseenter', () => showTooltip(el, getData(), tip));
      el.addEventListener('mouseleave', () => hideTooltip(tip));
    }
    return el;
  }

  private buildAll(): void {
    this.buildGrid();
    this.resultEl = document.getElementById('ct-result');
    this.resultEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cursor = takeResult(this.cursor, this.output, this.grid);
      this.recompute();
      this.refresh();
    });
    this.buildInvSection('ct-inv-storage', this.stEls, S0, SC);
    this.buildInvSection('ct-inv-hotbar', this.hbEls, H0, HC);
  }

  private buildGrid(): void {
    const gc = document.getElementById('ct-grid');
    if (!gc) return;
    for (let i = 0; i < 9; i++) {
      const el = this.mkSlot(
        (e) => {
          e.stopPropagation();
          this.onGridClick(e, i);
        },
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.onGridRight(i);
        },
        () => this.grid[i] ?? null,
      );
      gc.appendChild(el);
      this.gridEls.push(el);
    }
  }

  private buildInvSection(id: string, arr: HTMLElement[], base: number, count: number): void {
    const ct = document.getElementById(id);
    if (!ct) return;
    for (let i = 0; i < count; i++) {
      const si = base + i;
      const el = this.mkSlot(
        (e) => {
          e.stopPropagation();
          this.onInvClick(e, si);
        },
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.onInvRight(si);
        },
        () => this.getInv()?.slots[si] ?? null,
      );
      el.addEventListener('mousedown', (e) => {
        if (this.cursor && (e.button === 0 || e.button === 2))
          this.pending = { button: e.button as 0 | 2, ri: si };
      });
      ct.appendChild(el);
      arr.push(el);
    }
  }

  private onGridClick(e: MouseEvent, idx: number): void {
    if (e.shiftKey) {
      const inv = this.getInv();
      if (inv) shiftClickCraftGrid(this.grid, idx, inv);
    } else {
      this.cursor = swapOrMerge(this.cursor, this.grid[idx], (s) => {
        this.grid[idx] = s;
      });
    }
    this.recompute();
    this.refresh();
  }

  private onGridRight(idx: number): void {
    if (this.drag.active) {
      this.cursor = cancelDragRestore(this.drag, this.getInv());
      this.refresh();
      return;
    }
    if (!this.cursor) return;
    this.cursor = rightClickSlot(this.cursor, this.grid[idx], (s) => {
      this.grid[idx] = s;
    });
    this.recompute();
    this.refresh();
  }

  private onInvClick(e: MouseEvent, si: number): void {
    if (this.drag.active) return;
    const inv = this.getInv();
    if (!inv) return;
    if (e.shiftKey) {
      shiftClickMove(inv, si);
    } else {
      this.cursor = swapOrMerge(this.cursor, inv.slots[si], (s) => {
        inv.slots[si] = s;
      });
    }
    this.refresh();
  }

  private onInvRight(si: number): void {
    if (this.drag.active) {
      this.cursor = cancelDragRestore(this.drag, this.getInv());
      this.refresh();
      return;
    }
    const inv = this.getInv();
    if (!inv) return;
    this.cursor = rightClickSlot(this.cursor, inv.slots[si], (s) => {
      inv.slots[si] = s;
    });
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

  private refresh(): void {
    const inv = this.getInv();
    for (let i = 0; i < 9; i++) renderSlot(this.gridEls[i], this.grid[i]);
    renderSlot(this.resultEl, this.output);
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    renderCursor(this.cursorEl, this.cursor);
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

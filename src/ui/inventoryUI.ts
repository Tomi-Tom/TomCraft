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
import { ensurePlayerPreview, updatePlayerPreview } from '../render/systems/playerPreview';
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
    if (this.previewRaf) cancelAnimationFrame(this.previewRaf);
    this.overlay.classList.add('hidden');
    this.cursor = returnCursor(this.cursor, this.getInv());
    returnGrid(this.craftGrid, this.getInv());
    this.craftOutput = null;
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
    const grids: [string, SlotKind, number][] = [
      ['inv-storage-grid', 'storage', SC],
      ['inv-hotbar-grid', 'hotbar', HC],
      ['inv-craft-grid', 'craft', 4],
    ];
    for (const [id, kind, count] of grids) {
      const c = document.getElementById(id);
      if (!c) continue;
      for (let i = 0; i < count; i++) {
        const el = this.mk(kind, i);
        c.appendChild(el);
        this.els[kind].push(el);
      }
    }
    this.craftResultEl = document.getElementById('inv-craft-result');
    this.craftResultEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.cursor = takeResult(this.cursor, this.craftOutput, this.craftGrid);
      this.recompute();
      this.refresh();
    });
  }

  private mk(kind: SlotKind, idx: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('mousedown', (e) => {
      if (kind === 'craft' || !this.cursor || (e.button !== 0 && e.button !== 2)) return;
      this.pending = { button: e.button as 0 | 2, ri: kind === 'hotbar' ? H0 + idx : S0 + idx };
    });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClick(e, kind, idx);
    });
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onRight(kind, idx);
    });
    if (this.tipEl) {
      const tip = this.tipEl;
      el.addEventListener('mouseenter', () => showTooltip(el, this.slotData(kind, idx), tip));
      el.addEventListener('mouseleave', () => hideTooltip(tip));
    }
    return el;
  }
  private slotData(kind: SlotKind, i: number): InventorySlot | null {
    return kind === 'craft'
      ? (this.craftGrid[i] ?? null)
      : (this.getInv()?.slots[kind === 'hotbar' ? H0 + i : S0 + i] ?? null);
  }

  private onClick(e: MouseEvent, kind: SlotKind, idx: number): void {
    if (this.drag.active) return;
    const inv = this.getInv();
    if (e.shiftKey) {
      if (!inv) return;
      if (kind === 'craft') {
        shiftClickCraftGrid(this.craftGrid, idx, inv);
        this.recompute();
      } else shiftClickMove(inv, kind === 'hotbar' ? H0 + idx : S0 + idx);
      this.refresh();
      return;
    }
    if (kind === 'craft') {
      this.cursor = swapOrMerge(this.cursor, this.craftGrid[idx], (s) => {
        this.craftGrid[idx] = s;
      });
      this.recompute();
    } else if (inv) {
      const ri = kind === 'hotbar' ? H0 + idx : S0 + idx;
      this.cursor = swapOrMerge(this.cursor, inv.slots[ri], (s) => {
        inv.slots[ri] = s;
      });
    }
    this.refresh();
  }

  private onRight(kind: SlotKind, idx: number): void {
    if (this.drag.active) {
      this.cursor = cancelDragRestore(this.drag, this.getInv());
      this.refresh();
      return;
    }
    if (kind === 'craft') {
      if (!this.cursor) return;
      this.cursor = rightClickSlot(this.cursor, this.craftGrid[idx], (s) => {
        this.craftGrid[idx] = s;
      });
      this.recompute();
    } else {
      const inv = this.getInv();
      if (!inv) return;
      const ri = kind === 'hotbar' ? H0 + idx : S0 + idx;
      this.cursor = rightClickSlot(this.cursor, inv.slots[ri], (s) => {
        inv.slots[ri] = s;
      });
    }
    this.refresh();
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
    renderCursor(this.cursorEl, this.cursor);
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

/**
 * @file chestUI.ts
 * @description Chest screen controller: 27-slot grid plus inventory, with drag, shift and right-click moves
 * @author Tomi-Tom
 */

import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import {
  renderSlot,
  swapOrMerge,
  rightClickSlot,
  returnCursor,
  renderCursor,
  addToInv,
} from './slotRenderer';
import {
  createDragState,
  resetDrag,
  cancelDragRestore,
  tryDragAddSlot,
  shiftClickMove,
  type DragState,
  type DragPending,
} from './inventoryInteractions';
import { mkSlot, buildSlotSection } from './craftingTableBuilder';
import { getTile, setTile, createChest, type ChestData } from '../world/block/tileEntity';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

export class ChestUI {
  private _isOpen = false;
  private cursor: InventorySlot | null = null;
  private chestItems: (InventorySlot | null)[] = [];
  private wx = 0;
  private wy = 0;
  private wz = 0;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private readonly chestEls: HTMLElement[] = [];
  private readonly stEls: HTMLElement[] = [];
  private readonly hbEls: HTMLElement[] = [];
  private readonly onResume: () => void;
  private readonly drag: DragState = createDragState();
  private pending: DragPending | null = null;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-chest') ?? document.createElement('div');
    this.cursorEl = document.getElementById('chest-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('chest-tooltip');
    this.buildAll();
    this.bindMouse();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }

  open(wx: number, wy: number, wz: number): void {
    this.wx = wx;
    this.wy = wy;
    this.wz = wz;
    const tile = getTile(wx, wy, wz) as ChestData | undefined;
    this.chestItems = tile ? tile.items.map((s) => (s ? { ...s } : null)) : createChest().items;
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
    setTile(this.wx, this.wy, this.wz, { kind: 'chest', items: [...this.chestItems] });
    this.cursor = returnCursor(this.cursor, this.getInv());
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

  private buildAll(): void {
    this.buildChestGrid();
    buildSlotSection('chest-inv-storage', this.stEls, S0, SC, (si) => this.mkInvSlot(si));
    buildSlotSection('chest-inv-hotbar', this.hbEls, H0, HC, (si) => this.mkInvSlot(si));
  }

  private buildChestGrid(): void {
    const gc = document.getElementById('chest-grid');
    if (!gc) return;
    for (let i = 0; i < 27; i++) {
      const el = mkSlot(
        (e) => {
          e.stopPropagation();
          this.onChestClick(e, i);
        },
        (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.onChestRight(i);
        },
        () => this.chestItems[i] ?? null,
        this.tipEl,
      );
      gc.appendChild(el);
      this.chestEls.push(el);
    }
  }

  private mkInvSlot(si: number): HTMLElement {
    const el = mkSlot(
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
      this.tipEl,
    );
    el.addEventListener('mousedown', (e) => {
      if (this.cursor && (e.button === 0 || e.button === 2))
        this.pending = { button: e.button as 0 | 2, ri: si };
    });
    return el;
  }

  private onChestClick(e: MouseEvent, idx: number): void {
    if (e.shiftKey) {
      const inv = this.getInv();
      const slot = this.chestItems[idx];
      if (inv && slot) {
        addToInv(inv, slot.type, slot.count);
        this.chestItems[idx] = null;
      }
    } else {
      this.cursor = swapOrMerge(this.cursor, this.chestItems[idx], (s) => {
        this.chestItems[idx] = s;
      });
    }
    this.refresh();
  }

  private onChestRight(idx: number): void {
    if (this.drag.active) {
      this.cursor = cancelDragRestore(this.drag, this.getInv());
      this.refresh();
      return;
    }
    if (!this.cursor) return;
    this.cursor = rightClickSlot(this.cursor, this.chestItems[idx], (s) => {
      this.chestItems[idx] = s;
    });
    this.refresh();
  }

  private onInvClick(e: MouseEvent, si: number): void {
    if (this.drag.active) return;
    const inv = this.getInv();
    if (!inv) return;
    if (e.shiftKey) shiftClickMove(inv, si);
    else
      this.cursor = swapOrMerge(this.cursor, inv.slots[si], (s) => {
        inv.slots[si] = s;
      });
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

  private refresh(): void {
    const inv = this.getInv();
    for (let i = 0; i < 27; i++) renderSlot(this.chestEls[i], this.chestItems[i]);
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    renderCursor(this.cursorEl, this.cursor);
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

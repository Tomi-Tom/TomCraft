/**
 * @file furnaceUI.ts
 * @description Furnace overlay bound to the block tile entity, with periodic smelting refresh
 * @author Tomi-Tom
 */

import { queryEntities } from '../core/ecs/query.js';
import { playerTags } from '../gameplay/components/playerTag.js';
import {
  inventories,
  type Inventory,
  type InventorySlot,
} from '../gameplay/components/inventory.js';
import { addToInv } from './slotRenderer.js';
import { getTile, setTile, createFurnace, type FurnaceData } from '../world/block/tileEntity.js';
import { trackFurnace } from '../gameplay/systems/furnaceSystem.js';
import { getSmeltingRecipe } from '../gameplay/crafting/smeltingRecipes.js';
import {
  buildFurnaceSlots,
  refreshFurnaceUI,
  swapOrMerge,
  rightClickSlot,
  returnCursor,
  type FurnaceElements,
} from './furnaceHelpers.js';

export class FurnaceUI {
  private _isOpen = false;
  private cursor: InventorySlot | null = null;
  private wx = 0;
  private wy = 0;
  private wz = 0;
  private readonly overlay: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private readonly els: FurnaceElements;
  private readonly onResume: () => void;
  private refreshTimer = 0;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-furnace') ?? document.createElement('div');
    this.tipEl = document.getElementById('furnace-tooltip');
    this.els = {
      inputEl: null,
      fuelEl: null,
      outputEl: null,
      stEls: [],
      hbEls: [],
      cursorEl: document.getElementById('furnace-cursor') ?? document.createElement('div'),
    };
    buildFurnaceSlots(
      this.els,
      (w) => this.onSlotClick(w),
      (w) => this.onSlotRight(w),
      (e) => this.onOutputClick(e),
      (e, si) => this.onInvClick(e, si),
      (si) => this.onInvRight(si),
      () => this.getInv(),
      this.tipEl,
    );
    this.bindMouse();
  }

  get isOpen(): boolean {
    return this._isOpen;
  }

  open(wx: number, wy: number, wz: number): void {
    this.wx = wx;
    this.wy = wy;
    this.wz = wz;
    if (!getTile(wx, wy, wz)) setTile(wx, wy, wz, createFurnace());
    trackFurnace(wx, wy, wz);
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.refresh();
    this.refreshTimer = window.setInterval(() => this.refresh(), 200);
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
    window.clearInterval(this.refreshTimer);
    this.cursor = returnCursor(this.cursor, this.getInv());
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      this.els.cursorEl.style.left = `${e.clientX - 18}px`;
      this.els.cursorEl.style.top = `${e.clientY - 18}px`;
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
        this.cursor = returnCursor(this.cursor, this.getInv());
        this.refresh();
      }
    });
  }

  private onSlotClick(which: 'input' | 'fuel'): void {
    const f = this.getFurnace();
    if (!f) return;
    this.cursor = swapOrMerge(this.cursor, f[which], (s) => {
      f[which] = s;
    });
    this.afterChange(f);
  }

  private onSlotRight(which: 'input' | 'fuel'): void {
    const f = this.getFurnace();
    if (!f || !this.cursor) return;
    this.cursor = rightClickSlot(this.cursor, f[which], (s) => {
      f[which] = s;
    });
    this.afterChange(f);
  }

  private onOutputClick(e: MouseEvent): void {
    const f = this.getFurnace();
    if (!f || !f.output) return;
    if (e.shiftKey) {
      const inv = this.getInv();
      if (inv) {
        addToInv(inv, f.output.type, f.output.count);
        f.output = null;
      }
    } else {
      if (this.cursor && this.cursor.type !== f.output.type) return;
      const newCount = (this.cursor?.count ?? 0) + f.output.count;
      if (newCount > 64) return;
      this.cursor = { type: f.output.type, count: newCount };
      f.output = null;
    }
    this.afterChange(f);
  }

  private onInvClick(e: MouseEvent, si: number): void {
    const inv = this.getInv();
    if (!inv) return;
    if (e.shiftKey) {
      const slot = inv.slots[si];
      if (slot) this.shiftToFurnace(inv, si, slot);
    } else {
      this.cursor = swapOrMerge(this.cursor, inv.slots[si], (s) => {
        inv.slots[si] = s;
      });
    }
    this.refresh();
  }

  private onInvRight(si: number): void {
    const inv = this.getInv();
    if (!inv || !this.cursor) return;
    this.cursor = rightClickSlot(this.cursor, inv.slots[si], (s) => {
      inv.slots[si] = s;
    });
    this.refresh();
  }

  private shiftToFurnace(inv: Inventory, si: number, slot: InventorySlot): void {
    const f = this.getFurnace();
    if (!f) return;
    if (getSmeltingRecipe(slot.type)) {
      if (!f.input || (f.input.type === slot.type && f.input.count < 64)) {
        const space = f.input ? 64 - f.input.count : 64;
        const moved = Math.min(slot.count, space);
        f.input = { type: slot.type, count: (f.input?.count ?? 0) + moved };
        slot.count -= moved;
        if (slot.count <= 0) inv.slots[si] = null;
        this.afterChange(f);
        return;
      }
    }
    this.afterChange(f);
  }

  private afterChange(f: FurnaceData): void {
    setTile(this.wx, this.wy, this.wz, f);
    trackFurnace(this.wx, this.wy, this.wz);
    this.refresh();
  }

  private refresh(): void {
    refreshFurnaceUI(this.els, this.getFurnace(), this.getInv(), this.cursor);
  }

  private getFurnace(): FurnaceData | undefined {
    return getTile(this.wx, this.wy, this.wz) as FurnaceData | undefined;
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

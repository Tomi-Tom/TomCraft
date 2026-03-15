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
import { mkSlot, buildSlotSection } from './craftingTableBuilder';
import { getTile, setTile, createFurnace, type FurnaceData } from '../world/block/tileEntity';
import { trackFurnace } from '../gameplay/systems/furnaceSystem';
import { getSmeltingRecipe } from '../gameplay/crafting/smeltingRecipes';

const S0 = 0,
  SC = 27,
  H0 = 27,
  HC = 9;

export class FurnaceUI {
  private _isOpen = false;
  private cursor: InventorySlot | null = null;
  private wx = 0;
  private wy = 0;
  private wz = 0;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly tipEl: HTMLElement | null;
  private inputEl: HTMLElement | null = null;
  private fuelEl: HTMLElement | null = null;
  private outputEl: HTMLElement | null = null;
  private readonly stEls: HTMLElement[] = [];
  private readonly hbEls: HTMLElement[] = [];
  private readonly onResume: () => void;
  private refreshTimer = 0;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-furnace') ?? document.createElement('div');
    this.cursorEl = document.getElementById('furnace-cursor') ?? document.createElement('div');
    this.tipEl = document.getElementById('furnace-tooltip');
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
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
        this.cursor = returnCursor(this.cursor, this.getInv());
        this.refresh();
      }
    });
  }

  private buildAll(): void {
    this.inputEl = document.getElementById('furnace-input');
    this.fuelEl = document.getElementById('furnace-fuel');
    this.outputEl = document.getElementById('furnace-output');
    this.inputEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSlotClick('input');
    });
    this.inputEl?.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onSlotRight('input');
    });
    this.fuelEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onSlotClick('fuel');
    });
    this.fuelEl?.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.onSlotRight('fuel');
    });
    this.outputEl?.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onOutputClick(e);
    });
    buildSlotSection('furnace-inv-storage', this.stEls, S0, SC, (si) => this.mkInvSlot(si));
    buildSlotSection('furnace-inv-hotbar', this.hbEls, H0, HC, (si) => this.mkInvSlot(si));
  }

  private mkInvSlot(si: number): HTMLElement {
    return mkSlot(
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
    const f = this.getFurnace();
    const inv = this.getInv();
    renderSlot(this.inputEl, f?.input ?? null);
    renderSlot(this.fuelEl, f?.fuel ?? null);
    renderSlot(this.outputEl, f?.output ?? null);
    this.updateBars(f);
    for (let i = 0; i < SC; i++) renderSlot(this.stEls[i], inv?.slots[S0 + i] ?? null);
    for (let i = 0; i < HC; i++) renderSlot(this.hbEls[i], inv?.slots[H0 + i] ?? null);
    renderCursor(this.cursorEl, this.cursor);
  }

  private updateBars(f: FurnaceData | undefined): void {
    const fuelBar = document.getElementById('furnace-fuel-bar');
    const cookBar = document.getElementById('furnace-cook-bar');
    if (!f) {
      this.setBar(fuelBar, 0);
      this.setBar(cookBar, 0);
      return;
    }
    const fuelPct = f.maxFuelTime > 0 ? (f.fuelTime / f.maxFuelTime) * 100 : 0;
    const recipe = f.input ? getSmeltingRecipe(f.input.type) : undefined;
    const cookPct = recipe ? (f.cookTime / recipe.cookTime) * 100 : 0;
    this.setBar(fuelBar, fuelPct);
    this.setBar(cookBar, cookPct);
  }

  private setBar(el: HTMLElement | null, pct: number): void {
    if (el) el.style.setProperty('--bar-width', `${Math.min(100, pct)}%`);
  }

  private getFurnace(): FurnaceData | undefined {
    return getTile(this.wx, this.wy, this.wz) as FurnaceData | undefined;
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

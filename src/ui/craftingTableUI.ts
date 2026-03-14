// ─── CraftingTableUI — 3x3 crafting grid with inventory ──────────────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { matchRecipe } from '../gameplay/crafting/craftingResolver';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';

const STORAGE_START = 0;
const STORAGE_COUNT = 27;
const HOTBAR_START = 27;
const HOTBAR_COUNT = 9;

export class CraftingTableUI {
  private _isOpen = false;
  private grid: (InventorySlot | null)[] = new Array(9).fill(null) as (InventorySlot | null)[];
  private output: InventorySlot | null = null;
  private cursor: InventorySlot | null = null;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly gridEls: HTMLElement[] = [];
  private readonly storageEls: HTMLElement[] = [];
  private readonly hotbarEls: HTMLElement[] = [];
  private resultEl: HTMLElement | null = null;
  private readonly onResume: () => void;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-crafting-table')!;
    this.cursorEl = document.getElementById('ct-cursor')!;
    this.buildGrid(); this.buildInvSlots();
    this.bindMouse();
  }

  get isOpen(): boolean { return this._isOpen; }
  open(): void { this._isOpen = true; this.overlay.classList.remove('hidden'); this.refreshAll(); }
  close(): void { this._close(); this.onResume(); }
  closeForPause(): void { this._close(); }

  private _close(): void {
    this._isOpen = false; this.overlay.classList.add('hidden');
    this.returnCursorToInv(); this.returnGridToInv();
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      if (!this.cursor) return;
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.ct-panel')) {
        this.returnCursorToInv(); this.refreshAll();
      }
    });
  }

  private buildGrid(): void {
    const el = document.getElementById('ct-grid')!;
    for (let i = 0; i < 9; i++) {
      const s = this.mkSlot(() => this.handleGridClick(i));
      el.appendChild(s); this.gridEls.push(s);
    }
    this.resultEl = document.getElementById('ct-result');
    this.resultEl?.addEventListener('click', (e) => { e.stopPropagation(); this.takeResult(); });
  }

  private buildInvSlots(): void {
    const sg = document.getElementById('ct-inv-storage')!;
    for (let i = 0; i < STORAGE_COUNT; i++) {
      const s = this.mkSlot(() => this.handleInvClick(STORAGE_START + i));
      sg.appendChild(s); this.storageEls.push(s);
    }
    const hg = document.getElementById('ct-inv-hotbar')!;
    for (let i = 0; i < HOTBAR_COUNT; i++) {
      const s = this.mkSlot(() => this.handleInvClick(HOTBAR_START + i));
      hg.appendChild(s); this.hotbarEls.push(s);
    }
  }

  private mkSlot(onClick: () => void): HTMLElement {
    const el = document.createElement('div'); el.className = 'inv-slot';
    el.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); });
    return el;
  }

  private handleGridClick(idx: number): void {
    const cur = this.grid[idx];
    if (!this.cursor) {
      if (!cur) return;
      this.cursor = { ...cur }; this.grid[idx] = null;
    } else if (!cur) {
      this.grid[idx] = { ...this.cursor }; this.cursor = null;
    } else if (cur.type === this.cursor.type) {
      const t = cur.count + this.cursor.count;
      this.grid[idx] = { type: cur.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else {
      const t = { ...cur }; this.grid[idx] = { ...this.cursor }; this.cursor = t;
    }
    this.recompute(); this.refreshAll();
  }

  private handleInvClick(si: number): void {
    const inv = this.getInv(); if (!inv) return;
    const cur = inv.slots[si];
    if (!this.cursor) {
      if (!cur) return;
      this.cursor = { ...cur }; inv.slots[si] = null;
    } else if (!cur) {
      inv.slots[si] = { ...this.cursor }; this.cursor = null;
    } else if (cur.type === this.cursor.type) {
      const t = cur.count + this.cursor.count;
      inv.slots[si] = { type: cur.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else {
      const t = { ...cur }; inv.slots[si] = { ...this.cursor }; this.cursor = t;
    }
    this.refreshAll();
  }

  private takeResult(): void {
    if (!this.output) return;
    if (this.cursor && this.cursor.type !== this.output.type) return;
    const o = this.output;
    if (this.cursor) { this.cursor.count += o.count; }
    else { this.cursor = { type: o.type, count: o.count }; }
    for (let i = 0; i < 9; i++) {
      const s = this.grid[i];
      if (s) { s.count--; if (s.count <= 0) this.grid[i] = null; }
    }
    this.recompute(); this.refreshAll();
  }

  private recompute(): void {
    const rows: (number | null)[][] = [];
    for (let r = 0; r < 3; r++) {
      rows.push([
        this.grid[r * 3]?.type ?? null,
        this.grid[r * 3 + 1]?.type ?? null,
        this.grid[r * 3 + 2]?.type ?? null,
      ]);
    }
    this.output = matchRecipe(rows, 3);
  }

  private returnCursorToInv(): void {
    if (!this.cursor) return;
    const inv = this.getInv();
    if (inv) addToInv(inv, this.cursor.type, this.cursor.count);
    this.cursor = null;
  }

  private returnGridToInv(): void {
    const inv = this.getInv();
    for (let i = 0; i < 9; i++) {
      const s = this.grid[i];
      if (s && inv) addToInv(inv, s.type, s.count);
      this.grid[i] = null;
    }
    this.output = null;
  }

  private refreshAll(): void {
    const inv = this.getInv();
    for (let i = 0; i < 9; i++) renderSlot(this.gridEls[i], this.grid[i]);
    renderSlot(this.resultEl, this.output);
    for (let i = 0; i < STORAGE_COUNT; i++) {
      renderSlot(this.storageEls[i], inv?.slots[STORAGE_START + i] ?? null);
    }
    for (let i = 0; i < HOTBAR_COUNT; i++) {
      renderSlot(this.hotbarEls[i], inv?.slots[HOTBAR_START + i] ?? null);
    }
    if (!this.cursor) { this.cursorEl.style.display = 'none'; }
    else { this.cursorEl.style.display = 'block'; renderSlot(this.cursorEl, this.cursor); }
  }

  private getInv(): Inventory | undefined {
    const p = queryEntities([playerTags, inventories]);
    return p.length > 0 ? inventories.get(p[0]) : undefined;
  }
}

function renderSlot(el: HTMLElement | null, slot: InventorySlot | null): void {
  if (!el) return;
  el.innerHTML = '';
  if (!slot) return;
  const atlas = getAtlasCanvas();
  if (atlas) {
    const img = document.createElement('img');
    img.src = getItemIconDataUrl(slot.type, atlas);
    img.style.cssText = 'width:80%;height:80%;margin:10%;image-rendering:pixelated;pointer-events:none;';
    el.appendChild(img);
  }
  if (slot.count > 1) {
    const b = document.createElement('span');
    b.className = 'inv-count'; b.textContent = String(slot.count);
    el.appendChild(b);
  }
}

function addToInv(inv: Inventory, type: number, count: number): void {
  let rem = count;
  for (const [s, e] of [[HOTBAR_START, HOTBAR_START + HOTBAR_COUNT], [STORAGE_START, STORAGE_START + STORAGE_COUNT]]) {
    for (let i = s; i < e && rem > 0; i++) {
      const sl = inv.slots[i];
      if (sl && sl.type === type && sl.count < 64) { const a = Math.min(rem, 64 - sl.count); sl.count += a; rem -= a; }
    }
  }
  for (const [s, e] of [[HOTBAR_START, HOTBAR_START + HOTBAR_COUNT], [STORAGE_START, STORAGE_START + STORAGE_COUNT]]) {
    for (let i = s; i < e && rem > 0; i++) {
      if (!inv.slots[i]) { inv.slots[i] = { type, count: Math.min(rem, 64) }; rem -= Math.min(rem, 64); }
    }
  }
}

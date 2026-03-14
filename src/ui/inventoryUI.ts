// ─── InventoryUI — 27 storage + 9 hotbar grid with 2x2 crafting ─────────────
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory, type InventorySlot } from '../gameplay/components/inventory';
import { matchRecipe } from '../gameplay/crafting/craftingResolver';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';

// Inventory layout: slots 0-26 = storage (3×9), slots 27-35 = hotbar (1×9)
const STORAGE_START = 0;
const STORAGE_COUNT = 27;
const HOTBAR_START = 27;
const HOTBAR_COUNT = 9;

type SlotKind = 'storage' | 'hotbar' | 'craft';

export class InventoryUI {
  private _isOpen = false;
  private cursor: InventorySlot | null = null;
  private craftGrid: (InventorySlot | null)[] = [null, null, null, null];
  private craftOutput: InventorySlot | null = null;
  private readonly overlay: HTMLElement;
  private readonly cursorEl: HTMLElement;
  private readonly slotEls: Record<SlotKind, HTMLElement[]> = { storage: [], hotbar: [], craft: [] };
  private craftResultEl: HTMLElement | null = null;
  private readonly onResume: () => void;

  constructor(onResume: () => void) {
    this.onResume = onResume;
    this.overlay = document.getElementById('screen-inventory')!;
    this.cursorEl = document.getElementById('inv-cursor')!;
    this.buildAll();
    this.bindMouse();
  }

  get isOpen(): boolean { return this._isOpen; }

  open(): void { this._isOpen = true; this.overlay.classList.remove('hidden'); this.returnCursorToInv(); this.refreshAll(); }
  close(): void { this._close(); this.onResume(); }
  closeForPause(): void { this._close(); }

  private _close(): void {
    this._isOpen = false; this.overlay.classList.add('hidden');
    this.returnCursorToInv(); this.returnCraftToInv();
  }

  private bindMouse(): void {
    this.overlay.addEventListener('mousemove', (e) => {
      if (!this.cursor) return;
      this.cursorEl.style.left = `${e.clientX - 18}px`;
      this.cursorEl.style.top = `${e.clientY - 18}px`;
    });
    this.overlay.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('.inv-panel')) {
        this.returnCursorToInv(); this.refreshAll();
      }
    });
  }

  private buildAll(): void {
    const sg = document.getElementById('inv-storage-grid')!;
    for (let i = 0; i < STORAGE_COUNT; i++) {
      const el = this.mkSlot('storage', i); sg.appendChild(el); this.slotEls.storage.push(el);
    }
    const hg = document.getElementById('inv-hotbar-grid')!;
    for (let i = 0; i < HOTBAR_COUNT; i++) {
      const el = this.mkSlot('hotbar', i); hg.appendChild(el); this.slotEls.hotbar.push(el);
    }
    const cg = document.getElementById('inv-craft-grid');
    if (cg) for (let i = 0; i < 4; i++) {
      const el = this.mkSlot('craft', i); cg.appendChild(el); this.slotEls.craft.push(el);
    }
    this.craftResultEl = document.getElementById('inv-craft-result');
    this.craftResultEl?.addEventListener('click', (e) => { e.stopPropagation(); this.takeCraftResult(); });
  }

  private mkSlot(kind: SlotKind, index: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';
    el.addEventListener('click', (e) => { e.stopPropagation(); this.handleClick(kind, index); });
    el.addEventListener('contextmenu', (e) => { e.preventDefault(); e.stopPropagation(); this.handleRightClick(kind, index); });
    return el;
  }

  /** Convert UI slot kind+index to actual inventory slot index */
  private realIndex(kind: SlotKind, idx: number): number {
    return kind === 'hotbar' ? HOTBAR_START + idx : STORAGE_START + idx;
  }

  private handleClick(kind: SlotKind, idx: number): void {
    if (kind === 'craft') { this.interactCraft(idx); return; }
    const inv = this.getInv(); if (!inv) return;
    const ri = this.realIndex(kind, idx);
    const cur = inv.slots[ri];
    if (!this.cursor) { if (!cur) return; this.cursor = { ...cur }; inv.slots[ri] = null; }
    else if (!cur) { inv.slots[ri] = { ...this.cursor }; this.cursor = null; }
    else if (cur.type === this.cursor.type) {
      const t = cur.count + this.cursor.count;
      inv.slots[ri] = { type: cur.type, count: Math.min(64, t) };
      this.cursor = t > 64 ? { type: this.cursor.type, count: t - 64 } : null;
    } else { const tmp = { ...cur }; inv.slots[ri] = { ...this.cursor }; this.cursor = tmp; }
    this.refreshAll();
  }

  private handleRightClick(kind: SlotKind, idx: number): void {
    if (kind === 'craft') { this.interactCraftRight(idx); return; }
    const inv = this.getInv(); if (!inv) return;
    const ri = this.realIndex(kind, idx);
    const cur = inv.slots[ri];
    if (!this.cursor) {
      if (!cur) return;
      const half = Math.ceil(cur.count / 2);
      this.cursor = { type: cur.type, count: half };
      inv.slots[ri] = cur.count - half > 0 ? { type: cur.type, count: cur.count - half } : null;
    } else if (!cur || cur.type === this.cursor.type) {
      inv.slots[ri] = { type: this.cursor.type, count: (cur?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
    this.refreshAll();
  }

  private interactCraft(idx: number): void {
    const cur = this.craftGrid[idx];
    if (!this.cursor) {
      if (!cur) return;
      this.cursor = { ...cur }; this.craftGrid[idx] = null;
    } else if (!cur) {
      this.craftGrid[idx] = { ...this.cursor }; this.cursor = null;
    } else {
      const t = { ...cur }; this.craftGrid[idx] = { ...this.cursor }; this.cursor = t;
    }
    this.recomputeCraft(); this.refreshAll();
  }

  private interactCraftRight(idx: number): void {
    if (!this.cursor) return;
    const cur = this.craftGrid[idx];
    if (!cur || cur.type === this.cursor.type) {
      this.craftGrid[idx] = { type: this.cursor.type, count: (cur?.count ?? 0) + 1 };
      this.cursor.count--;
      if (this.cursor.count <= 0) this.cursor = null;
    }
    this.recomputeCraft(); this.refreshAll();
  }

  private takeCraftResult(): void {
    if (!this.craftOutput) return;
    if (this.cursor && this.cursor.type !== this.craftOutput.type) return;
    const out = this.craftOutput;
    if (this.cursor) { this.cursor.count += out.count; }
    else { this.cursor = { type: out.type, count: out.count }; }
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s) { s.count--; if (s.count <= 0) this.craftGrid[i] = null; }
    }
    this.recomputeCraft(); this.refreshAll();
  }

  private recomputeCraft(): void {
    const r0 = [this.craftGrid[0]?.type ?? null, this.craftGrid[1]?.type ?? null];
    const r1 = [this.craftGrid[2]?.type ?? null, this.craftGrid[3]?.type ?? null];
    this.craftOutput = matchRecipe([r0, r1], 2);
  }

  private returnCursorToInv(): void {
    if (!this.cursor) return;
    const inv = this.getInv();
    if (inv) addToInv(inv, this.cursor.type, this.cursor.count);
    this.cursor = null;
  }

  private returnCraftToInv(): void {
    const inv = this.getInv();
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s && inv) addToInv(inv, s.type, s.count);
      this.craftGrid[i] = null;
    }
    this.craftOutput = null;
  }

  private refreshAll(): void {
    const inv = this.getInv();
    for (let i = 0; i < STORAGE_COUNT; i++) {
      renderSlot(this.slotEls.storage[i], inv?.slots[STORAGE_START + i] ?? null);
    }
    for (let i = 0; i < HOTBAR_COUNT; i++) {
      renderSlot(this.slotEls.hotbar[i], inv?.slots[HOTBAR_START + i] ?? null);
    }
    for (let i = 0; i < 4; i++) renderSlot(this.slotEls.craft[i], this.craftGrid[i]);
    renderSlot(this.craftResultEl, this.craftOutput);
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
  // Stack into existing slots (hotbar first)
  for (const [start, end] of [[HOTBAR_START, HOTBAR_START + HOTBAR_COUNT], [STORAGE_START, STORAGE_START + STORAGE_COUNT]]) {
    for (let i = start; i < end && rem > 0; i++) {
      const s = inv.slots[i];
      if (s && s.type === type && s.count < 64) { const a = Math.min(rem, 64 - s.count); s.count += a; rem -= a; }
    }
  }
  // Place in empty slots (hotbar first)
  for (const [start, end] of [[HOTBAR_START, HOTBAR_START + HOTBAR_COUNT], [STORAGE_START, STORAGE_START + STORAGE_COUNT]]) {
    for (let i = start; i < end && rem > 0; i++) {
      if (!inv.slots[i]) { inv.slots[i] = { type, count: Math.min(rem, 64) }; rem -= Math.min(rem, 64); }
    }
  }
}

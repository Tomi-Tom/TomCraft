import { BlockType } from '../engine/chunk';
import { matchRecipe3x3 } from '../engine/craftingRecipes';
import { blockDef, maxStack, type ItemStack, type Inventory } from './inventory';

// ─── CraftingTableUI ──────────────────────────────────────────────────────────

export class CraftingTableUI {
  private grid:    (ItemStack | null)[] = new Array(9).fill(null);
  private output:  ItemStack | null     = null;
  private cursor:  ItemStack | null     = null;
  private _isOpen                       = false;

  private readonly overlay:    HTMLElement;
  private readonly cursorEl:   HTMLElement;
  private readonly tooltipEl:  HTMLElement;
  private readonly gridEls:    HTMLElement[] = [];
  private readonly storageEls: HTMLElement[] = [];
  private readonly hotbarEls:  HTMLElement[] = [];
  private resultEl:            HTMLElement | null = null;

  constructor(
    private readonly inventory: Inventory,
    private readonly onResume:  () => void,
  ) {
    this.overlay   = document.getElementById('screen-crafting-table')!;
    this.cursorEl  = document.getElementById('ct-cursor')!;
    this.tooltipEl = document.getElementById('ct-tooltip')!;

    const gridEl = document.getElementById('ct-grid')!;
    for (let i = 0; i < 9; i++) {
      const el  = document.createElement('div');
      el.className = 'inv-slot';
      const idx = i;
      el.addEventListener('click', e => {
        e.stopPropagation();
        if (e.shiftKey) this.handleShiftClick(idx);
        else            this.handleClick(idx);
      });
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        this.handleRightClick(idx);
      });
      el.addEventListener('mouseenter', e => this.showTooltip(this.grid[idx]?.type ?? null, e));
      el.addEventListener('mouseleave', () => this.hideTooltip());
      gridEl.appendChild(el);
      this.gridEls.push(el);
    }

    this.resultEl = document.getElementById('ct-result');
    this.resultEl?.addEventListener('click',      e => { e.stopPropagation(); this.takeResult(e.shiftKey); });
    this.resultEl?.addEventListener('mouseenter', e => this.showTooltip(this.output?.type ?? null, e));
    this.resultEl?.addEventListener('mouseleave', () => this.hideTooltip());

    // ── Inventory storage + hotbar slots ──────────────────────────────────────
    const storageGrid = document.getElementById('ct-inv-storage')!;
    for (let i = 0; i < 27; i++) {
      const el  = document.createElement('div');
      el.className = 'inv-slot';
      const idx = i;
      el.addEventListener('click', e => { e.stopPropagation(); this.handleInvClick('storage', idx); });
      el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); this.handleInvRightClick('storage', idx); });
      el.addEventListener('mouseenter', e => this.showTooltip(this.inventory.getStorageSlots()[idx]?.type ?? null, e));
      el.addEventListener('mouseleave', () => this.hideTooltip());
      storageGrid.appendChild(el);
      this.storageEls.push(el);
    }

    const hotbarGrid = document.getElementById('ct-inv-hotbar')!;
    for (let i = 0; i < 9; i++) {
      const el  = document.createElement('div');
      el.className = 'inv-slot';
      const idx = i;
      el.addEventListener('click', e => { e.stopPropagation(); this.handleInvClick('hotbar', idx); });
      el.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); this.handleInvRightClick('hotbar', idx); });
      el.addEventListener('mouseenter', e => this.showTooltip(this.inventory.getHotbarSlots()[idx]?.type ?? null, e));
      el.addEventListener('mouseleave', () => this.hideTooltip());
      hotbarGrid.appendChild(el);
      this.hotbarEls.push(el);
    }

    this.overlay.addEventListener('mousemove', this.onMouseMove);
    this.overlay.addEventListener('click',     this.onBackdropClick);
  }

  // ── Public API ──────────────────────────────────────────────────────────────

  get isOpen(): boolean { return this._isOpen; }

  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.refreshAll();
    this.refreshInv();
  }

  close(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    this.returnCursorToInventory();
    this.returnGridToInventory();
    this.hideTooltip();
    this.onResume();
  }

  closeQuiet(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    this.returnCursorToInventory();
    this.returnGridToInventory();
    this.hideTooltip();
  }

  // ── Slot interaction ────────────────────────────────────────────────────────

  private handleClick(idx: number): void {
    const current = this.grid[idx];

    if (this.cursor === null) {
      if (current === null) return;
      this.cursor    = { ...current };
      this.grid[idx] = null;
    } else if (current === null) {
      this.grid[idx] = { ...this.cursor };
      this.cursor    = null;
    } else if (current.type === this.cursor.type) {
      const max   = maxStack(current.type);
      const total = current.count + this.cursor.count;
      if (total <= max) {
        this.grid[idx] = { type: current.type, count: total };
        this.cursor    = null;
      } else {
        this.grid[idx] = { type: current.type, count: max };
        this.cursor    = { type: this.cursor.type, count: total - max };
      }
    } else {
      const tmp      = { ...current };
      this.grid[idx] = { ...this.cursor };
      this.cursor    = tmp;
    }

    this.refreshSlot(idx);
    this.refreshCursor();
    this.recompute();
  }

  private handleRightClick(idx: number): void {
    const current = this.grid[idx];

    if (this.cursor === null) {
      if (current === null) return;
      const half     = Math.ceil(current.count / 2);
      const remain   = current.count - half;
      this.cursor    = { type: current.type, count: half };
      this.grid[idx] = remain > 0 ? { type: current.type, count: remain } : null;
    } else {
      const ctype = this.cursor.type;
      if (current === null || (current.type === ctype && current.count < maxStack(ctype))) {
        this.grid[idx] = { type: ctype, count: (current?.count ?? 0) + 1 };
        this.cursor.count--;
        if (this.cursor.count <= 0) this.cursor = null;
      } else if (current.type !== ctype) {
        const tmp      = { ...current };
        this.grid[idx] = { ...this.cursor };
        this.cursor    = tmp;
      }
    }

    this.refreshSlot(idx);
    this.refreshCursor();
    this.recompute();
  }

  private handleShiftClick(idx: number): void {
    const stack = this.grid[idx];
    if (!stack) return;
    for (let i = 0; i < stack.count; i++) this.inventory.addBlock(stack.type);
    this.grid[idx] = null;
    this.refreshSlot(idx);
    this.recompute();
    this.refreshInv();
  }

  private takeResult(shiftKey = false): void {
    if (this.output === null) return;

    const takeOnce = (): boolean => {
      if (this.output === null) return false;
      const { type, count: outCount } = this.output;
      const maxS = maxStack(type);
      if (this.cursor !== null && (this.cursor.type !== type || this.cursor.count + outCount > maxS)) return false;

      this.cursor = this.cursor === null
        ? { type, count: outCount }
        : { type, count: this.cursor.count + outCount };

      for (let i = 0; i < 9; i++) {
        const s = this.grid[i];
        if (s !== null) {
          s.count--;
          if (s.count <= 0) this.grid[i] = null;
          this.refreshSlot(i);
        }
      }
      this.recompute();
      return true;
    };

    if (shiftKey) {
      const targetType = this.output?.type;
      while (this.output?.type === targetType) {
        if (!takeOnce()) break;
        if (this.cursor) {
          for (let i = 0; i < this.cursor.count; i++) this.inventory.addBlock(this.cursor.type);
          this.cursor = null;
        }
      }
      this.refreshInv();
    } else {
      takeOnce();
    }

    this.refreshCursor();
  }

  // ── Cursor + backdrop ───────────────────────────────────────────────────────

  private onMouseMove = (e: MouseEvent): void => {
    if (this.cursor === null) return;
    this.cursorEl.style.left = `${e.clientX - 18}px`;
    this.cursorEl.style.top  = `${e.clientY - 18}px`;
  };

  private onBackdropClick = (e: MouseEvent): void => {
    if (!(e.target as HTMLElement).closest('.ct-panel')) {
      this.returnCursorToInventory();
    }
  };

  private returnCursorToInventory(): void {
    if (this.cursor === null) return;
    const { type, count } = this.cursor;
    this.cursor = null;
    for (let i = 0; i < count; i++) this.inventory.addBlock(type);
    this.refreshCursor();
    this.refreshInv();
  }

  private returnGridToInventory(): void {
    for (let i = 0; i < 9; i++) {
      const s = this.grid[i];
      if (s !== null) {
        for (let j = 0; j < s.count; j++) this.inventory.addBlock(s.type);
        this.grid[i] = null;
      }
    }
    this.recompute();
  }

  // ── Recompute + refresh ─────────────────────────────────────────────────────

  private recompute(): void {
    const types = this.grid.map(s => s?.type ?? null);
    this.output = matchRecipe3x3(types);
    this.refreshResult();
  }

  private refreshSlot(idx: number): void {
    const el    = this.gridEls[idx];
    const stack = this.grid[idx];
    el.innerHTML = '';
    if (stack === null) return;
    const src = this.inventory.getIcon(stack.type);
    if (!src) return;
    const img = document.createElement('img');
    img.className = 'inv-item-icon'; img.src = src;
    el.appendChild(img);
    if (stack.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(stack.count);
      el.appendChild(badge);
    }
  }

  private refreshResult(): void {
    if (!this.resultEl) return;
    this.resultEl.innerHTML = '';
    this.resultEl.classList.toggle('inv-slot--has-result', this.output !== null);
    if (this.output === null) return;
    const src = this.inventory.getIcon(this.output.type);
    if (!src) return;
    const img = document.createElement('img');
    img.className = 'inv-item-icon'; img.src = src;
    this.resultEl.appendChild(img);
    if (this.output.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(this.output.count);
      this.resultEl.appendChild(badge);
    }
  }

  refreshCursor(): void {
    if (this.cursor === null) { this.cursorEl.style.display = 'none'; return; }
    const src = this.inventory.getIcon(this.cursor.type);
    if (!src) { this.cursorEl.style.display = 'none'; return; }
    this.cursorEl.style.display = 'block';
    this.cursorEl.innerHTML = '';
    const img = document.createElement('img');
    img.className = 'inv-item-icon'; img.src = src;
    this.cursorEl.appendChild(img);
    if (this.cursor.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(this.cursor.count);
      this.cursorEl.appendChild(badge);
    }
  }

  // ── Inventory slot interaction ───────────────────────────────────────────────

  private handleInvClick(kind: 'storage' | 'hotbar', idx: number): void {
    this.cursor = this.inventory.interactSlot(kind, idx, this.cursor);
    this.refreshInvSlot(kind, idx);
    this.refreshCursor();
  }

  private handleInvRightClick(kind: 'storage' | 'hotbar', idx: number): void {
    this.cursor = this.inventory.interactSlotRight(kind, idx, this.cursor);
    this.refreshInvSlot(kind, idx);
    this.refreshCursor();
  }

  private refreshInvSlot(kind: 'storage' | 'hotbar', idx: number): void {
    const el    = kind === 'storage' ? this.storageEls[idx] : this.hotbarEls[idx];
    const stack = kind === 'storage'
      ? this.inventory.getStorageSlots()[idx]
      : this.inventory.getHotbarSlots()[idx];
    el.innerHTML = '';
    if (!stack) return;
    const src = this.inventory.getIcon(stack.type);
    if (!src) return;
    const img = document.createElement('img');
    img.className = 'inv-item-icon'; img.src = src;
    el.appendChild(img);
    if (stack.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(stack.count);
      el.appendChild(badge);
    }
  }

  private refreshInv(): void {
    for (let i = 0; i < 27; i++) this.refreshInvSlot('storage', i);
    for (let i = 0; i < 9;  i++) this.refreshInvSlot('hotbar',  i);
  }

  // ── Full refresh ─────────────────────────────────────────────────────────────

  private refreshAll(): void {
    for (let i = 0; i < 9; i++) this.refreshSlot(i);
    this.recompute();
    this.refreshCursor();
  }

  // ── Tooltip ─────────────────────────────────────────────────────────────────

  private showTooltip(type: BlockType | null, e: MouseEvent): void {
    if (type === null) { this.hideTooltip(); return; }
    const def = blockDef(type);
    if (!def) { this.hideTooltip(); return; }
    this.tooltipEl.textContent   = def.name;
    this.tooltipEl.style.display = 'block';
    this.tooltipEl.style.left    = `${e.clientX + 10}px`;
    this.tooltipEl.style.top     = `${e.clientY - 30}px`;
  }

  private hideTooltip(): void {
    this.tooltipEl.style.display = 'none';
  }
}

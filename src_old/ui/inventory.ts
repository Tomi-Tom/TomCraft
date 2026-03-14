import * as THREE from 'three';
import { BlockType } from '../engine/chunk';
import { matchRecipe2x2 } from '../engine/craftingRecipes';

// ─── Item stack ───────────────────────────────────────────────────────────────

export type ItemStack = { type: BlockType; count: number };

const NON_STACKABLE = new Set<BlockType>([
  BlockType.WOODEN_PICKAXE,  BlockType.WOODEN_AXE,  BlockType.WOODEN_SWORD,  BlockType.WOODEN_SHOVEL,
  BlockType.STONE_PICKAXE,   BlockType.STONE_AXE,   BlockType.STONE_SWORD,   BlockType.STONE_SHOVEL,
  BlockType.IRON_PICKAXE,    BlockType.IRON_AXE,    BlockType.IRON_SWORD,    BlockType.IRON_SHOVEL,
  BlockType.GOLD_PICKAXE,    BlockType.GOLD_AXE,    BlockType.GOLD_SWORD,    BlockType.GOLD_SHOVEL,
  BlockType.DIAMOND_PICKAXE, BlockType.DIAMOND_AXE, BlockType.DIAMOND_SWORD, BlockType.DIAMOND_SHOVEL,
]);

export function maxStack(type: BlockType): number {
  return NON_STACKABLE.has(type) ? 1 : 64;
}

// ─── Block catalog ────────────────────────────────────────────────────────────

export interface BlockDef {
  type:       BlockType;
  name:       string;
  color:      string; // side/base CSS colour for the slot icon
  topColor?:  string; // optional different colour for the top face
  craftOnly?: true;   // not pre-populated in inventory; obtained by crafting
  sprite?:    string; // texture filename (without .png) — uses flat sprite icon instead of iso cube
}

export const BLOCK_CATALOG: readonly BlockDef[] = [
  { type: BlockType.GRASS,         name: 'Herbe',               color: '#7a5c3c', topColor: '#5a8a42' },
  { type: BlockType.DIRT,          name: 'Terre',               color: '#7a5c3c' },
  { type: BlockType.STONE,         name: 'Pierre',              color: '#888888' },
  { type: BlockType.COBBLESTONE,   name: 'Pavés',               color: '#6a6a6a' },
  { type: BlockType.SAND,          name: 'Sable',               color: '#d4c068' },
  { type: BlockType.RED_SAND,      name: 'Sable rouge',         color: '#b85c28' },
  { type: BlockType.GRAVEL,        name: 'Gravier',             color: '#787060' },
  { type: BlockType.WATER,         name: 'Eau',                 color: '#1a3aaa', topColor: '#3a6aee' },
  { type: BlockType.WOOD,          name: 'Bois de chêne',       color: '#6a4420', topColor: '#a07840' },
  { type: BlockType.BIRCH_WOOD,    name: 'Bois de bouleau',     color: '#a89858', topColor: '#d4c87a' },
  { type: BlockType.SPRUCE_WOOD,   name: "Bois d'épicéa",       color: '#3c2810', topColor: '#6a4c28' },
  { type: BlockType.LEAVES,        name: 'Feuilles de chêne',   color: '#3d7a1e' },
  { type: BlockType.BIRCH_LEAVES,  name: 'Feuilles de bouleau', color: '#4a9018' },
  { type: BlockType.SPRUCE_LEAVES, name: "Feuilles d'épicéa",   color: '#263a14' },
  { type: BlockType.PODZOL,        name: 'Podzol',              color: '#4a3018', topColor: '#6a4820' },
  { type: BlockType.CACTUS,        name: 'Cactus',              color: '#3a7020' },
  { type: BlockType.COAL_ORE,      name: 'Minerai de charbon',  color: '#555555' },
  { type: BlockType.IRON_ORE,      name: 'Minerai de fer',      color: '#886644' },
  { type: BlockType.SNOW_GRASS,    name: 'Herbe enneigée',      color: '#7a5c3c', topColor: '#e0e8f0' },
  { type: BlockType.BEDROCK,       name: 'Bedrock',             color: '#3d3d3d' },
  // Cross-sprite decorative plants
  { type: BlockType.TALL_GRASS,   name: 'Herbe haute',         color: '#4a8a28', sprite: 'tall_grass' },
  { type: BlockType.ROSE,         name: 'Rose',                color: '#cc3333', sprite: 'rose' },
  { type: BlockType.DANDELION,    name: 'Pissenlit',           color: '#e8c820', sprite: 'dandelion' },
  { type: BlockType.FERN,         name: 'Fougère',             color: '#2a6a18', sprite: 'fern' },
  { type: BlockType.POPPY,        name: 'Coquelicot',          color: '#dd2222', sprite: 'poppy' },
  // Craftable blocks (not pre-populated in inventory)
  { type: BlockType.OAK_PLANKS,     name: 'Planches de chêne',      color: '#c89a56', craftOnly: true },
  { type: BlockType.GLASS,          name: 'Verre',                   color: '#aed6e0', craftOnly: true },
  { type: BlockType.SANDSTONE,      name: 'Grès',                    color: '#d6c46a', craftOnly: true },
  { type: BlockType.STONE_BRICKS,   name: 'Briques de pierre',       color: '#848484', craftOnly: true },
  { type: BlockType.CRAFTING_TABLE, name: 'Établi',                  color: '#8b5a2b', topColor: '#c8a060', craftOnly: true },
  // New ores
  { type: BlockType.GOLD_ORE,       name: "Minerai d'or",            color: '#9a7010', topColor: '#d4a020' },
  { type: BlockType.DIAMOND_ORE,    name: 'Minerai de diamant',      color: '#206878', topColor: '#40c8d8' },
  // Smelted materials
  { type: BlockType.IRON_INGOT,     name: 'Lingot de fer',           color: '#b8a898', craftOnly: true },
  { type: BlockType.GOLD_INGOT,     name: "Lingot d'or",             color: '#e8b820', craftOnly: true },
  { type: BlockType.DIAMOND,        name: 'Diamant',                 color: '#40d8e0', craftOnly: true },
  // Tools (items, not blocks)
  { type: BlockType.STICK,          name: 'Bâton',                   color: '#a06828', sprite: 'stick',            craftOnly: true },
  { type: BlockType.WOODEN_PICKAXE, name: 'Pioche en bois',          color: '#c89a56', sprite: 'wooden_pickaxe',   craftOnly: true },
  { type: BlockType.WOODEN_AXE,     name: 'Hache en bois',           color: '#c89a56', sprite: 'wooden_axe',       craftOnly: true },
  { type: BlockType.WOODEN_SWORD,   name: 'Épée en bois',            color: '#c89a56', sprite: 'wooden_sword',     craftOnly: true },
  { type: BlockType.WOODEN_SHOVEL,  name: 'Pelle en bois',           color: '#c89a56', sprite: 'wooden_shovel',    craftOnly: true },
  { type: BlockType.STONE_PICKAXE,  name: 'Pioche en pierre',        color: '#888888', sprite: 'stone_pickaxe',    craftOnly: true },
  { type: BlockType.STONE_AXE,      name: 'Hache en pierre',         color: '#888888', sprite: 'stone_axe',        craftOnly: true },
  { type: BlockType.STONE_SWORD,    name: 'Épée en pierre',          color: '#888888', sprite: 'stone_sword',      craftOnly: true },
  { type: BlockType.STONE_SHOVEL,   name: 'Pelle en pierre',         color: '#888888', sprite: 'stone_shovel',     craftOnly: true },
  { type: BlockType.IRON_PICKAXE,   name: 'Pioche en fer',           color: '#c0c0c0', sprite: 'iron_pickaxe',     craftOnly: true },
  { type: BlockType.IRON_AXE,       name: 'Hache en fer',            color: '#c0c0c0', sprite: 'iron_axe',         craftOnly: true },
  { type: BlockType.IRON_SWORD,     name: 'Épée en fer',             color: '#c0c0c0', sprite: 'iron_sword',       craftOnly: true },
  { type: BlockType.IRON_SHOVEL,    name: 'Pelle en fer',            color: '#c0c0c0', sprite: 'iron_shovel',      craftOnly: true },
  { type: BlockType.GOLD_PICKAXE,   name: "Pioche en or",            color: '#e8c020', sprite: 'gold_pickaxe',     craftOnly: true },
  { type: BlockType.GOLD_AXE,       name: "Hache en or",             color: '#e8c020', sprite: 'gold_axe',         craftOnly: true },
  { type: BlockType.GOLD_SWORD,     name: "Épée en or",              color: '#e8c020', sprite: 'gold_sword',       craftOnly: true },
  { type: BlockType.GOLD_SHOVEL,    name: "Pelle en or",             color: '#e8c020', sprite: 'gold_shovel',      craftOnly: true },
  { type: BlockType.DIAMOND_PICKAXE,name: 'Pioche en diamant',       color: '#40d8e0', sprite: 'diamond_pickaxe',  craftOnly: true },
  { type: BlockType.DIAMOND_AXE,    name: 'Hache en diamant',        color: '#40d8e0', sprite: 'diamond_axe',      craftOnly: true },
  { type: BlockType.DIAMOND_SWORD,  name: 'Épée en diamant',         color: '#40d8e0', sprite: 'diamond_sword',    craftOnly: true },
  { type: BlockType.DIAMOND_SHOVEL, name: 'Pelle en diamant',        color: '#40d8e0', sprite: 'diamond_shovel',   craftOnly: true },
];

export function blockDef(type: BlockType): BlockDef | undefined {
  return BLOCK_CATALOG.find(d => d.type === type);
}



// ─── Inventory ────────────────────────────────────────────────────────────────

export class Inventory {
  private storage:    (ItemStack | null)[];
  private hotbarData: (ItemStack | null)[];
  private activeSlot  = 0;
  private cursor:     ItemStack | null = null;

  private _isOpen = false;

  // Pre-rendered isometric block icons (BlockType → data URL)
  private readonly blockIcons: Map<BlockType, string> = new Map();

  // Crafting grid state
  private craftGrid:   (ItemStack | null)[] = [null, null, null, null];
  private craftOutput: ItemStack | null     = null;

  // DOM refs
  private readonly overlay:      HTMLElement;
  private readonly cursorEl:     HTMLElement;
  private readonly tooltipEl:    HTMLElement;
  private readonly storageEls:   HTMLElement[] = [];
  private readonly hotbarEls:    HTMLElement[] = [];
  private readonly craftEls:     HTMLElement[] = [];
  private craftResultEl:         HTMLElement | null = null;

  // 3D player preview
  private playerRenderer: THREE.WebGLRenderer | null = null;
  private playerScene:    THREE.Scene | null = null;
  private playerCamera:   THREE.PerspectiveCamera | null = null;
  private playerGroup:    THREE.Group | null = null;
  private armL:           THREE.Group | null = null;
  private armR:           THREE.Group | null = null;
  private playerAnimFrame: number | null = null;
  private playerTime = 0;

  // Callback fired whenever hotbar data changes so the HUD hotbar can re-render
  onHotbarChange: (() => void) | null = null;

  // Called when E closes the inventory (re-lock pointer)
  private readonly onResume: () => void;

  constructor(onResume: () => void) {
    this.onResume = onResume;

    this.hotbarData = new Array(9).fill(null);
    this.storage    = new Array(27).fill(null);

    this.overlay   = document.getElementById('screen-inventory')!;
    this.cursorEl  = document.getElementById('inv-cursor')!;
    this.tooltipEl = document.getElementById('inv-tooltip')!;

    this.initBlockIcons();
    this.buildSlots();
    this.buildCraftSlots();
    this.setupPlayerCanvas();
    this.overlay.addEventListener('mousemove', this.onMouseMove);
    this.overlay.addEventListener('click',     this.onBackdropClick);
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  get isOpen():            boolean   { return this._isOpen; }
  get selectedBlock():     BlockType { return this.hotbarData[this.activeSlot]?.type ?? BlockType.AIR; }
  get activeHotbarIndex(): number    { return this.activeSlot; }

  getHotbarSlots(): (ItemStack | null)[] { return this.hotbarData; }
  getStorageSlots(): readonly (ItemStack | null)[] { return this.storage; }

  /**
   * Left-click interaction between an external cursor (e.g. CraftingTableUI)
   * and an inventory slot. Handles merge, swap, and place. Returns new cursor.
   */
  interactSlot(kind: 'storage' | 'hotbar', idx: number, cursor: ItemStack | null): ItemStack | null {
    const data    = kind === 'storage' ? this.storage : this.hotbarData;
    const current = data[idx];
    let   nc      = cursor;

    if (cursor === null) {
      if (current === null) return null;
      nc = { ...current };
      data[idx] = null;
    } else if (current === null) {
      data[idx] = { ...cursor };
      nc = null;
    } else if (current.type === cursor.type) {
      const max   = maxStack(current.type);
      const total = current.count + cursor.count;
      if (total <= max) {
        data[idx] = { type: current.type, count: total };
        nc = null;
      } else {
        data[idx] = { type: current.type, count: max };
        nc = { type: cursor.type, count: total - max };
      }
    } else {
      data[idx] = { ...cursor };
      nc = { ...current };
    }

    if (kind === 'hotbar') this.onHotbarChange?.();
    return nc;
  }

  /**
   * Right-click interaction: pick half or place 1. Returns new cursor.
   */
  interactSlotRight(kind: 'storage' | 'hotbar', idx: number, cursor: ItemStack | null): ItemStack | null {
    const data    = kind === 'storage' ? this.storage : this.hotbarData;
    const current = data[idx];
    let   nc      = cursor;

    if (cursor === null) {
      if (current === null) return null;
      const half = Math.ceil(current.count / 2);
      const left = current.count - half;
      nc       = { type: current.type, count: half };
      data[idx] = left > 0 ? { type: current.type, count: left } : null;
    } else {
      const ctype = cursor.type;
      if (current === null || (current.type === ctype && current.count < maxStack(ctype))) {
        data[idx] = { type: ctype, count: (current?.count ?? 0) + 1 };
        nc = { ...cursor, count: cursor.count - 1 };
        if (nc.count <= 0) nc = null;
      } else if (current.type !== ctype) {
        data[idx] = { ...cursor };
        nc        = { ...current };
      }
    }

    if (kind === 'hotbar') this.onHotbarChange?.();
    return nc;
  }

  getIcon(type: BlockType): string | undefined { return this.blockIcons.get(type); }

  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.returnCursorToStorage();
    this.refreshAll();
    this.startPlayerAnim();
  }

  close(): void {
    this._close();
    this.onResume();
  }

  closeQuiet(): void {
    this._close();
  }

  /** Clear all slots and cursor — called when starting a new world. */
  reset(): void {
    this.hotbarData  = new Array(9).fill(null);
    this.storage     = new Array(27).fill(null);
    this.craftGrid   = [null, null, null, null];
    this.craftOutput = null;
    this.cursor      = null;
    this.activeSlot  = 0;
    this.onHotbarChange?.();
    if (this._isOpen) this.refreshAll();
  }

  private _close(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    this.returnCursorToStorage();
    this.returnCraftToStorage();
    this.hideTooltip();
    this.stopPlayerAnim();
  }

  scrollHotbar(delta: number): void {
    if (this._isOpen) return;
    this.activeSlot = ((this.activeSlot + delta) % 9 + 9) % 9;
    this.onHotbarChange?.();
  }

  selectHotbarSlot(index: number): void {
    if (index < 0 || index >= 9) return;
    this.activeSlot = index;
    this.onHotbarChange?.();
  }

  selectByType(type: BlockType): void {
    const idx = this.hotbarData.findIndex(s => s?.type === type);
    if (idx !== -1) this.selectHotbarSlot(idx);
  }

  /**
   * Add one item to inventory. Merges into an existing stack first, then
   * fills an empty hotbar slot, then an empty storage slot.
   */
  addBlock(type: BlockType): boolean {
    const max = maxStack(type);

    for (let i = 0; i < 9; i++) {
      const s = this.hotbarData[i];
      if (s?.type === type && s.count < max) {
        s.count++;
        this.onHotbarChange?.();
        if (this._isOpen) this.refreshSlot('hotbar', i);
        return true;
      }
    }
    for (let i = 0; i < 27; i++) {
      const s = this.storage[i];
      if (s?.type === type && s.count < max) {
        s.count++;
        if (this._isOpen) this.refreshSlot('storage', i);
        return true;
      }
    }
    const hi = this.hotbarData.findIndex(s => s === null);
    if (hi !== -1) {
      this.hotbarData[hi] = { type, count: 1 };
      this.onHotbarChange?.();
      if (this._isOpen) this.refreshSlot('hotbar', hi);
      return true;
    }
    const si = this.storage.findIndex(s => s === null);
    if (si !== -1) {
      this.storage[si] = { type, count: 1 };
      if (this._isOpen) this.refreshSlot('storage', si);
      return true;
    }
    return false;
  }

  /** Remove one item from the active hotbar slot. Returns the type, or null if empty. */
  dropFromActiveSlot(): BlockType | null {
    const stack = this.hotbarData[this.activeSlot];
    if (!stack) return null;
    const type = stack.type;
    stack.count--;
    if (stack.count <= 0) this.hotbarData[this.activeSlot] = null;
    this.onHotbarChange?.();
    if (this._isOpen) this.refreshSlot('hotbar', this.activeSlot);
    return type;
  }

  // ── DOM construction ─────────────────────────────────────────────────────────

  private buildSlots(): void {
    const storageGrid = document.getElementById('inv-storage-grid')!;
    for (let i = 0; i < 27; i++) {
      const el = this.makeSlot('storage', i);
      storageGrid.appendChild(el);
      this.storageEls.push(el);
    }

    const hotbarGrid = document.getElementById('inv-hotbar-grid')!;
    for (let i = 0; i < 9; i++) {
      const el = this.makeSlot('hotbar', i);
      hotbarGrid.appendChild(el);
      this.hotbarEls.push(el);
    }
  }

  private makeSlot(kind: 'storage' | 'hotbar', index: number): HTMLElement {
    const el = document.createElement('div');
    el.className = 'inv-slot';

    el.addEventListener('click', e => {
      e.stopPropagation();
      if (e.shiftKey) this.handleSlotShiftClick(kind, index);
      else            this.handleSlotClick(kind, index);
    });
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      this.handleSlotRightClick(kind, index);
    });
    el.addEventListener('mouseenter', e => this.showTooltip(kind, index, e));
    el.addEventListener('mouseleave', () => this.hideTooltip());
    return el;
  }

  // ── Slot interaction ─────────────────────────────────────────────────────────

  /**
   * Left-click:
   *   cursor empty + slot item  → pick up whole stack
   *   cursor item + slot empty  → place whole stack
   *   same type                 → merge (overflow stays on cursor)
   *   different types           → swap
   */
  private handleSlotClick(kind: 'storage' | 'hotbar', idx: number): void {
    const data    = kind === 'storage' ? this.storage : this.hotbarData;
    const current = data[idx];

    if (this.cursor === null) {
      if (current === null) return;
      this.cursor = { ...current };
      data[idx]   = null;
    } else if (current === null) {
      data[idx]   = { ...this.cursor };
      this.cursor = null;
    } else if (current.type === this.cursor.type) {
      const max   = maxStack(current.type);
      const total = current.count + this.cursor.count;
      if (total <= max) {
        data[idx]   = { type: current.type, count: total };
        this.cursor = null;
      } else {
        data[idx]   = { type: current.type, count: max };
        this.cursor = { type: this.cursor.type, count: total - max };
      }
    } else {
      const tmp   = { ...current };
      data[idx]   = { ...this.cursor };
      this.cursor = tmp;
    }

    this.refreshSlot(kind, idx);
    this.refreshCursor();
    if (kind === 'hotbar') this.onHotbarChange?.();
  }

  /**
   * Right-click:
   *   cursor empty + slot item     → pick up half (ceiling)
   *   cursor item + slot empty     → place 1
   *   cursor same type + not full  → place 1
   *   different types              → swap
   */
  private handleSlotRightClick(kind: 'storage' | 'hotbar', idx: number): void {
    const data    = kind === 'storage' ? this.storage : this.hotbarData;
    const current = data[idx];

    if (this.cursor === null) {
      if (current === null) return;
      const half   = Math.ceil(current.count / 2);
      const remain = current.count - half;
      this.cursor  = { type: current.type, count: half };
      data[idx]    = remain > 0 ? { type: current.type, count: remain } : null;
    } else {
      const ctype = this.cursor.type;
      if (current === null || (current.type === ctype && current.count < maxStack(ctype))) {
        data[idx] = { type: ctype, count: (current?.count ?? 0) + 1 };
        this.cursor.count--;
        if (this.cursor.count <= 0) this.cursor = null;
      } else if (current.type !== ctype) {
        const tmp   = { ...current };
        data[idx]   = { ...this.cursor };
        this.cursor = tmp;
      }
    }

    this.refreshSlot(kind, idx);
    this.refreshCursor();
    if (kind === 'hotbar') this.onHotbarChange?.();
  }

  /**
   * Shift+click: move entire stack between storage ↔ hotbar.
   * Merges into existing same-type stacks first, then fills empty slots.
   */
  private handleSlotShiftClick(kind: 'storage' | 'hotbar', idx: number): void {
    const srcData = kind === 'storage' ? this.storage    : this.hotbarData;
    const dstData = kind === 'storage' ? this.hotbarData : this.storage;
    const dstKind = (kind === 'storage' ? 'hotbar' : 'storage') as 'storage' | 'hotbar';
    const dstSize = kind === 'storage' ? 9 : 27;

    const stack = srcData[idx];
    if (stack === null) return;

    const max = maxStack(stack.type);
    let remaining = stack.count;

    for (let i = 0; i < dstSize && remaining > 0; i++) {
      const s = dstData[i];
      if (s?.type === stack.type && s.count < max) {
        const transfer = Math.min(remaining, max - s.count);
        s.count   += transfer;
        remaining -= transfer;
        this.refreshSlot(dstKind, i);
      }
    }
    for (let i = 0; i < dstSize && remaining > 0; i++) {
      if (dstData[i] === null) {
        const take = Math.min(remaining, max);
        dstData[i] = { type: stack.type, count: take };
        remaining -= take;
        this.refreshSlot(dstKind, i);
      }
    }

    if (remaining <= 0) srcData[idx] = null;
    else                stack.count  = remaining;
    this.refreshSlot(kind, idx);

    if (kind === 'hotbar' || dstKind === 'hotbar') this.onHotbarChange?.();
  }

  // ── Cursor + backdrop ────────────────────────────────────────────────────────

  private onMouseMove = (e: MouseEvent): void => {
    if (this.cursor === null) return;
    this.cursorEl.style.left = `${e.clientX - 18}px`;
    this.cursorEl.style.top  = `${e.clientY - 18}px`;
  };

  private onBackdropClick = (e: MouseEvent): void => {
    const target = e.target as HTMLElement;
    if (!target.closest('.inv-panel')) this.returnCursorToStorage();
  };

  private returnCursorToStorage(): void {
    if (this.cursor === null) return;
    const { type, count } = this.cursor;
    this.cursor = null;
    for (let i = 0; i < count; i++) this.addBlock(type);
    this.refreshCursor();
  }

  // ── Tooltip ──────────────────────────────────────────────────────────────────

  private showTooltip(kind: 'storage' | 'hotbar', idx: number, e: MouseEvent): void {
    const stack = kind === 'storage' ? this.storage[idx] : this.hotbarData[idx];
    if (stack === null) { this.hideTooltip(); return; }
    const def = blockDef(stack.type);
    if (!def) { this.hideTooltip(); return; }
    this.tooltipEl.textContent   = def.name + (stack.count > 1 ? ` ×${stack.count}` : '');
    this.tooltipEl.style.display = 'block';
    this.tooltipEl.style.left    = `${e.clientX + 10}px`;
    this.tooltipEl.style.top     = `${e.clientY - 30}px`;
  }

  private hideTooltip(): void {
    this.tooltipEl.style.display = 'none';
  }

  // ── Rendering ────────────────────────────────────────────────────────────────

  private refreshAll(): void {
    for (let i = 0; i < 27; i++) this.refreshSlot('storage', i);
    for (let i = 0; i < 9;  i++) this.refreshSlot('hotbar',  i);
    for (let i = 0; i < 4;  i++) this.refreshCraftSlot(i);
    this.refreshCraftResult();
    this.refreshCursor();
    this.syncActiveOutline();
  }

  private refreshSlot(kind: 'storage' | 'hotbar', idx: number): void {
    const el    = kind === 'storage' ? this.storageEls[idx] : this.hotbarEls[idx];
    const stack = kind === 'storage' ? this.storage[idx]    : this.hotbarData[idx];

    el.innerHTML = '';
    if (stack === null) return;

    const src = this.blockIcons.get(stack.type);
    if (!src) return;

    const icon = document.createElement('img');
    icon.className = 'inv-item-icon';
    icon.src = src;
    el.appendChild(icon);

    if (stack.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(stack.count);
      el.appendChild(badge);
    }
  }

  refreshCursor(): void {
    if (this.cursor === null) {
      this.cursorEl.style.display = 'none';
      return;
    }
    const src = this.blockIcons.get(this.cursor.type);
    if (!src) { this.cursorEl.style.display = 'none'; return; }

    this.cursorEl.style.display = 'block';
    this.cursorEl.innerHTML = '';

    const icon = document.createElement('img');
    icon.className = 'inv-item-icon';
    icon.src = src;
    this.cursorEl.appendChild(icon);

    if (this.cursor.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(this.cursor.count);
      this.cursorEl.appendChild(badge);
    }
  }

  syncActiveOutline(): void {
    this.hotbarEls.forEach((el, i) =>
      el.classList.toggle('inv-slot--active', i === this.activeSlot));
  }

  // ── Crafting grid ────────────────────────────────────────────────────────────

  private buildCraftSlots(): void {
    const grid = document.getElementById('inv-craft-grid');
    if (!grid) return;

    for (let i = 0; i < 4; i++) {
      const el = document.createElement('div');
      el.className = 'inv-slot';
      const idx = i;
      el.addEventListener('click', e => {
        e.stopPropagation();
        if (e.shiftKey) this.handleCraftShiftClick(idx);
        else            this.handleCraftClick(idx);
      });
      el.addEventListener('contextmenu', e => {
        e.preventDefault();
        e.stopPropagation();
        this.handleCraftRightClick(idx);
      });
      el.addEventListener('mouseenter', e => this.showCraftTooltip(idx, e));
      el.addEventListener('mouseleave', () => this.hideTooltip());
      grid.appendChild(el);
      this.craftEls.push(el);
    }

    this.craftResultEl = document.getElementById('inv-craft-result');
    this.craftResultEl?.addEventListener('click', e => {
      e.stopPropagation();
      this.takeCraftResult(e.shiftKey);
    });
    this.craftResultEl?.addEventListener('mouseenter', e => this.showResultTooltip(e));
    this.craftResultEl?.addEventListener('mouseleave', () => this.hideTooltip());
  }

  private handleCraftClick(idx: number): void {
    const current = this.craftGrid[idx];

    if (this.cursor === null) {
      if (current === null) return;
      this.cursor         = { ...current };
      this.craftGrid[idx] = null;
    } else if (current === null) {
      this.craftGrid[idx] = { ...this.cursor };
      this.cursor         = null;
    } else if (current.type === this.cursor.type) {
      const max   = maxStack(current.type);
      const total = current.count + this.cursor.count;
      if (total <= max) {
        this.craftGrid[idx] = { type: current.type, count: total };
        this.cursor         = null;
      } else {
        this.craftGrid[idx] = { type: current.type, count: max };
        this.cursor         = { type: this.cursor.type, count: total - max };
      }
    } else {
      const tmp           = { ...current };
      this.craftGrid[idx] = { ...this.cursor };
      this.cursor         = tmp;
    }

    this.refreshCraftSlot(idx);
    this.refreshCursor();
    this.recomputeCraft();
  }

  private handleCraftRightClick(idx: number): void {
    const current = this.craftGrid[idx];

    if (this.cursor === null) {
      if (current === null) return;
      const half          = Math.ceil(current.count / 2);
      const remain        = current.count - half;
      this.cursor         = { type: current.type, count: half };
      this.craftGrid[idx] = remain > 0 ? { type: current.type, count: remain } : null;
    } else {
      const ctype = this.cursor.type;
      if (current === null || (current.type === ctype && current.count < maxStack(ctype))) {
        this.craftGrid[idx] = { type: ctype, count: (current?.count ?? 0) + 1 };
        this.cursor.count--;
        if (this.cursor.count <= 0) this.cursor = null;
      } else if (current.type !== ctype) {
        const tmp           = { ...current };
        this.craftGrid[idx] = { ...this.cursor };
        this.cursor         = tmp;
      }
    }

    this.refreshCraftSlot(idx);
    this.refreshCursor();
    this.recomputeCraft();
  }

  private handleCraftShiftClick(idx: number): void {
    const stack = this.craftGrid[idx];
    if (!stack) return;
    for (let i = 0; i < stack.count; i++) this.addBlock(stack.type);
    this.craftGrid[idx] = null;
    this.refreshCraftSlot(idx);
    this.recomputeCraft();
  }

  /** Take the craft result. Shift+click dumps the result straight to inventory repeatedly. */
  private takeCraftResult(shiftKey = false): void {
    if (this.craftOutput === null) return;

    const takeOnce = (): boolean => {
      if (this.craftOutput === null) return false;
      const { type, count: outCount } = this.craftOutput;
      const maxS = maxStack(type);
      if (this.cursor !== null && (this.cursor.type !== type || this.cursor.count + outCount > maxS)) return false;

      this.cursor = this.cursor === null
        ? { type, count: outCount }
        : { type, count: this.cursor.count + outCount };

      for (let i = 0; i < 4; i++) {
        const s = this.craftGrid[i];
        if (s !== null) {
          s.count--;
          if (s.count <= 0) this.craftGrid[i] = null;
          this.refreshCraftSlot(i);
        }
      }
      this.recomputeCraft();
      return true;
    };

    if (shiftKey) {
      const targetType = this.craftOutput?.type;
      while (this.craftOutput?.type === targetType) {
        if (!takeOnce()) break;
        if (this.cursor) {
          for (let i = 0; i < this.cursor.count; i++) this.addBlock(this.cursor.type);
          this.cursor = null;
        }
      }
    } else {
      takeOnce();
    }

    this.refreshCursor();
  }

  private recomputeCraft(): void {
    const types = this.craftGrid.map(s => s?.type ?? null);
    this.craftOutput = matchRecipe2x2(types);
    this.refreshCraftResult();
  }

  private refreshCraftSlot(idx: number): void {
    const el    = this.craftEls[idx];
    const stack = this.craftGrid[idx];
    el.innerHTML = '';
    if (stack === null) return;
    const src = this.blockIcons.get(stack.type);
    if (!src) return;
    const icon = document.createElement('img');
    icon.className = 'inv-item-icon';
    icon.src = src;
    el.appendChild(icon);
    if (stack.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(stack.count);
      el.appendChild(badge);
    }
  }

  private refreshCraftResult(): void {
    if (!this.craftResultEl) return;
    this.craftResultEl.innerHTML = '';
    this.craftResultEl.classList.toggle('inv-slot--has-result', this.craftOutput !== null);
    if (this.craftOutput === null) return;
    const src = this.blockIcons.get(this.craftOutput.type);
    if (!src) return;
    const icon = document.createElement('img');
    icon.className = 'inv-item-icon';
    icon.src = src;
    this.craftResultEl.appendChild(icon);
    if (this.craftOutput.count > 1) {
      const badge = document.createElement('span');
      badge.className = 'inv-count';
      badge.textContent = String(this.craftOutput.count);
      this.craftResultEl.appendChild(badge);
    }
  }

  private showCraftTooltip(idx: number, e: MouseEvent): void {
    const stack = this.craftGrid[idx];
    if (stack === null) { this.hideTooltip(); return; }
    const def = blockDef(stack.type);
    if (!def) { this.hideTooltip(); return; }
    this.tooltipEl.textContent   = def.name + (stack.count > 1 ? ` ×${stack.count}` : '');
    this.tooltipEl.style.display = 'block';
    this.tooltipEl.style.left    = `${e.clientX + 10}px`;
    this.tooltipEl.style.top     = `${e.clientY - 30}px`;
  }

  private showResultTooltip(e: MouseEvent): void {
    if (this.craftOutput === null) { this.hideTooltip(); return; }
    const def = blockDef(this.craftOutput.type);
    if (!def) { this.hideTooltip(); return; }
    this.tooltipEl.textContent   = def.name + (this.craftOutput.count > 1 ? ` ×${this.craftOutput.count}` : '');
    this.tooltipEl.style.display = 'block';
    this.tooltipEl.style.left    = `${e.clientX + 10}px`;
    this.tooltipEl.style.top     = `${e.clientY - 30}px`;
  }

  private returnCraftToStorage(): void {
    for (let i = 0; i < 4; i++) {
      const s = this.craftGrid[i];
      if (s !== null) {
        for (let j = 0; j < s.count; j++) this.addBlock(s.type);
        this.craftGrid[i] = null;
        this.refreshCraftSlot(i);
      }
    }
    this.recomputeCraft();
  }

  // ── Isometric block icon generation ──────────────────────────────────────────

  private initBlockIcons(): void {
    const canvas = document.createElement('canvas');
    canvas.width  = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d')!;
    for (const def of BLOCK_CATALOG) {
      if (def.sprite) {
        this.blockIcons.set(def.type, `/assets/textures/blocks/${def.sprite}.png`);
      } else {
        ctx.clearRect(0, 0, 32, 32);
        this.drawIsoCube(ctx, def.color, def.topColor);
        this.blockIcons.set(def.type, canvas.toDataURL());
      }
    }
  }

  private drawIsoCube(ctx: CanvasRenderingContext2D, sideHex: string, topHex?: string): void {
    const [sr, sg, sb] = this.parseHex(sideHex);
    const [tr, tg, tb] = topHex ? this.parseHex(topHex) : [sr, sg, sb];

    const clamp  = (v: number) => Math.min(255, Math.max(0, Math.round(v)));
    const rgb    = (r: number, g: number, b: number, f: number) =>
      `rgb(${clamp(r*f)},${clamp(g*f)},${clamp(b*f)})`;

    const poly = (pts: number[][], color: string) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
    };

    poly([[16,2],[30,9],[16,16],[2,9]],     rgb(tr, tg, tb, 1.45));
    poly([[2,9],[16,16],[16,30],[2,23]],     rgb(sr, sg, sb, 1.0));
    poly([[30,9],[30,23],[16,30],[16,16]],   rgb(sr, sg, sb, 0.62));

    ctx.strokeStyle = 'rgba(0,0,0,0.45)';
    ctx.lineWidth   = 0.7;
    ctx.lineJoin    = 'round';

    ctx.beginPath();
    ctx.moveTo(16,2); ctx.lineTo(30,9); ctx.lineTo(16,16); ctx.lineTo(2,9); ctx.closePath();
    ctx.stroke();

    const vEdge = (x1: number, y1: number, x2: number, y2: number) => {
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    };
    vEdge(2, 9, 2, 23);
    vEdge(30, 9, 30, 23);
    vEdge(16, 16, 16, 30);

    ctx.beginPath();
    ctx.moveTo(2,23); ctx.lineTo(16,30); ctx.lineTo(30,23);
    ctx.stroke();
  }

  private parseHex(hex: string): [number, number, number] {
    const h = hex.replace('#', '');
    return [
      parseInt(h.substring(0, 2), 16),
      parseInt(h.substring(2, 4), 16),
      parseInt(h.substring(4, 6), 16),
    ];
  }

  // ── 3D Player Preview ─────────────────────────────────────────────────────

  private setupPlayerCanvas(): void {
    const canvas = document.getElementById('inv-player-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const W = 120, H = 158;
    this.playerRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.playerRenderer.setSize(W, H, false);
    this.playerRenderer.setClearColor(0x000000, 0);

    this.playerScene  = new THREE.Scene();
    this.playerCamera = new THREE.PerspectiveCamera(38, W / H, 0.1, 200);
    this.playerCamera.position.set(0, 5, 52);
    this.playerCamera.lookAt(0, 5, 0);

    this.playerScene.add(new THREE.AmbientLight(0xffffff, 0.55));
    const sun = new THREE.DirectionalLight(0xffffff, 0.9);
    sun.position.set(4, 8, 12);
    this.playerScene.add(sun);
    const fill = new THREE.DirectionalLight(0x88aaff, 0.25);
    fill.position.set(-6, -2, -6);
    this.playerScene.add(fill);

    const { group, armL, armR } = this.buildSteveModel();
    this.playerGroup = group;
    this.armL = armL;
    this.armR = armR;
    this.playerScene.add(group);
  }

  private buildSteveModel(): { group: THREE.Group; armL: THREE.Group; armR: THREE.Group } {
    const group = new THREE.Group();

    const part = (w: number, h: number, d: number, color: number, x: number, y: number, z = 0) => {
      const m = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshLambertMaterial({ color })
      );
      m.position.set(x, y, z);
      return m;
    };

    // ── Head (center y=18) ──────────────────────────────────────────────────
    const head = new THREE.Group();
    head.add(part(8, 8, 8,   0xF5C07A,  0,    0    )); // skin
    head.add(part(8, 3, 8.2, 0x7A4010,  0,    2.5  )); // hair top cap
    head.add(part(2, 4, 8.2, 0x7A4010, -3,    0.5  )); // hair left side
    head.add(part(2, 4, 8.2, 0x7A4010,  3,    0.5  )); // hair right side
    head.add(part(2,   1.5, 0.15, 0xFFFFFF, -1.5, -0.3, 4.08));
    head.add(part(2,   1.5, 0.15, 0xFFFFFF,  1.5, -0.3, 4.08));
    head.add(part(1.5, 1,   0.2,  0x4444DD, -1.5, -0.3, 4.18));
    head.add(part(1.5, 1,   0.2,  0x4444DD,  1.5, -0.3, 4.18));
    head.add(part(2,   0.8, 0.15, 0xD4905A,  0,   -1.2, 4.08));
    head.add(part(1.2, 0.6, 0.15, 0x7A3820, -1.1, -2.5, 4.08));
    head.add(part(1.2, 0.6, 0.15, 0x7A3820,  1.1, -2.5, 4.08));
    head.position.set(0, 18, 0);
    group.add(head);

    // ── Body ────────────────────────────────────────────────────────────────
    group.add(part(8, 8,   4,   0x406CB0,  0,  8   ));
    group.add(part(8, 4,   4,   0x2A4A80,  0,  2   ));
    group.add(part(8, 1.5, 4.1, 0x5A3A1A,  0,  0   ));

    // ── Arms ────────────────────────────────────────────────────────────────
    const armL = new THREE.Group();
    armL.add(part(4, 10, 4,   0x406CB0, 0, -5    ));
    armL.add(part(4,  2, 4,   0xF5C07A, 0, -10.5 ));
    armL.position.set(-6, 12, 0);
    group.add(armL);

    const armR = new THREE.Group();
    armR.add(part(4, 10, 4,   0x406CB0, 0, -5    ));
    armR.add(part(4,  2, 4,   0xF5C07A, 0, -10.5 ));
    armR.position.set(6, 12, 0);
    group.add(armR);

    // ── Legs ────────────────────────────────────────────────────────────────
    const legL = new THREE.Group();
    legL.add(part(4, 10, 4,   0x2A4090, 0, -5   ));
    legL.add(part(4,  2, 4.2, 0x7B5030, 0, -10.5));
    legL.position.set(-2, 0, 0);
    group.add(legL);

    const legR = new THREE.Group();
    legR.add(part(4, 10, 4,   0x2A4090, 0, -5   ));
    legR.add(part(4,  2, 4.2, 0x7B5030, 0, -10.5));
    legR.position.set(2, 0, 0);
    group.add(legR);

    return { group, armL, armR };
  }

  private startPlayerAnim(): void {
    if (this.playerAnimFrame !== null) return;
    const tick = () => {
      this.playerAnimFrame = requestAnimationFrame(tick);
      this.playerTime += 0.016;

      if (this.playerGroup) {
        this.playerGroup.rotation.y = Math.sin(this.playerTime * 0.5) * 0.6 + 0.3;
      }
      if (this.armL) this.armL.rotation.x = Math.sin(this.playerTime * 1.2) * 0.15;
      if (this.armR) this.armR.rotation.x = -Math.sin(this.playerTime * 1.2) * 0.15;

      if (this.playerRenderer && this.playerScene && this.playerCamera) {
        this.playerRenderer.render(this.playerScene, this.playerCamera);
      }
    };
    tick();
  }

  private stopPlayerAnim(): void {
    if (this.playerAnimFrame !== null) {
      cancelAnimationFrame(this.playerAnimFrame);
      this.playerAnimFrame = null;
    }
  }
}

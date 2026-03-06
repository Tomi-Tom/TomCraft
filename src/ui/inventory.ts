import * as THREE from 'three';
import { BlockType } from '../engine/chunk';

// ─── Block catalog ────────────────────────────────────────────────────────────

export interface BlockDef {
  type:  BlockType;
  name:  string;
  color: string; // CSS colour for the slot icon
}

export const BLOCK_CATALOG: readonly BlockDef[] = [
  { type: BlockType.GRASS,         name: 'Herbe',               color: '#5a8a42' },
  { type: BlockType.DIRT,          name: 'Terre',               color: '#7a5c3c' },
  { type: BlockType.STONE,         name: 'Pierre',              color: '#888888' },
  { type: BlockType.COBBLESTONE,   name: 'Pavés',               color: '#6a6a6a' },
  { type: BlockType.SAND,          name: 'Sable',               color: '#d4c068' },
  { type: BlockType.RED_SAND,      name: 'Sable rouge',         color: '#b85c28' },
  { type: BlockType.GRAVEL,        name: 'Gravier',             color: '#787060' },
  { type: BlockType.WATER,         name: 'Eau',                 color: '#2a50cc' },
  { type: BlockType.WOOD,          name: 'Bois de chêne',       color: '#8b5a2b' },
  { type: BlockType.BIRCH_WOOD,    name: 'Bois de bouleau',     color: '#c8b870' },
  { type: BlockType.SPRUCE_WOOD,   name: "Bois d'épicéa",       color: '#5c3c1c' },
  { type: BlockType.LEAVES,        name: 'Feuilles de chêne',   color: '#3d7a1e' },
  { type: BlockType.BIRCH_LEAVES,  name: 'Feuilles de bouleau', color: '#4a9018' },
  { type: BlockType.SPRUCE_LEAVES, name: "Feuilles d'épicéa",   color: '#263a14' },
  { type: BlockType.PODZOL,        name: 'Podzol',              color: '#4a3018' },
  { type: BlockType.CACTUS,        name: 'Cactus',              color: '#3a7020' },
  { type: BlockType.COAL_ORE,      name: 'Minerai de charbon',  color: '#555555' },
  { type: BlockType.IRON_ORE,      name: 'Minerai de fer',      color: '#886644' },
  { type: BlockType.SNOW_GRASS,    name: 'Herbe enneigée',      color: '#c8cce0' },
  { type: BlockType.BEDROCK,       name: 'Bedrock',             color: '#3d3d3d' },
];

export function blockDef(type: BlockType): BlockDef | undefined {
  return BLOCK_CATALOG.find(d => d.type === type);
}

// ─── Slot defaults ────────────────────────────────────────────────────────────

const HOTBAR_INIT: (BlockType | null)[] = [
  BlockType.GRASS, BlockType.DIRT, BlockType.STONE, BlockType.COBBLESTONE,
  BlockType.SAND,  BlockType.WOOD, BlockType.LEAVES, BlockType.SNOW_GRASS,
  BlockType.GRAVEL,
];

const STORAGE_INIT: (BlockType | null)[] = (() => {
  const inHotbar = new Set(HOTBAR_INIT);
  const extras   = BLOCK_CATALOG.map(d => d.type).filter(t => !inHotbar.has(t));
  const arr: (BlockType | null)[] = new Array(27).fill(null);
  extras.forEach((t, i) => { arr[i] = t; });
  return arr;
})();

// ─── Inventory ────────────────────────────────────────────────────────────────

export class Inventory {
  private storage:    (BlockType | null)[] = [...STORAGE_INIT];
  private hotbarData: (BlockType | null)[] = [...HOTBAR_INIT];
  private activeSlot  = 0;
  private cursor:     BlockType | null = null;

  private _isOpen = false;

  // DOM refs
  private readonly overlay:    HTMLElement;
  private readonly cursorEl:   HTMLElement;
  private readonly tooltipEl:  HTMLElement;
  private readonly storageEls: HTMLElement[] = [];
  private readonly hotbarEls:  HTMLElement[] = [];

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
    this.onResume  = onResume;
    this.overlay   = document.getElementById('screen-inventory')!;
    this.cursorEl  = document.getElementById('inv-cursor')!;
    this.tooltipEl = document.getElementById('inv-tooltip')!;

    this.buildSlots();
    this.setupPlayerCanvas();
    this.overlay.addEventListener('mousemove', this.onMouseMove);
    this.overlay.addEventListener('click',     this.onBackdropClick);
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  get isOpen():      boolean   { return this._isOpen; }
  get selectedBlock(): BlockType { return this.hotbarData[this.activeSlot] ?? BlockType.AIR; }
  get activeHotbarIndex(): number { return this.activeSlot; }

  getHotbarSlots(): (BlockType | null)[] { return this.hotbarData; }

  open(): void {
    this._isOpen = true;
    this.overlay.classList.remove('hidden');
    this.returnCursorToStorage(); // safety reset
    this.refreshAll();
    this.startPlayerAnim();
  }

  /** Close and resume game (re-locks pointer). */
  close(): void {
    this._close();
    this.onResume();
  }

  /** Close without re-locking (e.g. ESC → goes to pause instead). */
  closeQuiet(): void {
    this._close();
  }

  private _close(): void {
    this._isOpen = false;
    this.overlay.classList.add('hidden');
    this.returnCursorToStorage();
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
    const idx = this.hotbarData.findIndex(t => t === type);
    if (idx !== -1) this.selectHotbarSlot(idx);
  }

  /**
   * Add a block to the first free hotbar slot, then storage.
   * Returns true if added, false if both are full.
   */
  addBlock(type: BlockType): boolean {
    const hi = this.hotbarData.findIndex(s => s === null);
    if (hi !== -1) {
      this.hotbarData[hi] = type;
      this.onHotbarChange?.();
      if (this._isOpen) this.refreshSlot('hotbar', hi);
      return true;
    }
    const si = this.storage.findIndex(s => s === null);
    if (si !== -1) {
      this.storage[si] = type;
      if (this._isOpen) this.refreshSlot('storage', si);
      return true;
    }
    return false;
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
      this.handleSlotClick(kind, index);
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

  private handleSlotClick(kind: 'storage' | 'hotbar', idx: number): void {
    const data    = kind === 'storage' ? this.storage : this.hotbarData;
    const current = data[idx];

    if (this.cursor === null) {
      if (current === null) return; // both empty
      this.cursor = current;
      data[idx]   = null;
    } else if (current === null) {
      data[idx]   = this.cursor;
      this.cursor = null;
    } else {
      // swap
      data[idx]   = this.cursor;
      this.cursor = current;
    }

    this.refreshSlot(kind, idx);
    this.refreshCursor();
    if (kind === 'hotbar') this.onHotbarChange?.();
  }

  private handleSlotRightClick(kind: 'storage' | 'hotbar', idx: number): void {
    // No stacks → right-click = left-click
    this.handleSlotClick(kind, idx);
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

  /** Put the held item back in the first free storage slot (or lose it). */
  private returnCursorToStorage(): void {
    if (this.cursor === null) return;
    const idx = this.storage.findIndex(s => s === null);
    if (idx !== -1) {
      this.storage[idx] = this.cursor;
      this.refreshSlot('storage', idx);
    }
    this.cursor = null;
    this.refreshCursor();
  }

  // ── Tooltip ──────────────────────────────────────────────────────────────────

  private showTooltip(kind: 'storage' | 'hotbar', idx: number, e: MouseEvent): void {
    const type = kind === 'storage' ? this.storage[idx] : this.hotbarData[idx];
    if (type === null) { this.hideTooltip(); return; }
    const def = blockDef(type);
    if (!def) { this.hideTooltip(); return; }
    this.tooltipEl.textContent = def.name;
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
    this.refreshCursor();
    this.syncActiveOutline();
  }

  private refreshSlot(kind: 'storage' | 'hotbar', idx: number): void {
    const el   = kind === 'storage' ? this.storageEls[idx] : this.hotbarEls[idx];
    const type = kind === 'storage' ? this.storage[idx]    : this.hotbarData[idx];

    el.innerHTML = '';

    if (type === null) return;
    const def = blockDef(type);
    if (!def) return;

    const icon = document.createElement('div');
    icon.className = 'inv-item-icon';
    icon.style.setProperty('--c', def.color);
    el.appendChild(icon);
  }

  refreshCursor(): void {
    if (this.cursor === null) {
      this.cursorEl.style.display = 'none';
      return;
    }
    const def = blockDef(this.cursor);
    if (!def) { this.cursorEl.style.display = 'none'; return; }
    this.cursorEl.style.display = 'block';
    this.cursorEl.innerHTML = '';
    const icon = document.createElement('div');
    icon.className = 'inv-item-icon';
    icon.style.setProperty('--c', def.color);
    this.cursorEl.appendChild(icon);
  }

  syncActiveOutline(): void {
    this.hotbarEls.forEach((el, i) =>
      el.classList.toggle('inv-slot--active', i === this.activeSlot));
  }

  // ── 3D Player Preview ─────────────────────────────────────────────────────

  private setupPlayerCanvas(): void {
    const canvas = document.getElementById('inv-player-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;

    const W = 120, H = 158;
    this.playerRenderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.playerRenderer.setSize(W, H, false); // false = don't override CSS size
    this.playerRenderer.setClearColor(0x000000, 0);

    this.playerScene  = new THREE.Scene();
    this.playerCamera = new THREE.PerspectiveCamera(38, W / H, 0.1, 200);
    this.playerCamera.position.set(0, 5, 52);
    this.playerCamera.lookAt(0, 5, 0);

    // Lighting: main sun from front-right + soft fill from left + ambient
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
    // Eyes on front face (z=4)
    head.add(part(2,   1.5, 0.15, 0xFFFFFF, -1.5, -0.3, 4.08)); // white L
    head.add(part(2,   1.5, 0.15, 0xFFFFFF,  1.5, -0.3, 4.08)); // white R
    head.add(part(1.5, 1,   0.2,  0x4444DD, -1.5, -0.3, 4.18)); // pupil L
    head.add(part(1.5, 1,   0.2,  0x4444DD,  1.5, -0.3, 4.18)); // pupil R
    // Nose / mouth
    head.add(part(2,   0.8, 0.15, 0xD4905A,  0,   -1.2, 4.08)); // nose shadow
    head.add(part(1.2, 0.6, 0.15, 0x7A3820, -1.1, -2.5, 4.08)); // mouth L
    head.add(part(1.2, 0.6, 0.15, 0x7A3820,  1.1, -2.5, 4.08)); // mouth R
    head.position.set(0, 18, 0);
    group.add(head);

    // ── Body ────────────────────────────────────────────────────────────────
    group.add(part(8, 8,   4,   0x406CB0,  0,  8   )); // torso upper (shirt)
    group.add(part(8, 4,   4,   0x2A4A80,  0,  2   )); // torso lower (darker)
    group.add(part(8, 1.5, 4.1, 0x5A3A1A,  0,  0   )); // belt

    // ── Arms (pivot at shoulder = top of arm group) ──────────────────────
    const armL = new THREE.Group();
    armL.add(part(4, 10, 4,   0x406CB0, 0, -5    )); // sleeve
    armL.add(part(4,  2, 4,   0xF5C07A, 0, -10.5 )); // hand skin
    armL.position.set(-6, 12, 0); // shoulder
    group.add(armL);

    const armR = new THREE.Group();
    armR.add(part(4, 10, 4,   0x406CB0, 0, -5    )); // sleeve
    armR.add(part(4,  2, 4,   0xF5C07A, 0, -10.5 )); // hand skin
    armR.position.set(6, 12, 0); // shoulder
    group.add(armR);

    // ── Legs (pivot at hip = top of leg group) ───────────────────────────
    const legL = new THREE.Group();
    legL.add(part(4, 10, 4,   0x2A4090, 0, -5   )); // pants
    legL.add(part(4,  2, 4.2, 0x7B5030, 0, -10.5)); // boot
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
        // Slow Y rotation
        this.playerGroup.rotation.y = Math.sin(this.playerTime * 0.5) * 0.6 + 0.3;
      }
      // Arm swing (idle breathing-style)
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

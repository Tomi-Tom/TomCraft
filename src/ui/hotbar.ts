import { BlockType } from '../engine/chunk';

// ─── Slot definitions ─────────────────────────────────────────────────────────

interface HotbarSlot {
  type:  BlockType;
  name:  string;
  color: string; // CSS colour shown in the preview square
}

const SLOTS: HotbarSlot[] = [
  { type: BlockType.GRASS,        name: 'Herbe',        color: '#5a8a42' },
  { type: BlockType.DIRT,         name: 'Terre',        color: '#7a5c3c' },
  { type: BlockType.STONE,        name: 'Pierre',       color: '#888888' },
  { type: BlockType.COBBLESTONE,  name: 'Pavés',        color: '#6a6a6a' },
  { type: BlockType.SAND,         name: 'Sable',        color: '#d4c068' },
  { type: BlockType.WOOD,         name: 'Bois',         color: '#8b5a2b' },
  { type: BlockType.LEAVES,       name: 'Feuilles',     color: '#3d7a1e' },
  { type: BlockType.SNOW_GRASS,   name: 'Herbe enneigée', color: '#c8cce0' },
  { type: BlockType.GRAVEL,       name: 'Gravier',      color: '#787060' },
];

// ─── Hotbar ───────────────────────────────────────────────────────────────────

export class Hotbar {
  private active       = 0;
  private tooltipTimer = 0;

  private readonly slotEls:   HTMLElement[];
  private readonly tooltipEl: HTMLElement;

  constructor() {
    const bar      = document.getElementById('hotbar')!;
    this.slotEls   = Array.from(bar.querySelectorAll<HTMLElement>('.hb-slot'));
    this.tooltipEl = document.getElementById('block-name') as HTMLElement;

    // Populate colour previews from SLOTS (overrides any hardcoded HTML colours).
    for (let i = 0; i < this.slotEls.length && i < SLOTS.length; i++) {
      const preview = this.slotEls[i].querySelector<HTMLElement>('.block-preview');
      if (preview) {
        preview.style.background  = SLOTS[i].color || '';
        preview.style.visibility  = SLOTS[i].color ? 'visible' : 'hidden';
      }
    }

    this.renderActive();
    this.bindKeys();
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  /** BlockType of the currently selected slot. */
  get selectedBlock(): BlockType {
    return SLOTS[this.active]?.type ?? BlockType.AIR;
  }

  /**
   * Selects the first hotbar slot that matches `type` (middle-click pick block).
   * Does nothing if the type isn't in the hotbar.
   */
  selectByType(type: BlockType): void {
    const idx = SLOTS.findIndex(s => s.type === type);
    if (idx !== -1) this.select(idx);
  }

  /** Call once per frame with the elapsed time (seconds). */
  tick(dt: number): void {
    if (this.tooltipTimer > 0) {
      this.tooltipTimer = Math.max(0, this.tooltipTimer - dt);
      if (this.tooltipTimer === 0) this.tooltipEl.classList.add('hidden');
    }
  }

  // ── Private ────────────────────────────────────────────────────────────────

  private select(index: number): void {
    this.active = ((index % 9) + 9) % 9;
    this.renderActive();
    this.showTooltip();
  }

  private renderActive(): void {
    this.slotEls.forEach((el, i) => el.classList.toggle('active', i === this.active));
  }

  private showTooltip(): void {
    const name = SLOTS[this.active]?.name;
    if (!name) {
      this.tooltipEl.classList.add('hidden');
      return;
    }
    this.tooltipEl.textContent = name;
    this.tooltipEl.classList.remove('hidden');
    this.tooltipTimer = 2.0;
  }

  private bindKeys(): void {
    window.addEventListener('keydown', (e) => {
      const n = parseInt(e.code.replace('Digit', ''), 10);
      if (n >= 1 && n <= 9) this.select(n - 1);
    });

    window.addEventListener('wheel', (e) => {
      this.select(this.active + (e.deltaY > 0 ? 1 : -1));
    }, { passive: true });
  }
}

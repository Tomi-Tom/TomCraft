import { BlockType } from '../engine/chunk';
import { blockDef, type Inventory } from './inventory';

// ─── Hotbar ───────────────────────────────────────────────────────────────────
// Renders the HUD hotbar from Inventory state.
// All item data is owned by Inventory; Hotbar is a pure display component.

export class Hotbar {
  private readonly slotEls:   HTMLElement[];
  private readonly tooltipEl: HTMLElement;
  private tooltipTimer = 0;
  private lastActive   = -1;

  constructor(private readonly inventory: Inventory) {
    const bar      = document.getElementById('hotbar')!;
    this.slotEls   = Array.from(bar.querySelectorAll<HTMLElement>('.hb-slot'));
    this.tooltipEl = document.getElementById('block-name')!;

    // Re-render whenever inventory changes hotbar slots
    inventory.onHotbarChange = () => {
      this.render();
      inventory.syncActiveOutline();
    };

    this.render();
    this.bindKeys();
  }

  // ── Public API ───────────────────────────────────────────────────────────────

  get selectedBlock(): BlockType { return this.inventory.selectedBlock; }

  selectByType(type: BlockType): void { this.inventory.selectByType(type); }

  tick(dt: number): void {
    if (this.tooltipTimer > 0) {
      this.tooltipTimer = Math.max(0, this.tooltipTimer - dt);
      if (this.tooltipTimer === 0) this.tooltipEl.classList.add('hidden');
    }

    const active = this.inventory.activeHotbarIndex;
    if (active !== this.lastActive) {
      this.lastActive = active;
      this.showTooltip();
    }
  }

  render(): void {
    const slots  = this.inventory.getHotbarSlots();
    const active = this.inventory.activeHotbarIndex;

    this.slotEls.forEach((el, i) => {
      el.classList.toggle('active', i === active);

      const preview = el.querySelector<HTMLElement>('.block-preview');
      if (!preview) return;

      const type = slots[i];
      if (type == null) {
        preview.style.background = '';
        preview.style.visibility = 'hidden';
      } else {
        const def = blockDef(type);
        preview.style.background = def?.color ?? '';
        preview.style.visibility = def ? 'visible' : 'hidden';
      }
    });
  }

  // ── Private ──────────────────────────────────────────────────────────────────

  private showTooltip(): void {
    const def = blockDef(this.inventory.selectedBlock);
    if (!def?.name) { this.tooltipEl.classList.add('hidden'); return; }
    this.tooltipEl.textContent = def.name;
    this.tooltipEl.classList.remove('hidden');
    this.tooltipTimer = 2.0;
  }

  private bindKeys(): void {
    window.addEventListener('keydown', e => {
      if (this.inventory.isOpen) return;
      const n = parseInt(e.code.replace('Digit', ''), 10);
      if (n >= 1 && n <= 9) this.inventory.selectHotbarSlot(n - 1);
    });

    window.addEventListener('wheel', e => {
      if (this.inventory.isOpen) return;
      this.inventory.scrollHotbar(e.deltaY > 0 ? 1 : -1);
    }, { passive: true });
  }
}

/**
 * @file hotbar.ts
 * @description Hotbar HUD: 9-slot rendering, wheel selection, item tooltips and durability bars
 * @author Tomi-Tom
 */

// ─── Hotbar — 9-slot HUD display, selection, tooltips ────────────────────────

import { BlockType } from '../world/block/blockType';
import type { EcsWorld } from '../core/ecs/world';
import { queryEntities } from '../core/ecs/query';
import { playerTags } from '../gameplay/components/playerTag';
import { inventories, type Inventory } from '../gameplay/components/inventory';
import { inputState } from '../gameplay/components/inputState';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';
import { BLOCK_NAMES as ALL_NAMES } from './blockNames';
import { appendDurabilityBar } from './durabilityBar';
import { showItemTooltip, hideItemTooltip } from './itemTooltip';
import { createDisposer, type Disposable } from './utils/disposable';

const BLOCK_NAMES: Partial<Record<number, string>> = {
  ...ALL_NAMES,
  [BlockType.GRASS]: 'Herbe',
  [BlockType.DIRT]: 'Terre',
  [BlockType.STONE]: 'Pierre',
  [BlockType.SAND]: 'Sable',
  [BlockType.COBBLESTONE]: 'Pav\u00e9s',
  [BlockType.WOOD_OAK]: 'Bois de ch\u00eane',
  [BlockType.PLANKS_OAK]: 'Planches',
  [BlockType.CRAFTING_TABLE]: '\u00c9tabli',
};

export class HotbarUI {
  private readonly slotEls: HTMLElement[];
  private readonly tooltipEl: HTMLElement | null;
  private readonly selectorEl: HTMLElement | null;
  private tooltipTimer = 0;
  private lastActive = -1;
  private lastInv: Inventory | undefined;
  private readonly disposer: Disposable = createDisposer();

  constructor() {
    const bar = document.getElementById('hotbar');
    this.slotEls = bar ? Array.from(bar.querySelectorAll<HTMLElement>('.hb-slot')) : [];
    this.tooltipEl = document.getElementById('block-name');
    this.selectorEl = document.getElementById('hb-selector');
    this.bindKeys();
    this.bindSlotHover();
  }

  /**
   * Forget what the previous session had on screen, so the next one repaints
   * from scratch instead of diffing against a stale inventory.
   *
   * Deliberately not a dispose: the listeners are bound once for the whole page
   * and createDisposer() locks itself once disposed, so releasing them here
   * would leave session two with a hotbar that ignores the mouse wheel.
   */
  reset(): void {
    this.lastInv = undefined;
    this.lastActive = -1;
    this.tooltipTimer = 0;
  }

  update(dt: number, ecs: EcsWorld): void {
    const inv = this.getPlayerInventory(ecs);
    if (!inv) return;
    this.lastInv = inv;

    const active = inputState.hotbarSlot;
    this.renderSlots(inv, active);
    this.updateTooltip(dt, active, inv);
  }

  getSelectedBlock(ecs: EcsWorld): BlockType {
    const inv = this.getPlayerInventory(ecs);
    if (!inv) return BlockType.AIR;
    const slot = inv.slots[27 + inputState.hotbarSlot];
    return (slot?.type ?? BlockType.AIR) as BlockType;
  }

  private renderSlots(inv: Inventory, active: number): void {
    const HOTBAR_OFF = 27;
    if (this.selectorEl) {
      this.selectorEl.style.transform = `translateX(${active * 46}px)`;
    }
    for (let i = 0; i < Math.min(9, this.slotEls.length); i++) {
      const el = this.slotEls[i];
      el.classList.toggle('active', i === active);
      const preview = el.querySelector<HTMLElement>('.block-preview');
      if (!preview) continue;
      const slot = inv.slots[HOTBAR_OFF + i];
      if (!slot) {
        preview.style.visibility = 'hidden';
        preview.innerHTML = '';
      } else {
        preview.style.visibility = 'visible';
        this.renderSlotContent(preview, slot.type, slot.count);
        appendDurabilityBar(preview, slot);
      }
    }
  }

  private renderSlotContent(el: HTMLElement, blockType: number, count: number): void {
    el.innerHTML = '';
    const atlas = getAtlasCanvas();
    if (atlas) {
      const img = document.createElement('img');
      img.src = getItemIconDataUrl(blockType, atlas);
      img.style.cssText = 'width:100%;height:100%;image-rendering:pixelated;';
      el.appendChild(img);
    } else {
      const swatch = document.createElement('div');
      swatch.style.cssText = 'width:100%;height:100%;background:#888;border-radius:2px;';
      el.appendChild(swatch);
    }
    if (count > 1) {
      const badge = document.createElement('span');
      badge.className = 'hb-count';
      badge.textContent = String(count);
      el.appendChild(badge);
    }
  }

  private updateTooltip(dt: number, active: number, inv: Inventory): void {
    if (this.tooltipTimer > 0) {
      this.tooltipTimer = Math.max(0, this.tooltipTimer - dt);
      if (this.tooltipTimer === 0 && this.tooltipEl) {
        this.tooltipEl.classList.add('hidden');
      }
    }
    if (active !== this.lastActive) {
      this.lastActive = active;
      this.showTooltip(inv);
    }
  }

  private showTooltip(inv: Inventory): void {
    if (!this.tooltipEl) return;
    const slot = inv.slots[27 + inputState.hotbarSlot];
    const name = slot ? BLOCK_NAMES[slot.type] : null;
    if (!name) {
      this.tooltipEl.classList.add('hidden');
      return;
    }
    this.tooltipEl.textContent = name;
    this.tooltipEl.classList.remove('hidden');
    this.tooltipTimer = 2.0;
  }

  private getPlayerInventory(_ecs: EcsWorld): Inventory | undefined {
    const players = queryEntities([playerTags, inventories]);
    if (players.length === 0) return undefined;
    return inventories.get(players[0]);
  }

  private bindSlotHover(): void {
    const HOTBAR_OFF = 27;
    this.slotEls.forEach((el, i) => {
      this.disposer.listen(el, 'mouseenter', () => {
        const inv = this.lastInv;
        const slot = inv?.slots[HOTBAR_OFF + i];
        if (!slot || !inv) return;
        let total = 0;
        for (const s of inv.slots) {
          if (s?.type === slot.type) total += s.count;
        }
        showItemTooltip(slot.type, slot.count, undefined, undefined, total);
      });
      this.disposer.listen(el, 'mouseleave', () => hideItemTooltip());
    });
  }

  private bindKeys(): void {
    this.disposer.listen(
      window,
      'wheel',
      (ev) => {
        const e = ev as WheelEvent;
        const d = e.deltaY > 0 ? 1 : -1;
        inputState.hotbarSlot = (((inputState.hotbarSlot + d) % 9) + 9) % 9;
      },
      { passive: true },
    );
  }
}

/**
 * Unified inventory-slot DOM helper — Phase 2.9.1 foundation.
 *
 * Today four parallel implementations exist:
 *   - slotRenderer.renderSlot
 *   - inventorySlotBuilder.buildSlotElement
 *   - craftingTableBuilder.mkSlot
 *   - furnaceHelpers.mkInvSlot
 *
 * Each invents its own click + right-click + image rendering. createSlot
 * here gives every panel one shared API; existing builders can migrate
 * incrementally by delegating to it.
 *
 * @author Tomi-Tom
 */

import { getItemIconDataUrl } from '../itemIcons';
import { getAtlasCanvas } from '../../render/textureAtlas';
import type { Disposable } from '../utils/disposable';

export interface SlotData {
  /** BlockType id (or 0 for empty). */
  type: number;
  count: number;
  /** Current durability remaining, if the item has a durability bar. */
  durability?: number;
  maxDurability?: number;
}

export interface SlotConfig {
  /** Logical container kind — drives the CSS class hook (`.inv-slot--${kind}`). */
  kind: 'inv' | 'hotbar' | 'craft' | 'output' | 'fuel' | 'armor' | 'enchant';
  /** Optional 0-based index inside its grid (for click handlers). */
  index?: number;
  /** Latest slot snapshot to render. Pass null/undefined for empty. */
  data: SlotData | null | undefined;
  onLeftClick?: (ev: MouseEvent) => void;
  onRightClick?: (ev: MouseEvent) => void;
  onShiftClick?: (ev: MouseEvent) => void;
  onMouseEnter?: (ev: MouseEvent) => void;
  onMouseLeave?: (ev: MouseEvent) => void;
  /** Optional disposer — listeners are auto-detached on dispose(). */
  disposer?: Disposable;
}

/** Build a slot DOM element. The caller appends it where needed. */
export function createSlot(cfg: SlotConfig): HTMLElement {
  const el = document.createElement('div');
  el.className = `inv-slot inv-slot--${cfg.kind}`;
  if (cfg.index !== undefined) el.dataset['slotIndex'] = String(cfg.index);
  el.dataset['slotKind'] = cfg.kind;
  refreshSlot(el, cfg.data);
  attachSlotHandlers(el, cfg);
  return el;
}

/** Update the visual contents of an existing slot in-place. */
export function refreshSlot(el: HTMLElement, data: SlotData | null | undefined): void {
  el.innerHTML = '';
  if (!data || !data.type || data.count <= 0) return;
  const img = document.createElement('img');
  const atlas = getAtlasCanvas();
  img.src = atlas ? getItemIconDataUrl(data.type, atlas) : '';
  img.style.cssText = 'width:85%;height:85%;object-fit:contain;pointer-events:none;';
  img.draggable = false;
  el.appendChild(img);
  if (data.count > 1) {
    const c = document.createElement('span');
    c.className = 'inv-slot-count';
    c.textContent = String(data.count);
    el.appendChild(c);
  }
  if (data.durability !== undefined && data.maxDurability && data.durability < data.maxDurability) {
    const bar = document.createElement('div');
    bar.className = 'inv-slot-durability';
    const pct = (data.durability / data.maxDurability) * 100;
    bar.style.cssText = `position:absolute;bottom:1px;left:5%;width:${pct}%;height:3px;background:${
      pct > 50 ? '#4caf50' : pct > 25 ? '#ffeb3b' : '#f44336'
    };`;
    el.appendChild(bar);
  }
}

function attachSlotHandlers(el: HTMLElement, cfg: SlotConfig): void {
  const listen = (
    type: keyof HTMLElementEventMap,
    handler: (e: Event) => void,
    opts?: AddEventListenerOptions,
  ): void => {
    el.addEventListener(type, handler, opts);
    cfg.disposer?.add(() => el.removeEventListener(type, handler, opts));
  };

  if (cfg.onLeftClick || cfg.onShiftClick) {
    listen('click', (ev) => {
      const e = ev as MouseEvent;
      if (e.shiftKey && cfg.onShiftClick) cfg.onShiftClick(e);
      else cfg.onLeftClick?.(e);
    });
  }
  if (cfg.onRightClick) {
    listen('contextmenu', (ev) => {
      ev.preventDefault();
      cfg.onRightClick?.(ev as MouseEvent);
    });
  }
  if (cfg.onMouseEnter) listen('mouseenter', (ev) => cfg.onMouseEnter?.(ev as MouseEvent));
  if (cfg.onMouseLeave) listen('mouseleave', (ev) => cfg.onMouseLeave?.(ev as MouseEvent));
}

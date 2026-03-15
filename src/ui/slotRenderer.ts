// ─── Shared slot rendering and inventory helpers ─────────────────────────────
import type { Inventory, InventorySlot } from '../gameplay/components/inventory';
import { getItemIconDataUrl } from './itemIcons';
import { getAtlasCanvas } from '../render/textureAtlas';

const STORAGE_START = 0;
const STORAGE_COUNT = 27;
const HOTBAR_START = 27;
const HOTBAR_COUNT = 9;

export function renderSlot(el: HTMLElement | null, slot: InventorySlot | null): void {
  if (!el) return;
  el.innerHTML = '';
  if (!slot) return;
  const atlas = getAtlasCanvas();
  if (atlas) {
    const img = document.createElement('img');
    img.src = getItemIconDataUrl(slot.type, atlas);
    img.style.cssText =
      'width:80%;height:80%;margin:10%;image-rendering:pixelated;pointer-events:none;';
    el.appendChild(img);
  }
  if (slot.count > 1) {
    const b = document.createElement('span');
    b.className = 'inv-count';
    b.textContent = String(slot.count);
    el.appendChild(b);
  }
}

export function addToInv(inv: Inventory, type: number, count: number): void {
  let rem = count;
  const ranges = [
    [HOTBAR_START, HOTBAR_START + HOTBAR_COUNT],
    [STORAGE_START, STORAGE_START + STORAGE_COUNT],
  ];
  for (const [s, e] of ranges) {
    for (let i = s; i < e && rem > 0; i++) {
      const sl = inv.slots[i];
      if (sl && sl.type === type && sl.count < 64) {
        const a = Math.min(rem, 64 - sl.count);
        sl.count += a;
        rem -= a;
      }
    }
  }
  for (const [s, e] of ranges) {
    for (let i = s; i < e && rem > 0; i++) {
      if (!inv.slots[i]) {
        inv.slots[i] = { type, count: Math.min(rem, 64) };
        rem -= Math.min(rem, 64);
      }
    }
  }
}

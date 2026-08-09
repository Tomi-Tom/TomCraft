/**
 * @file furnaceHelpers.ts
 * @description Furnace slot wiring plus fuel/cook progress bar refresh helpers
 * @author Tomi-Tom
 */

import type { Inventory, InventorySlot } from '../gameplay/components/inventory.js';
import type { FurnaceData } from '../world/block/tileEntity.js';
import {
  renderSlot,
  swapOrMerge,
  rightClickSlot,
  returnCursor,
  renderCursor,
} from './slotRenderer.js';
import { mkSlot, buildSlotSection } from './craftingTableBuilder.js';
import { getSmeltingRecipe } from '../gameplay/crafting/smeltingRecipes.js';

const S0 = 0;
const SC = 27;
const H0 = 27;
const HC = 9;

export interface FurnaceElements {
  inputEl: HTMLElement | null;
  fuelEl: HTMLElement | null;
  outputEl: HTMLElement | null;
  stEls: HTMLElement[];
  hbEls: HTMLElement[];
  cursorEl: HTMLElement;
}

export function buildFurnaceSlots(
  els: FurnaceElements,
  onSlotClick: (which: 'input' | 'fuel') => void,
  onSlotRight: (which: 'input' | 'fuel') => void,
  onOutputClick: (e: MouseEvent) => void,
  onInvClick: (e: MouseEvent, si: number) => void,
  onInvRight: (si: number) => void,
  getInv: () => Inventory | undefined,
  tipEl: HTMLElement | null,
): void {
  els.inputEl = document.getElementById('furnace-input');
  els.fuelEl = document.getElementById('furnace-fuel');
  els.outputEl = document.getElementById('furnace-output');
  addSlotListeners(
    els.inputEl,
    () => onSlotClick('input'),
    () => onSlotRight('input'),
  );
  addSlotListeners(
    els.fuelEl,
    () => onSlotClick('fuel'),
    () => onSlotRight('fuel'),
  );
  els.outputEl?.addEventListener('click', (e) => {
    e.stopPropagation();
    onOutputClick(e);
  });
  buildSlotSection('furnace-inv-storage', els.stEls, S0, SC, (si) =>
    mkInvSlot(si, onInvClick, onInvRight, getInv, tipEl),
  );
  buildSlotSection('furnace-inv-hotbar', els.hbEls, H0, HC, (si) =>
    mkInvSlot(si, onInvClick, onInvRight, getInv, tipEl),
  );
}

function addSlotListeners(el: HTMLElement | null, onClick: () => void, onRight: () => void): void {
  el?.addEventListener('click', (e) => {
    e.stopPropagation();
    onClick();
  });
  el?.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onRight();
  });
}

function mkInvSlot(
  si: number,
  onInvClick: (e: MouseEvent, si: number) => void,
  onInvRight: (si: number) => void,
  getInv: () => Inventory | undefined,
  tipEl: HTMLElement | null,
): HTMLElement {
  return mkSlot(
    (e) => {
      e.stopPropagation();
      onInvClick(e, si);
    },
    (e) => {
      e.preventDefault();
      e.stopPropagation();
      onInvRight(si);
    },
    () => getInv()?.slots[si] ?? null,
    tipEl,
  );
}

export function refreshFurnaceUI(
  els: FurnaceElements,
  f: FurnaceData | undefined,
  inv: Inventory | undefined,
  cursor: InventorySlot | null,
): void {
  renderSlot(els.inputEl, f?.input ?? null);
  renderSlot(els.fuelEl, f?.fuel ?? null);
  renderSlot(els.outputEl, f?.output ?? null);
  updateBars(f);
  for (let i = 0; i < SC; i++) renderSlot(els.stEls[i], inv?.slots[S0 + i] ?? null);
  for (let i = 0; i < HC; i++) renderSlot(els.hbEls[i], inv?.slots[H0 + i] ?? null);
  renderCursor(els.cursorEl, cursor);
}

function setBar(el: HTMLElement | null, pct: number): void {
  if (el) el.style.setProperty('--bar-width', `${Math.min(100, pct)}%`);
}

function updateBars(f: FurnaceData | undefined): void {
  const fuelBar = document.getElementById('furnace-fuel-bar');
  const cookBar = document.getElementById('furnace-cook-bar');
  if (!f) {
    setBar(fuelBar, 0);
    setBar(cookBar, 0);
    return;
  }
  const fuelPct = f.maxFuelTime > 0 ? (f.fuelTime / f.maxFuelTime) * 100 : 0;
  const recipe = f.input ? getSmeltingRecipe(f.input.type) : undefined;
  const cookPct = recipe ? (f.cookTime / recipe.cookTime) * 100 : 0;
  setBar(fuelBar, fuelPct);
  setBar(cookBar, cookPct);
  cookBar?.classList.toggle('furnace-bar--glow', cookPct > 0);
}

export { swapOrMerge, rightClickSlot, returnCursor };

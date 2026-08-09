/**
 * @file pauseMenu.ts
 * @description Escape/E key handlers closing open panels and toggling pause or inventory
 * @author Tomi-Tom
 */

// ─── PauseMenu — escape key toggle, resume/settings/quit ─────────────────────

import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
import type { ChestUI } from './chestUI';
import type { FurnaceUI } from './furnaceUI';
import type { EnchantUI } from './enchantUI';
import type { TradeUI } from './tradeUI';
import { createDisposer, type Disposable } from './utils/disposable';

let disposer: Disposable | null = null;

interface Closeable {
  isOpen: boolean;
  close(): void;
  closeForPause(): void;
}

export interface PauseMenuDeps {
  menu: Menu;
  inventory: InventoryUI;
  craftingTable: CraftingTableUI;
  chest: ChestUI;
  furnace: FurnaceUI;
  enchant: EnchantUI;
  trade: TradeUI;
  onPointerLock: () => void;
  onPause?: () => void;
}

function closeablePanels(d: PauseMenuDeps): Closeable[] {
  return [d.trade, d.enchant, d.furnace, d.chest, d.craftingTable, d.inventory];
}

function getDisposer(): Disposable {
  if (!disposer) disposer = createDisposer();
  return disposer;
}

export function setupPauseMenu(deps: PauseMenuDeps): void {
  const panels = closeablePanels(deps);
  getDisposer().listen(document, 'keydown', (ev) => {
    const e = ev as KeyboardEvent;
    if (e.code !== 'Escape') return;
    for (const panel of panels) {
      if (panel.isOpen) {
        panel.closeForPause();
        deps.onPause?.();
        deps.menu.showPause();
        return;
      }
    }
  });
}

function tryCloseOpenPanel(panels: Closeable[]): boolean {
  for (const panel of panels) {
    if (panel.isOpen) {
      panel.close();
      return true;
    }
  }
  return false;
}

export function setupInventoryKey(deps: PauseMenuDeps): void {
  const panels = closeablePanels(deps);
  getDisposer().listen(document, 'keydown', (ev) => {
    const e = ev as KeyboardEvent;
    if (e.code !== 'KeyE' || !deps.menu.isPlaying()) return;
    if (tryCloseOpenPanel(panels)) return;
    if (document.pointerLockElement) {
      document.exitPointerLock();
      deps.inventory.open();
    }
  });
}

/** Detach the document-level keydown listeners. Call on world exit. */
export function disposePauseMenu(): void {
  disposer?.dispose();
  disposer = null;
}

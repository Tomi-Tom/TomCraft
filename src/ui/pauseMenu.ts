// ─── PauseMenu — escape key toggle, resume/settings/quit ─────────────────────

import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';

export interface PauseMenuDeps {
  menu: Menu;
  inventory: InventoryUI;
  craftingTable: CraftingTableUI;
  onPointerLock: () => void;
  onPause?: () => void;
}

export function setupPauseMenu(deps: PauseMenuDeps): void {
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;

    if (deps.craftingTable.isOpen) {
      deps.craftingTable.closeForPause();
      deps.onPause?.();
      deps.menu.showPause();
      return;
    }

    if (deps.inventory.isOpen) {
      deps.inventory.closeForPause();
      deps.onPause?.();
      deps.menu.showPause();
      return;
    }
  });
}

export function setupInventoryKey(deps: PauseMenuDeps): void {
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyE' || !deps.menu.isPlaying()) return;

    if (deps.craftingTable.isOpen) {
      deps.craftingTable.close();
      return;
    }
    if (deps.inventory.isOpen) {
      deps.inventory.close();
      return;
    }
    if (document.pointerLockElement) {
      document.exitPointerLock();
      deps.inventory.open();
    }
  });
}

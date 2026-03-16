// ─── PauseMenu — escape key toggle, resume/settings/quit ─────────────────────

import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
import type { ChestUI } from './chestUI';
import type { FurnaceUI } from './furnaceUI';
import type { EnchantUI } from './enchantUI';

export interface PauseMenuDeps {
  menu: Menu;
  inventory: InventoryUI;
  craftingTable: CraftingTableUI;
  chest: ChestUI;
  furnace: FurnaceUI;
  enchant: EnchantUI;
  onPointerLock: () => void;
  onPause?: () => void;
}

export function setupPauseMenu(deps: PauseMenuDeps): void {
  const panels = [
    deps.enchant,
    deps.furnace,
    deps.chest,
    deps.craftingTable,
    deps.inventory,
  ] as const;
  document.addEventListener('keydown', (e) => {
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

export function setupInventoryKey(deps: PauseMenuDeps): void {
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyE' || !deps.menu.isPlaying()) return;

    if (deps.enchant.isOpen) {
      deps.enchant.close();
      return;
    }
    if (deps.furnace.isOpen) {
      deps.furnace.close();
      return;
    }
    if (deps.chest.isOpen) {
      deps.chest.close();
      return;
    }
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

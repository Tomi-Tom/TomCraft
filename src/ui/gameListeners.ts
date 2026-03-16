/** Game event listeners and pointer-lock handling. */

import type { Game } from '../game';
import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
import type { ChestUI } from './chestUI';
import type { FurnaceUI } from './furnaceUI';
import type { EnchantUI } from './enchantUI';
import { setupPauseMenu, setupInventoryKey } from './pauseMenu';
import {
  showDeathScreen,
  hideDeathScreen,
  bindDeathScreen,
  isDeathScreenOpen,
} from './deathScreen';
import { playerTags } from '../gameplay/components/playerTag';

function isPlayerEntity(entity: number): boolean {
  return playerTags.has(entity);
}

function anyUIOpen(
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  enchant: EnchantUI,
): boolean {
  return inv.isOpen || craft.isOpen || chest.isOpen || furnace.isOpen || enchant.isOpen;
}

function setupPointerLock(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  enchant: EnchantUI,
  game: Game,
): void {
  document.addEventListener('pointerlockchange', () => {
    if (
      !document.pointerLockElement &&
      menu.isPlaying() &&
      !anyUIOpen(inv, craft, chest, furnace, enchant) &&
      !isDeathScreenOpen()
    ) {
      game.setPaused(true);
      menu.showPause();
    }
  });
}

function setupGameEvents(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  enchant: EnchantUI,
  game: Game,
): void {
  const guard = (): boolean => !menu.isPlaying() || anyUIOpen(inv, craft, chest, furnace, enchant);
  game.events.on('OpenCraftingTable', () => {
    if (!guard()) {
      document.exitPointerLock();
      craft.open();
    }
  });
  game.events.on('OpenChest', (d: { x: number; y: number; z: number }) => {
    if (!guard()) {
      document.exitPointerLock();
      chest.open(d.x, d.y, d.z);
    }
  });
  game.events.on('OpenFurnace', (d: { x: number; y: number; z: number }) => {
    if (!guard()) {
      document.exitPointerLock();
      furnace.open(d.x, d.y, d.z);
    }
  });
  game.events.on('OpenEnchant', () => {
    if (!guard()) {
      document.exitPointerLock();
      enchant.open();
    }
  });
  game.events.on('EntityDied', (data: { entity: number }) => {
    if (!isPlayerEntity(data.entity)) return;
    game.setPaused(true);
    showDeathScreen('Un monstre vous a tué...');
  });
  setupDeathHandlers(menu, game);
}

function setupDeathHandlers(menu: Menu, game: Game): void {
  bindDeathScreen(
    () => {
      game.respawnPlayer();
      hideDeathScreen();
      game.setPaused(false);
      game.requestPointerLock();
    },
    () => {
      hideDeathScreen();
      game.setPaused(false);
      menu.showPause();
    },
  );
}

export function setupListeners(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  enchant: EnchantUI,
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  setupPointerLock(menu, inv, craft, chest, furnace, enchant, game);
  const deps = {
    menu,
    inventory: inv,
    craftingTable: craft,
    chest,
    furnace,
    enchant,
    onPointerLock: (): void => game.requestPointerLock(),
  };
  setupPauseMenu({ ...deps, onPause: (): void => game.setPaused(true) });
  setupInventoryKey(deps);
  setupGameEvents(menu, inv, craft, chest, furnace, enchant, game);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

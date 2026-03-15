/** Game event listeners and pointer-lock handling. */

import type { Game } from '../game';
import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
import type { ChestUI } from './chestUI';
import type { FurnaceUI } from './furnaceUI';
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

function setupPointerLock(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  game: Game,
): void {
  document.addEventListener('pointerlockchange', () => {
    if (
      !document.pointerLockElement &&
      menu.isPlaying() &&
      !inv.isOpen &&
      !craft.isOpen &&
      !chest.isOpen &&
      !furnace.isOpen &&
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
  game: Game,
): void {
  game.events.on('OpenCraftingTable', () => {
    if (!menu.isPlaying() || inv.isOpen || craft.isOpen || chest.isOpen || furnace.isOpen) return;
    document.exitPointerLock();
    craft.open();
  });
  game.events.on('OpenChest', (d: { x: number; y: number; z: number }) => {
    if (!menu.isPlaying() || inv.isOpen || craft.isOpen || chest.isOpen || furnace.isOpen) return;
    document.exitPointerLock();
    chest.open(d.x, d.y, d.z);
  });
  game.events.on('OpenFurnace', (d: { x: number; y: number; z: number }) => {
    if (!menu.isPlaying() || inv.isOpen || craft.isOpen || chest.isOpen || furnace.isOpen) return;
    document.exitPointerLock();
    furnace.open(d.x, d.y, d.z);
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
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  setupPointerLock(menu, inv, craft, chest, furnace, game);
  const deps = {
    menu,
    inventory: inv,
    craftingTable: craft,
    chest,
    furnace,
    onPointerLock: (): void => game.requestPointerLock(),
  };
  setupPauseMenu({ ...deps, onPause: (): void => game.setPaused(true) });
  setupInventoryKey(deps);
  setupGameEvents(menu, inv, craft, chest, furnace, game);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

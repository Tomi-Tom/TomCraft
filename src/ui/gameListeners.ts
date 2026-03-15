/** Game event listeners and pointer-lock handling. */

import type { Game } from '../game';
import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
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

function setupPointerLock(menu: Menu, inv: InventoryUI, craft: CraftingTableUI, game: Game): void {
  document.addEventListener('pointerlockchange', () => {
    if (
      !document.pointerLockElement &&
      menu.isPlaying() &&
      !inv.isOpen &&
      !craft.isOpen &&
      !isDeathScreenOpen()
    ) {
      game.setPaused(true);
      menu.showPause();
    }
  });
}

function setupGameEvents(menu: Menu, inv: InventoryUI, craft: CraftingTableUI, game: Game): void {
  game.events.on('OpenCraftingTable', () => {
    if (!menu.isPlaying() || inv.isOpen || craft.isOpen) return;
    document.exitPointerLock();
    craft.open();
  });
  game.events.on('EntityDied', (data: { entity: number }) => {
    if (!isPlayerEntity(data.entity)) return;
    game.setPaused(true);
    showDeathScreen('Un monstre vous a tué...');
  });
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
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  setupPointerLock(menu, inv, craft, game);
  const deps = {
    menu,
    inventory: inv,
    craftingTable: craft,
    onPointerLock: (): void => game.requestPointerLock(),
  };
  setupPauseMenu({ ...deps, onPause: (): void => game.setPaused(true) });
  setupInventoryKey(deps);
  setupGameEvents(menu, inv, craft, game);
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

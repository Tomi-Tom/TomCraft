/** Game event listeners and pointer-lock handling.
 *
 * @author Tomi-Tom
 */

import type { Game } from '../game';
import type { Menu } from './menu';
import type { InventoryUI } from './inventoryUI';
import type { CraftingTableUI } from './craftingTableUI';
import type { ChestUI } from './chestUI';
import type { FurnaceUI } from './furnaceUI';
import type { EnchantUI } from './enchantUI';
import type { TradeUI } from './tradeUI';
import { setupPauseMenu, setupInventoryKey, disposePauseMenu } from './pauseMenu';
import { createDisposer, type Disposable } from './utils/disposable';
import { disposeItemTooltip } from './itemTooltip';

let disposer: Disposable | null = null;
import {
  showDeathScreen,
  hideDeathScreen,
  bindDeathScreen,
  isDeathScreenOpen,
} from './deathScreen';
import { playerTags } from '../gameplay/components/playerTag';
import { villagerTags } from '../gameplay/components/villagerTag';

export interface UISet {
  inv: InventoryUI;
  craft: CraftingTableUI;
  chest: ChestUI;
  furnace: FurnaceUI;
  enchant: EnchantUI;
  trade: TradeUI;
}

function anyUIOpen(u: UISet): boolean {
  return (
    u.inv.isOpen ||
    u.craft.isOpen ||
    u.chest.isOpen ||
    u.furnace.isOpen ||
    u.enchant.isOpen ||
    u.trade.isOpen
  );
}

function setupPointerLock(menu: Menu, u: UISet, game: Game, d: Disposable): void {
  d.listen(document, 'pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying() && !anyUIOpen(u) && !isDeathScreenOpen()) {
      game.setPaused(true);
      menu.showPause();
    }
  });
}

function setupBlockUIEvents(game: Game, guard: () => boolean, u: UISet): void {
  game.events.on('OpenCraftingTable', () => {
    if (!guard()) {
      document.exitPointerLock();
      u.craft.open();
    }
  });
  game.events.on('OpenChest', (d: { x: number; y: number; z: number }) => {
    if (!guard()) {
      document.exitPointerLock();
      u.chest.open(d.x, d.y, d.z);
    }
  });
  game.events.on('OpenFurnace', (d: { x: number; y: number; z: number }) => {
    if (!guard()) {
      document.exitPointerLock();
      u.furnace.open(d.x, d.y, d.z);
    }
  });
  game.events.on('OpenEnchant', () => {
    if (!guard()) {
      document.exitPointerLock();
      u.enchant.open();
    }
  });
}

function setupTradeEvent(game: Game, guard: () => boolean, u: UISet): void {
  game.events.on('OpenVillagerTrade', (d: { entity: number }) => {
    if (guard()) return;
    const tag = villagerTags.get(d.entity);
    if (!tag || tag.profession === 'none') return;
    document.exitPointerLock();
    u.trade.open(d.entity, tag.profession, tag.level);
  });
}

function setupGameEvents(menu: Menu, u: UISet, game: Game): void {
  const guard = (): boolean => !menu.isPlaying() || anyUIOpen(u);
  setupBlockUIEvents(game, guard, u);
  setupTradeEvent(game, guard, u);
  game.events.on('EntityDied', (data: { entity: number }) => {
    if (!playerTags.has(data.entity)) return;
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

function buildDeps(menu: Menu, u: UISet, game: Game): import('./pauseMenu').PauseMenuDeps {
  return {
    menu,
    inventory: u.inv,
    craftingTable: u.craft,
    chest: u.chest,
    furnace: u.furnace,
    enchant: u.enchant,
    trade: u.trade,
    onPointerLock: (): void => game.requestPointerLock(),
  };
}

export function setupListeners(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  chest: ChestUI,
  furnace: FurnaceUI,
  enchant: EnchantUI,
  trade: TradeUI,
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  if (!disposer) disposer = createDisposer();
  const d = disposer;
  const u: UISet = { inv, craft, chest, furnace, enchant, trade };
  setupPointerLock(menu, u, game, d);
  const deps = buildDeps(menu, u, game);
  setupPauseMenu({ ...deps, onPause: (): void => game.setPaused(true) });
  setupInventoryKey(deps);
  setupGameEvents(menu, u, game);
  d.listen(document, 'contextmenu', (e) => e.preventDefault());
  d.listen(window, 'resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

/** Detach all document/window listeners installed by setupListeners
 *  (pointerlockchange, contextmenu, resize) plus the pauseMenu/itemTooltip
 *  listeners. EventBus subscriptions are cleared separately by Game.stop()
 *  via eventBus.clear(). */
export function disposeListeners(): void {
  disposer?.dispose();
  disposer = null;
  disposePauseMenu();
  disposeItemTooltip();
}

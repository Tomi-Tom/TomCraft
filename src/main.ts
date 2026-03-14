import { buildTextureAtlas } from './render/textureAtlas';
import { Game } from './game';
import { setMouseSensitivity } from './gameplay/systems/inputSystem';
import { Menu } from './ui/menu';
import { InventoryUI } from './ui/inventoryUI';
import { CraftingTableUI } from './ui/craftingTableUI';
import { setupPauseMenu, setupInventoryKey } from './ui/pauseMenu';
import {
  listWorlds,
  saveWorldMeta,
  deleteWorld,
  type WorldMeta,
} from './world/storage/worldStorage';
import { createMenuPanorama, startMenuPanorama, stopMenuPanorama } from './render/menuPanorama';

let currentWorldId = 'default';
let gameRef: Game;
let menuRef: Menu;

function applySettings(): void {
  gameRef.setFov(menuRef.getFov());
  gameRef.setRenderDist(menuRef.getRenderDist());
  setMouseSensitivity(menuRef.getSensitivity());
}

async function boot(): Promise<void> {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const cssPanorama = document.getElementById('panorama');
  if (cssPanorama) cssPanorama.style.display = 'none';
  const menuPano = createMenuPanorama(canvas);
  startMenuPanorama(menuPano);
  const atlas = await buildTextureAtlas();
  gameRef = new Game(canvas, atlas);
  const inv = new InventoryUI(() => {
    if (gameRef.isRunning) gameRef.requestPointerLock();
  });
  const craft = new CraftingTableUI(() => {
    if (gameRef.isRunning) gameRef.requestPointerLock();
  });
  menuRef = new Menu({
    async onPlay(seed: number, name: string) {
      currentWorldId = `world_${Date.now()}`;
      const meta: WorldMeta = {
        id: currentWorldId,
        name,
        seed,
        createdAt: Date.now(),
        lastPlayed: Date.now(),
      };
      await saveWorldMeta(meta);
      menuRef.setWorldInfo(meta);
      applySettings();
      stopMenuPanorama(menuPano);
      gameRef.start(seed, currentWorldId);
    },
    onContinue(seed: number) {
      applySettings();
      stopMenuPanorama(menuPano);
      gameRef.start(seed, currentWorldId);
    },
    async onDeleteWorld() {
      await deleteWorld(currentWorldId);
      menuRef.setWorldInfo(null);
    },
    onResume() {
      applySettings();
      gameRef.requestPointerLock();
    },
    onQuit() {
      gameRef.stop();
      startMenuPanorama(menuPano);
    },
  });
  menuRef.onLoadingComplete = () => gameRef.requestPointerLock();
  monitorLoading(gameRef, menuRef);
  await loadExistingWorld(menuRef);
  setupListeners(menuRef, inv, craft, gameRef, canvas);
}

function setupListeners(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying() && !inv.isOpen && !craft.isOpen)
      menu.showPause();
  });
  setupPauseMenu({
    menu,
    inventory: inv,
    craftingTable: craft,
    onPointerLock: () => game.requestPointerLock(),
  });
  setupInventoryKey({
    menu,
    inventory: inv,
    craftingTable: craft,
    onPointerLock: () => game.requestPointerLock(),
  });
  document.addEventListener('contextmenu', (e) => e.preventDefault());
  window.addEventListener('resize', () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  });
}

function monitorLoading(game: Game, menu: Menu): void {
  let loadingStartMs = 0;
  const check = (): void => {
    if (!menu.isLoading()) {
      if (game.isRunning) requestAnimationFrame(check);
      return;
    }
    if (loadingStartMs === 0) loadingStartMs = performance.now();
    const loaded = game.getLoadedChunkCount(),
      pending = game.getPendingChunkCount();
    menu.setLoadingProgress(loaded, Math.max(loaded + pending, 9));
    if (loaded >= 9 && performance.now() - loadingStartMs >= 1500 && pending === 0) {
      menu.startPlaying();
      loadingStartMs = 0;
    }
    requestAnimationFrame(check);
  };
  const origStart = game.start.bind(game);
  game.start = (seed: number, worldId: string) => {
    origStart(seed, worldId);
    loadingStartMs = 0;
    requestAnimationFrame(check);
  };
}

async function loadExistingWorld(menu: Menu): Promise<void> {
  try {
    const worlds = await listWorlds();
    if (worlds.length > 0) menu.setWorldInfo(worlds.sort((a, b) => b.lastPlayed - a.lastPlayed)[0]);
  } catch {
    /* No saved worlds */
  }
}

boot().catch(console.error);

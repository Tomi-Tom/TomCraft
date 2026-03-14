// ─── Main entry point — wires menu, game, pointer lock, UI ──────────────────

import { buildTextureAtlas } from './render/textureAtlas';
import { Game } from './game';
import { Menu } from './ui/menu';
import { InventoryUI } from './ui/inventoryUI';
import { CraftingTableUI } from './ui/craftingTableUI';
import { setupPauseMenu, setupInventoryKey } from './ui/pauseMenu';
import { listWorlds, saveWorldMeta, deleteWorld, type WorldMeta } from './world/storage/worldStorage';
import { createMenuPanorama, startMenuPanorama, stopMenuPanorama } from './render/menuPanorama';

async function boot(): Promise<void> {
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;

  // Hide CSS panorama — we use 3D now
  const cssPanorama = document.getElementById('panorama');
  if (cssPanorama) cssPanorama.style.display = 'none';

  // Start 3D menu panorama immediately
  const menuPano = createMenuPanorama(canvas);
  startMenuPanorama(menuPano);

  const atlas = await buildTextureAtlas();
  const game = new Game(canvas, atlas);

  const inventory = new InventoryUI(() => {
    if (game.isRunning) game.requestPointerLock();
  });

  const craftingTable = new CraftingTableUI(() => {
    if (game.isRunning) game.requestPointerLock();
  });

  let currentWorldId = 'default';

  const menu = new Menu({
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
      menu.setWorldInfo(meta);
      game.setFov(menu.getFov());
      stopMenuPanorama(menuPano);
      game.start(seed, currentWorldId);
    },
    onContinue(seed: number) {
      game.setFov(menu.getFov());
      stopMenuPanorama(menuPano);
      game.start(seed, currentWorldId);
    },
    async onDeleteWorld() {
      await deleteWorld(currentWorldId);
      menu.setWorldInfo(null);
    },
    onResume() {
      game.requestPointerLock();
    },
    onQuit() {
      game.stop();
      startMenuPanorama(menuPano);
    },
  });

  // Track loading progress
  menu.onLoadingComplete = () => {
    game.requestPointerLock();
  };

  monitorLoading(game, menu);
  await loadExistingWorld(menu);

  // ── Pointer lock ────────────────────────────────────────────────────────

  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying()
        && !inventory.isOpen && !craftingTable.isOpen) {
      menu.showPause();
    }
  });

  // ── Pause / inventory key handling ──────────────────────────────────────

  setupPauseMenu({ menu, inventory, craftingTable, onPointerLock: () => game.requestPointerLock() });
  setupInventoryKey({ menu, inventory, craftingTable, onPointerLock: () => game.requestPointerLock() });

  // ── Block interaction (crafting table open on right-click) ──────────────

  document.addEventListener('contextmenu', (e) => e.preventDefault());

  // ── Canvas resize ──────────────────────────────────────────────────────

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

    const loaded = game.getLoadedChunkCount();
    const pending = game.getPendingChunkCount();
    const total = Math.max(loaded + pending, 9);
    menu.setLoadingProgress(loaded, total);

    const elapsed = performance.now() - loadingStartMs;
    if (loaded >= 9 && elapsed >= 1500 && pending === 0) {
      menu.startPlaying();
      loadingStartMs = 0;
    }

    requestAnimationFrame(check);
  };

  // Start monitoring when the game starts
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
    if (worlds.length > 0) {
      const latest = worlds.sort((a, b) => b.lastPlayed - a.lastPlayed)[0];
      menu.setWorldInfo(latest);
    }
  } catch {
    // No saved worlds — that's fine
  }
}

boot().catch(console.error);

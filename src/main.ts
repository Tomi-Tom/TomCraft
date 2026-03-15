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
import { createMenuBlock, startMenuBlock, updateBlockSeed } from './render/menuBlock';
import { getSettings, loadSettings } from './ui/settingsManager';
import { initSettingsUI } from './ui/settingsUI';
import { setMasterVolume } from './audio/audioManager';

let currentWorldId = 'default';
let gameRef: Game;
let menuRef: Menu;

function applySettings(): void {
  const s = getSettings();
  gameRef.setFov(s.fov);
  gameRef.setRenderDist(s.renderDistance);
  setMouseSensitivity(s.mouseSensitivity);
  setMasterVolume(s.masterVolume / 100);
  toggleHud(s.showHud);
  toggleCrosshair(s.showCrosshair);
}

function toggleHud(visible: boolean): void {
  document.getElementById('screen-hud')?.classList.toggle('hud-hidden', !visible);
}

function toggleCrosshair(visible: boolean): void {
  const el = document.getElementById('crosshair');
  if (el) el.style.display = visible ? '' : 'none';
}

function startGame(
  menuPano: ReturnType<typeof createMenuPanorama>,
  seed: number,
  creative = false,
): void {
  applySettings();
  stopMenuPanorama(menuPano);
  gameRef.start(seed, currentWorldId, creative);
}

async function handlePlay(
  seed: number,
  name: string,
  mode: 'survival' | 'creative',
  menuPano: ReturnType<typeof createMenuPanorama>,
): Promise<void> {
  currentWorldId = `world_${Date.now()}`;
  const now = Date.now();
  const meta: WorldMeta = {
    id: currentWorldId,
    name,
    seed,
    createdAt: now,
    lastPlayed: now,
    gameMode: mode,
  };
  await saveWorldMeta(meta);
  menuRef.setWorldInfo(meta);
  startGame(menuPano, seed, mode === 'creative');
}

function createMenuCallbacks(
  menuPano: ReturnType<typeof createMenuPanorama>,
): import('./ui/menu').MenuCallbacks {
  return {
    async onPlay(seed, name, mode) {
      await handlePlay(seed, name, mode, menuPano);
    },
    onContinue(seed, mode) {
      startGame(menuPano, seed, mode === 'creative');
    },
    async onDeleteWorld() {
      await deleteWorld(currentWorldId);
      menuRef.setWorldInfo(null);
    },
    onResume() {
      applySettings();
      gameRef.setPaused(false);
      gameRef.requestPointerLock();
    },
    onQuit() {
      gameRef.stop();
      startMenuPanorama(menuPano);
    },
  };
}

function initMenuBlockPreview(): void {
  const blockCanvas = document.getElementById('create-block-canvas') as HTMLCanvasElement | null;
  if (!blockCanvas) return;
  const menuBlock = createMenuBlock(blockCanvas);
  startMenuBlock(menuBlock);
  const seedInput = document.getElementById('setting-seed') as HTMLInputElement | null;
  const seedDisplay = document.getElementById('preview-seed-display');
  if (!seedInput) return;
  let seedTimeout: ReturnType<typeof setTimeout>;
  seedInput.addEventListener('input', () => {
    clearTimeout(seedTimeout);
    seedTimeout = setTimeout(() => {
      const val = seedInput.value.trim();
      if (seedDisplay) seedDisplay.textContent = val ? `Seed : ${val}` : 'Seed : aléatoire';
      updateBlockSeed(menuBlock, val || String(Math.random()));
    }, 200);
  });
}

async function boot(): Promise<void> {
  loadSettings();
  initSettingsUI();
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const cssPanorama = document.getElementById('panorama');
  if (cssPanorama) cssPanorama.style.display = 'none';
  const menuPano = createMenuPanorama(canvas);
  startMenuPanorama(menuPano);
  initMenuBlockPreview();
  const atlas = await buildTextureAtlas();
  gameRef = new Game(canvas, atlas);
  const inv = new InventoryUI(() => {
    if (gameRef.isRunning) gameRef.requestPointerLock();
  });
  const craft = new CraftingTableUI(() => {
    if (gameRef.isRunning) gameRef.requestPointerLock();
  });
  menuRef = new Menu(createMenuCallbacks(menuPano));
  menuRef.onLoadingComplete = () => gameRef.requestPointerLock();
  monitorLoading(gameRef, menuRef);
  await loadExistingWorld(menuRef);
  setupListeners(menuRef, inv, craft, gameRef, canvas);
}

function bindPointerLock(menu: Menu, inv: InventoryUI, craft: CraftingTableUI, game: Game): void {
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && menu.isPlaying() && !inv.isOpen && !craft.isOpen) {
      game.setPaused(true);
      menu.showPause();
    }
  });
}

function setupListeners(
  menu: Menu,
  inv: InventoryUI,
  craft: CraftingTableUI,
  game: Game,
  canvas: HTMLCanvasElement,
): void {
  bindPointerLock(menu, inv, craft, game);
  const deps = {
    menu,
    inventory: inv,
    craftingTable: craft,
    onPointerLock: () => game.requestPointerLock(),
  };
  setupPauseMenu({ ...deps, onPause: () => game.setPaused(true) });
  setupInventoryKey(deps);
  game.events.on('OpenCraftingTable', () => {
    if (!menu.isPlaying() || inv.isOpen || craft.isOpen) return;
    document.exitPointerLock();
    craft.open();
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
    if (loaded >= 9 && performance.now() - loadingStartMs >= 800) {
      menu.startPlaying();
      loadingStartMs = 0;
    }
    requestAnimationFrame(check);
  };
  const origStart = game.start.bind(game);
  game.start = (seed: number, worldId: string, creative?: boolean) => {
    origStart(seed, worldId, creative);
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

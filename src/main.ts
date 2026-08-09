/**
 * @file main.ts
 * @description App bootstrap: texture atlas, menu wiring, world list, settings and game start-up
 * @author Tomi-Tom
 */

import { buildTextureAtlas } from './render/textureAtlas';
import { Game } from './game';
import { setMouseSensitivity, setInvertMouseY } from './gameplay/systems/inputSystem';
import { Menu } from './ui/menu';
import { InventoryUI } from './ui/inventoryUI';
import { CraftingTableUI } from './ui/craftingTableUI';
import { ChestUI } from './ui/chestUI';
import { FurnaceUI } from './ui/furnaceUI';
import { EnchantUI } from './ui/enchantUI';
import { TradeUI } from './ui/tradeUI';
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
import { preloadItemSprites } from './ui/itemIcons';
import { setupListeners } from './ui/gameListeners';
import { initSoundSystem } from './audio/soundSystem';
import { setMusicVolume } from './audio/ambientMusic';
import { initMultiplayer, showMultiplayerMenu } from './network/multiplayerManager';
import { showFatalError } from './ui/fatalError';
import { renderAppVersion } from './ui/appVersion';

let currentWorldId = 'default';
let gameRef: Game;
let menuRef: Menu;

function applySettings(): void {
  const s = getSettings();
  gameRef.setFov(s.fov);
  gameRef.setRenderDist(s.renderDistance);
  gameRef.setShadows(s.shadows);
  setMouseSensitivity(s.mouseSensitivity);
  setInvertMouseY(s.invertMouseY);
  setMusicVolume(s.musicVolume / 100);
  document.getElementById('screen-hud')?.classList.toggle('hud-hidden', !s.showHud);
  const ch = document.getElementById('crosshair');
  if (ch) ch.style.display = s.showCrosshair ? '' : 'none';
  const compass = document.getElementById('compass-bar');
  if (compass) compass.style.display = s.showCompass ? '' : 'none';
  const debug = document.getElementById('hud-debug');
  if (debug) debug.style.display = s.showDebugInfo ? '' : 'none';
  const minimap = document.getElementById('minimap');
  // Toggle both ways: this used to only ever hide, so re-enabling the minimap
  // mid-session did nothing until a reload.
  if (minimap) minimap.style.display = s.showMinimap ? '' : 'none';
}

async function startGame(
  menuPano: ReturnType<typeof createMenuPanorama>,
  seed: number,
  creative = false,
  meta: WorldMeta | null = null,
): Promise<void> {
  applySettings();
  stopMenuPanorama(menuPano);
  gameRef.setWorldMeta(meta);
  try {
    await gameRef.start(seed, currentWorldId, creative);
  } catch (e) {
    // Most likely WorldAlreadyOpenError from another tab. Surface it via the
    // fatal-error overlay (which has a Reload button) and bail out.
    showFatalError(e);
  }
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
  await refreshWorldList();
  startGame(menuPano, seed, mode === 'creative', meta);
}

function createMenuCallbacks(
  menuPano: ReturnType<typeof createMenuPanorama>,
): import('./ui/menu').MenuCallbacks {
  return {
    async onPlay(seed, name, mode) {
      await handlePlay(seed, name, mode, menuPano);
    },
    onContinue(meta) {
      currentWorldId = meta.id;
      void startGame(menuPano, meta.seed, meta.gameMode === 'creative', meta);
    },
    async onDeleteWorld(worldId: string) {
      await deleteWorld(worldId);
      if (currentWorldId === worldId) currentWorldId = 'default';
      await refreshWorldList();
    },
    onResume() {
      applySettings();
      gameRef.setPaused(false);
      gameRef.requestPointerLock();
    },
    onMultiplayer() {
      showMultiplayerMenu();
    },
    async onQuit() {
      await gameRef.stop();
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
  renderAppVersion();
  loadSettings();
  await initSettingsUI();
  const canvas = document.getElementById('canvas') as HTMLCanvasElement;
  const cssPanorama = document.getElementById('panorama');
  if (cssPanorama) cssPanorama.style.display = 'none';
  const menuPano = createMenuPanorama(canvas);
  startMenuPanorama(menuPano);
  initMenuBlockPreview();
  const atlas = await buildTextureAtlas();
  await preloadItemSprites();
  gameRef = new Game(canvas, atlas);
  initSoundSystem(gameRef.events, gameRef.chunks);
  const rpl = (): void => {
    if (gameRef.isRunning) gameRef.requestPointerLock();
  };
  const inv = new InventoryUI(rpl);
  const craft = new CraftingTableUI(rpl);
  const chest = new ChestUI(rpl);
  const furnace = new FurnaceUI(rpl);
  const enchant = new EnchantUI(rpl);
  const trade = new TradeUI(rpl);
  menuRef = new Menu(createMenuCallbacks(menuPano));
  menuRef.onLoadingComplete = () => gameRef.requestPointerLock();
  initMultiplayer(gameRef, () => menuRef.showMain());
  monitorLoading(gameRef, menuRef);
  await refreshWorldList();
  setupListeners(menuRef, inv, craft, chest, furnace, enchant, trade, gameRef, canvas);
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
  game.start = async (seed: number, worldId: string, creative?: boolean): Promise<void> => {
    await origStart(seed, worldId, creative);
    loadingStartMs = 0;
    requestAnimationFrame(check);
  };
}

async function refreshWorldList(): Promise<void> {
  try {
    menuRef.setWorldInfo(await listWorlds());
  } catch {
    menuRef.setWorldInfo([]);
  }
}

boot().catch(showFatalError);

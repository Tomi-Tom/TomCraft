import { type CanvasTexture } from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE } from './core/utils/constants';
import { handleCameraResize } from './render/camera';
import { drawFrame, disposeRenderSystems, type RenderSystems } from './render/gameRenderer';
import { initRenderSystems } from './render/renderInit';
import { setBaseFov } from './render/systems/renderSystem';
import { transforms } from './gameplay/components/transform';
import { playerTags } from './gameplay/components/playerTag';
import { spawnPlayerEntity, cleanupPlayerEntity } from './gameplay/playerEntity';
import { registerAllSystems } from './gameplay/registerSystems';
import { registerBlockEvents, flushBlockUpdates } from './world/blockEvents';
import {
  createChunkLoader,
  startChunkWorker,
  terminateChunkWorker,
  handleChunkGenerated,
  type ChunkLoaderState,
} from './world/chunkLoader';
import { saveGame, tryRestorePlayer } from './gameSave';
import type { WorldMeta } from './world/storage/worldStorage';
import { claimWorld, type WorldLock } from './world/storage/worldLock';
import { HotbarUI } from './ui/hotbar';
import { setCreativeMode } from './ui/hud';
import { updateSoundSystem } from './audio/soundSystem';
import { pauseAudio, resumeAudio, disposeAllSources } from './audio/audioEngine';
import { BlockUpdateScheduler } from './world/blockUpdateScheduler';
import { teleportToSpawn, resetPlayerStats } from './gameHelpers';
import { getSettings, onSettingsChanged } from './ui/settingsManager';
import { updateMultiplayer, wireBlockEvents } from './network/multiplayerManager';
import { checkTimeAchievements } from './gameplay/systems/achievementTriggers';
import { updateTutorial } from './ui/tutorialOverlay';
import { updateRemotePlayerRenderer } from './render/systems/remotePlayerRenderer';
import { initGameSubsystems, updateWorldChunks } from './gameInit';
import { initDebugScreen, updateDebugScreen } from './ui/debugScreen';

export class Game {
  private ecsWorld: EcsWorld;
  private eventBus: EventBus;
  private chunkManager: ChunkManager;
  private rs: RenderSystems;
  private playerEntity = -1;
  private frameId = 0;
  private chunkFrameCounter = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;
  private lastRenderTime = 0;
  private cleanupResize: (() => void) | null = null;
  private loader: ChunkLoaderState;
  private worldMeta: WorldMeta | null = null;
  private autoSaveTimer = 0;
  private currentAutoSave: Promise<void> | null = null;
  private worldLock: WorldLock | null = null;
  private cachedSettings = getSettings();
  private unsubscribeSettings: (() => void) | null = null;
  readonly hotbar: HotbarUI;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    atlas: CanvasTexture,
  ) {
    this.ecsWorld = new EcsWorld();
    this.eventBus = new EventBus();
    this.chunkManager = new ChunkManager(this.eventBus);
    this.hotbar = new HotbarUI();
    this.rs = initRenderSystems(canvas, atlas, this.eventBus, this.hotbar);
    this.loader = createChunkLoader();
    this.loader.onSpawnChunkReady = () => this.fixSpawnPosition();
    this.cleanupResize = handleCameraResize(this.rs.rSys.camera);
    const blockScheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 512 });
    registerAllSystems(this.ecsWorld, this.chunkManager, this.eventBus, blockScheduler);
    registerBlockEvents(this.ecsWorld, this.chunkManager, this.eventBus, blockScheduler);
    wireBlockEvents(this.eventBus);
    initGameSubsystems(this.rs, this.eventBus);
    initDebugScreen();
    this.unsubscribeSettings = onSettingsChanged(() => {
      this.cachedSettings = getSettings();
    });
  }

  setWorldMeta(meta: WorldMeta | null): void {
    this.worldMeta = meta;
  }

  async start(seed: number, worldId: string, creative = false): Promise<void> {
    // Refuse if another tab already owns this world (prevents IndexedDB
    // last-writer-wins corruption between concurrent tabs).
    this.worldLock = await claimWorld(worldId);
    this.loader.seed = seed;
    this.loader.worldId = worldId;
    this.running = true;
    this.playerEntity = spawnPlayerEntity(this.ecsWorld, creative);
    setCreativeMode(creative);
    tryRestorePlayer(worldId, this.playerEntity).then((restored) => {
      if (restored) this.loader.onSpawnChunkReady = undefined;
    });
    startChunkWorker(this.loader, (r) =>
      handleChunkGenerated(this.loader, r, this.chunkManager, this.eventBus),
    );
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  async stop(): Promise<void> {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    // Wait for any in-flight auto-save before issuing the final save, so the
    // two transactions don't race on the same IndexedDB stores.
    if (this.currentAutoSave) {
      try {
        await this.currentAutoSave;
      } catch {
        /* already logged inside the auto-save chain */
      }
    }
    try {
      await saveGame(
        this.loader.worldId,
        this.loader.seed,
        this.worldMeta,
        this.playerEntity,
        this.chunkManager,
      );
    } catch (e) {
      console.error('[stop] final save failed:', e);
    }
    this.cleanupResize?.();
    terminateChunkWorker(this.loader);
    disposeRenderSystems(this.rs);
    this.chunkManager.clear();
    this.loader.pending.clear();
    this.eventBus.clear();
    this.ecsWorld.clear();
    disposeAllSources();
    cleanupPlayerEntity(this.ecsWorld, this.playerEntity);
    this.playerEntity = -1;
    this.unsubscribeSettings?.();
    this.unsubscribeSettings = null;
    this.worldLock?.release();
    this.worldLock = null;
    this.hotbar.dispose();
  }

  get ecs(): EcsWorld {
    return this.ecsWorld;
  }
  get chunks(): ChunkManager {
    return this.chunkManager;
  }
  get events(): EventBus {
    return this.eventBus;
  }
  get isRunning(): boolean {
    return this.running;
  }
  getLoadedChunkCount(): number {
    return this.chunkManager.size;
  }
  getPendingChunkCount(): number {
    return this.loader.pending.size;
  }
  requestPointerLock(): void {
    this.canvas.requestPointerLock();
  }
  setFov(fov: number): void {
    setBaseFov(fov);
    this.rs.rSys.camera.fov = fov;
    this.rs.rSys.camera.updateProjectionMatrix();
  }
  setRenderDist(dist: number): void {
    this.loader.renderDist = dist;
    this.rs.renderDist = dist;
  }
  setPaused(p: boolean): void {
    this.paused = p;
    if (!p) this.lastTime = performance.now();
    if (p) void pauseAudio();
    else void resumeAudio();
  }
  respawnPlayer(): void {
    if (this.playerEntity < 0) return;
    resetPlayerStats(this.playerEntity);
    teleportToSpawn(this.playerEntity, this.chunkManager);
  }

  private fixSpawnPosition(): void {
    teleportToSpawn(this.playerEntity, this.chunkManager);
    this.loader.onSpawnChunkReady = undefined;
  }

  private runTicks(dt: number): void {
    this.accumulator += dt;
    while (this.accumulator >= TICK_RATE) {
      this.ecsWorld.update(TICK_RATE);
      flushBlockUpdates();
      checkTimeAchievements();
      this.accumulator -= TICK_RATE;
    }
    updateSoundSystem(dt);
    updateMultiplayer(dt);
    updateRemotePlayerRenderer(dt);
    updateTutorial(dt);
    updateDebugScreen(dt, this.ecsWorld, this.chunkManager, this.playerEntity);
    this.rs.material.uniforms['uTime'].value += dt;
    this.rs.waterMaterial.uniforms['uTime'].value += dt;
    this.autoSaveTimer += dt;
    if (
      this.autoSaveTimer >= 120 &&
      !this.currentAutoSave &&
      !playerTags.get(this.playerEntity)?.creative
    ) {
      this.autoSaveTimer = 0;
      this.currentAutoSave = saveGame(
        this.loader.worldId,
        this.loader.seed,
        this.worldMeta,
        this.playerEntity,
        this.chunkManager,
      )
        .catch((e) => {
          console.error('[autosave] failed:', e);
        })
        .finally(() => {
          this.currentAutoSave = null;
        });
    }
    this.chunkFrameCounter++;
    if (this.chunkFrameCounter % 3 === 0)
      updateWorldChunks(this.playerEntity, this.loader, this.chunkManager, this.eventBus, this.rs);
  }

  private loop(timestamp: number): void {
    if (!this.running) return;
    const settings = this.cachedSettings;
    if (settings.fpsLimit > 0) {
      const minFrameTime = 1000 / settings.fpsLimit;
      if (timestamp - this.lastRenderTime < minFrameTime) {
        this.frameId = requestAnimationFrame((t) => this.loop(t));
        return;
      }
      this.lastRenderTime = timestamp;
    }
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp;
    if (!this.paused) this.runTicks(dt);
    drawFrame(
      this.rs,
      this.ecsWorld,
      this.chunkManager,
      this.paused ? 0 : dt,
      transforms.get(this.playerEntity) ?? undefined,
    );
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }
}

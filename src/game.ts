/**
 * @file game.ts
 * @description Game class: fixed-timestep loop, world and render wiring, world lock, autosave and teardown
 * @author Tomi-Tom
 */

import { type CanvasTexture } from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE } from './core/utils/constants';
import { handleCameraResize } from './render/camera';
import { drawFrame, type RenderSystems } from './render/gameRenderer';
import { setShadowsEnabled } from './render/renderer';
import { initRenderSystems } from './render/renderInit';
import { setBaseFov } from './render/systems/renderSystem';
import { transforms } from './gameplay/components/transform';
import { spawnPlayerEntity } from './gameplay/playerEntity';
import { registerAllSystems } from './gameplay/registerSystems';
import {
  setPortalTravelDeps,
  createPortalTravelSystem,
} from './gameplay/systems/portalTravelSystem';
import { registerBlockEvents, flushBlockUpdates } from './world/blockEvents';
import {
  createChunkLoader,
  startChunkWorker,
  handleChunkGenerated,
  type ChunkLoaderState,
} from './world/chunkLoader';
import { saveGame, tryRestorePlayer } from './gameSave';
import { clearAllChunkMeshes } from './render/chunkMeshManager';
import { resetBlockLights } from './render/effects/blockLights';
import type { WorldMeta } from './world/storage/worldStorage';
import { claimWorld, type WorldLock } from './world/storage/worldLock';
import { HotbarUI } from './ui/hotbar';
import { setCreativeMode } from './ui/hud';
import { pauseAudio, resumeAudio } from './audio/audioEngine';
import { BlockUpdateScheduler } from './world/blockUpdateScheduler';
import { teleportToSpawn, resetPlayerStats } from './gameHelpers';
import { getSettings, onSettingsChanged } from './ui/settingsManager';
import { wireBlockEvents } from './network/multiplayerManager';
import { checkTimeAchievements } from './gameplay/systems/achievementTriggers';
import { initGameSubsystems, updateWorldChunks } from './gameInit';
import { initDebugScreen } from './ui/debugScreen';
import { createAutoSaveState, tickAutoSave, flushPendingAutoSave } from './game/autoSaveScheduler';
import { runFrameUpdates } from './game/frameUpdates';
import { disposeGameSubsystems } from './game/gameLifecycle';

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
  private loader: ChunkLoaderState;
  private worldMeta: WorldMeta | null = null;
  private autoSave = createAutoSaveState();
  private worldLock: WorldLock | null = null;
  private cachedSettings = getSettings();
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
    // Not unwired on stop(): one Game serves every session and the camera it
    // resizes is just as permanent, so releasing the handle only ever left the
    // next session with a stale aspect ratio.
    handleCameraResize(this.rs.rSys.camera);
    const blockScheduler = new BlockUpdateScheduler({ maxUpdatesPerTick: 512 });
    registerAllSystems(this.ecsWorld, this.chunkManager, this.eventBus, blockScheduler);
    // Registered here, not in start(): a single Game serves every session, so
    // registering per-start would stack a new copy on each replay. The system
    // no-ops until start() supplies its deps.
    this.ecsWorld.registerSystem(createPortalTravelSystem());
    registerBlockEvents(this.ecsWorld, this.chunkManager, this.eventBus, blockScheduler);
    wireBlockEvents(this.eventBus);
    initGameSubsystems(this.rs, this.eventBus);
    initDebugScreen();
    // Same reasoning as the resize handler: kept for the lifetime of the page.
    onSettingsChanged(() => {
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
    setPortalTravelDeps({
      playerEntity: this.playerEntity,
      chunkManager: this.chunkManager,
      loader: this.loader,
      travelCtx: {
        chunkManager: this.chunkManager,
        loader: this.loader,
        playerEntity: this.playerEntity,
      },
      onAfterTravel: () => {
        clearAllChunkMeshes(this.rs.cmm, this.rs.scenes.worldScene);
        // The pool would otherwise keep lighting the dimension we just left.
        resetBlockLights(this.rs.blockLights);
      },
    });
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
    await flushPendingAutoSave(this.autoSave);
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
    disposeGameSubsystems({
      ecsWorld: this.ecsWorld,
      eventBus: this.eventBus,
      chunkManager: this.chunkManager,
      loader: this.loader,
      rs: this.rs,
      playerEntity: this.playerEntity,
      worldLock: this.worldLock,
    });
    this.playerEntity = -1;
    this.worldLock = null;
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
  setShadows(enabled: boolean): void {
    setShadowsEnabled(this.rs.rdr, enabled);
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
    runFrameUpdates(dt, this.rs, this.ecsWorld, this.chunkManager, this.playerEntity);
    tickAutoSave(this.autoSave, dt, {
      worldId: this.loader.worldId,
      seed: this.loader.seed,
      meta: this.worldMeta,
      playerEntity: this.playerEntity,
      chunks: this.chunkManager,
    });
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

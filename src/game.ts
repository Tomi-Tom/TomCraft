import { type CanvasTexture } from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE } from './core/utils/constants';
import { handleCameraResize } from './render/camera';
import { removeChunkAt } from './render/chunkMeshManager';
import { drawFrame, disposeRenderSystems, type RenderSystems } from './render/gameRenderer';
import { initRenderSystems } from './render/renderInit';
import { setBaseFov } from './render/systems/renderSystem';
import { transforms } from './gameplay/components/transform';
import { spawnPlayerEntity, cleanupPlayerEntity } from './gameplay/playerEntity';
import { registerAllSystems } from './gameplay/registerSystems';
import { worldToChunk } from './world/chunk/chunkCoord';
import { registerBlockEvents, flushBlockUpdates } from './world/blockEvents';
import {
  createChunkLoader,
  startChunkWorker,
  terminateChunkWorker,
  handleChunkGenerated,
  updateChunkLoading,
  saveAndUnloadChunk,
  type ChunkLoaderState,
} from './world/chunkLoader';
import { saveGame, tryRestorePlayer } from './gameSave';
import type { WorldMeta } from './world/storage/worldStorage';
import { HotbarUI } from './ui/hotbar';
import { setCreativeMode } from './ui/hud';
import { updateSoundSystem } from './audio/soundSystem';
import { BlockUpdateScheduler } from './world/blockUpdateScheduler';
import { teleportToSpawn, resetPlayerStats } from './gameHelpers';
import { getSettings } from './ui/settingsManager';
import { updateMultiplayer, wireBlockEvents } from './network/multiplayerManager';
import { checkTimeAchievements } from './gameplay/systems/achievementTriggers';
import { updateTutorial } from './ui/tutorialOverlay';
import { updateRemotePlayerRenderer } from './render/systems/remotePlayerRenderer';
import { initGameSubsystems } from './gameInit';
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
  }

  setWorldMeta(meta: WorldMeta | null): void {
    this.worldMeta = meta;
  }

  start(seed: number, worldId: string, creative = false): void {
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
    await saveGame(
      this.loader.worldId,
      this.loader.seed,
      this.worldMeta,
      this.playerEntity,
      this.chunkManager,
    );
    this.cleanupResize?.();
    terminateChunkWorker(this.loader);
    disposeRenderSystems(this.rs);
    this.chunkManager.clear();
    this.loader.pending.clear();
    cleanupPlayerEntity(this.ecsWorld, this.playerEntity);
    this.playerEntity = -1;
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
    this.chunkFrameCounter++;
    if (this.chunkFrameCounter % 3 === 0) this.updateWorld();
  }

  private loop(timestamp: number): void {
    if (!this.running) return;
    const settings = getSettings();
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

  private updateWorld(): void {
    const tf = transforms.get(this.playerEntity);
    if (!tf) return;
    const pcx = worldToChunk(Math.floor(tf.x)),
      pcz = worldToChunk(Math.floor(tf.z));
    updateChunkLoading(this.loader, this.chunkManager, this.eventBus, pcx, pcz);
    const max = this.loader.renderDist + 2,
      rem: [number, number][] = [];
    for (const c of this.chunkManager.allChunks())
      if (Math.abs(c.cx - pcx) > max || Math.abs(c.cz - pcz) > max) rem.push([c.cx, c.cz]);
    for (const [cx, cz] of rem) {
      saveAndUnloadChunk(this.loader, this.chunkManager, cx, cz);
      removeChunkAt(this.rs.cmm, this.rs.scenes.worldScene, cx, cz);
      this.chunkManager.remove(cx, cz);
    }
  }
}

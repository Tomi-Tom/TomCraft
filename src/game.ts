import * as THREE from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE } from './core/utils/constants';
import { createScenes } from './render/sceneManager';
import { createRenderer } from './render/renderer';
import { createCamera, handleCameraResize } from './render/camera';
import { createTerrainMaterial, createWaterMaterial } from './render/shaders/terrainMaterial';
import { createChunkMeshManager, removeChunkAt } from './render/chunkMeshManager';
import { createBlockHighlight } from './render/effects/blockHighlight';
import { createParticleSystem } from './render/effects/particles';
import { createAmbientEffects } from './render/effects/ambientEffects';
import { createWeatherSystem } from './render/effects/weatherSystem';
import { createSkyObjects } from './render/sky/skyRenderer';
import { createRenderSystem } from './render/systems/renderSystem';
import { createMobRenderSystem } from './render/systems/mobRenderSystem';
import { createItemDropRenderer } from './render/systems/itemDropRenderer';
import { createFallingBlockRenderer } from './render/systems/fallingBlockRenderer';
import { createFirstPersonHand } from './render/systems/firstPersonHand';
import { createPostProcessing } from './render/postProcessing';
import { drawFrame, disposeRenderSystems, type RenderSystems } from './render/gameRenderer';
import { transforms } from './gameplay/components/transform';
import { velocities } from './gameplay/components/velocity';
import { spawnPlayerEntity, cleanupPlayerEntity } from './gameplay/playerEntity';
import { registerAllSystems } from './gameplay/registerSystems';
import { worldToChunk } from './world/chunk/chunkCoord';
import { registerBlockEvents } from './world/blockEvents';
import { findSpawnY } from './world/spawnFinder';
import {
  createChunkLoader,
  startChunkWorker,
  terminateChunkWorker,
  handleChunkGenerated,
  updateChunkLoading,
  type ChunkLoaderState,
} from './world/chunkLoader';
import { HotbarUI } from './ui/hotbar';
import { setCreativeMode } from './ui/hud';

export class Game {
  private ecsWorld: EcsWorld;
  private eventBus: EventBus;
  private chunkManager: ChunkManager;
  private rs: RenderSystems;
  private playerEntity = -1;
  private frameId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private paused = false;
  private cleanupResize: (() => void) | null = null;
  private loader: ChunkLoaderState;
  readonly hotbar: HotbarUI;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    atlas: THREE.CanvasTexture,
  ) {
    this.ecsWorld = new EcsWorld();
    this.eventBus = new EventBus();
    this.chunkManager = new ChunkManager(this.eventBus);
    this.hotbar = new HotbarUI();
    this.rs = this.initRenderSystems(canvas, atlas);
    this.loader = createChunkLoader();
    this.loader.onSpawnChunkReady = () => this.fixSpawnPosition();
    this.cleanupResize = handleCameraResize(this.rs.rSys.camera);
    registerAllSystems(this.ecsWorld, this.chunkManager, this.eventBus);
    registerBlockEvents(this.ecsWorld, this.chunkManager, this.eventBus);
  }

  private initRenderSystems(canvas: HTMLCanvasElement, atlas: THREE.CanvasTexture): RenderSystems {
    const scenes = createScenes();
    const camera = createCamera(75);
    const material = createTerrainMaterial(atlas);
    const waterMaterial = createWaterMaterial(atlas);
    const rdr = createRenderer(canvas, scenes);
    return {
      scenes,
      rdr,
      material,
      waterMaterial,
      cmm: createChunkMeshManager(this.eventBus, scenes.worldScene, material),
      hl: createBlockHighlight(scenes.worldScene),
      particles: createParticleSystem(scenes.worldScene),
      ambient: createAmbientEffects(scenes.worldScene),
      weather: createWeatherSystem(scenes.worldScene),
      sky: createSkyObjects(scenes.skyScene),
      rSys: createRenderSystem(camera),
      mrSys: createMobRenderSystem(scenes.worldScene),
      idSys: createItemDropRenderer(scenes.worldScene, atlas),
      fbSys: createFallingBlockRenderer(scenes.worldScene, atlas),
      hotbar: this.hotbar,
      hand: createFirstPersonHand(),
      postFx: createPostProcessing(rdr.gl),
      sunDir: new THREE.Vector3(0, 1, 0),
    };
  }

  start(seed: number, worldId: string, creative = false): void {
    this.loader.seed = seed;
    this.loader.worldId = worldId;
    this.running = true;
    this.playerEntity = spawnPlayerEntity(this.ecsWorld, creative);
    setCreativeMode(creative);
    startChunkWorker(this.loader, (r) =>
      handleChunkGenerated(this.loader, r, this.chunkManager, this.eventBus),
    );
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  stop(): void {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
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
    this.rs.rSys.camera.fov = fov;
    this.rs.rSys.camera.updateProjectionMatrix();
  }
  setRenderDist(dist: number): void {
    this.loader.renderDist = dist;
  }
  setPaused(p: boolean): void {
    this.paused = p;
    if (!p) this.lastTime = performance.now();
  }

  private fixSpawnPosition(): void {
    const tf = transforms.get(this.playerEntity);
    if (!tf) return;
    tf.y = findSpawnY(this.chunkManager, 0, 0) + 0.1;
    const v = velocities.get(this.playerEntity);
    if (v) {
      v.dx = 0;
      v.dy = 0;
      v.dz = 0;
    }
    this.loader.onSpawnChunkReady = undefined;
  }
  private loop(timestamp: number): void {
    if (!this.running) return;
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp;
    if (!this.paused) {
      this.accumulator += dt;
      while (this.accumulator >= TICK_RATE) {
        this.ecsWorld.update(TICK_RATE);
        this.accumulator -= TICK_RATE;
      }
      this.rs.material.uniforms['uTime'].value += dt;
      this.rs.waterMaterial.uniforms['uTime'].value += dt;
      const tf = transforms.get(this.playerEntity);
      if (tf) {
        const pcx = worldToChunk(Math.floor(tf.x)),
          pcz = worldToChunk(Math.floor(tf.z));
        updateChunkLoading(this.loader, this.chunkManager, this.eventBus, pcx, pcz);
        this.unloadFar(pcx, pcz);
      }
    }
    drawFrame(
      this.rs,
      this.ecsWorld,
      this.chunkManager,
      this.paused ? 0 : dt,
      transforms.get(this.playerEntity) ?? undefined,
    );
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  private unloadFar(pcx: number, pcz: number): void {
    const max = this.loader.renderDist + 2,
      rem: [number, number][] = [];
    for (const c of this.chunkManager.allChunks())
      if (Math.abs(c.cx - pcx) > max || Math.abs(c.cz - pcz) > max) rem.push([c.cx, c.cz]);
    for (const [cx, cz] of rem) {
      removeChunkAt(this.rs.cmm, this.rs.scenes.worldScene, cx, cz);
      this.chunkManager.remove(cx, cz);
    }
  }
}

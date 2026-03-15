import * as THREE from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE } from './core/utils/constants';
import { createScenes } from './render/sceneManager';
import { createRenderer } from './render/renderer';
import { createCamera, handleCameraResize } from './render/camera';
import { createTerrainMaterial } from './render/shaders/terrainMaterial';
import { createChunkMeshManager, removeChunkAt, disposeAll } from './render/chunkMeshManager';
import { createBlockHighlight } from './render/effects/blockHighlight';
import { createParticleSystem } from './render/effects/particles';
import { createAmbientEffects, disposeAmbientEffects } from './render/effects/ambientEffects';
import { createSkyObjects } from './render/sky/skyRenderer';
import { createRenderSystem } from './render/systems/renderSystem';
import { createMobRenderSystem, disposeMobRenderSystem } from './render/systems/mobRenderSystem';
import { createItemDropRenderer, disposeItemDropRenderer } from './render/systems/itemDropRenderer';
import { drawFrame, type RenderSystems } from './render/gameRenderer';
import { createInputSystem } from './gameplay/systems/inputSystem';
import { createBlockInteractionSystem } from './gameplay/systems/blockInteraction';
import { createAiSystem } from './gameplay/systems/aiSystem';
import { createPlayerMovementSystem } from './gameplay/systems/playerMovement';
import { createPhysicsSystem } from './gameplay/systems/physicsSystem';
import { createCollisionSystem } from './gameplay/systems/collisionSystem';
import { createCombatSystem } from './gameplay/systems/combatSystem';
import { createItemPickupSystem } from './gameplay/systems/itemPickupSystem';
import { createSpawnSystem } from './gameplay/systems/spawnSystem';
import { createDayNightSystem, getDaylightFactor } from './gameplay/systems/dayNightSystem';
import { createHungerSystem } from './gameplay/systems/hungerSystem';
import { createDurabilitySystem } from './gameplay/systems/durabilitySystem';
import { transforms } from './gameplay/components/transform';
import { velocities } from './gameplay/components/velocity';
import { spawnPlayerEntity, cleanupPlayerEntity } from './gameplay/playerEntity';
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
import { initAudio } from './audio/audioManager';
import { preloadSounds, ALL_SOUNDS } from './audio/soundBank';
import { HotbarUI } from './ui/hotbar';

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
    this.registerSystems();
    registerBlockEvents(this.ecsWorld, this.chunkManager, this.eventBus);
  }

  private initRenderSystems(canvas: HTMLCanvasElement, atlas: THREE.CanvasTexture): RenderSystems {
    const scenes = createScenes();
    const camera = createCamera(75);
    const material = createTerrainMaterial(atlas);
    return {
      scenes,
      rdr: createRenderer(canvas, scenes),
      material,
      cmm: createChunkMeshManager(this.eventBus, scenes.worldScene, material),
      hl: createBlockHighlight(scenes.worldScene),
      particles: createParticleSystem(scenes.worldScene),
      ambient: createAmbientEffects(scenes.worldScene),
      sky: createSkyObjects(scenes.skyScene),
      rSys: createRenderSystem(camera),
      mrSys: createMobRenderSystem(scenes.worldScene),
      idSys: createItemDropRenderer(scenes.worldScene, atlas),
      hotbar: this.hotbar,
    };
  }

  private registerSystems(): void {
    const w = this.ecsWorld,
      cm = this.chunkManager,
      bus = this.eventBus;
    const r = (s: import('./core/ecs/system').System): void => {
      w.registerSystem(s);
    };
    r(createInputSystem());
    r(createBlockInteractionSystem(cm, bus));
    r(createAiSystem());
    r(createPlayerMovementSystem());
    r(createPhysicsSystem());
    r(createCollisionSystem(cm));
    r(createCombatSystem(w, bus));
    r(createItemPickupSystem(w));
    r(createSpawnSystem(w, cm));
    r(createDayNightSystem(bus));
    r(createHungerSystem());
    r(createDurabilitySystem());
  }

  start(seed: number, worldId: string): void {
    this.loader.seed = seed;
    this.loader.worldId = worldId;
    this.running = true;
    initAudio();
    preloadSounds(ALL_SOUNDS);
    this.playerEntity = spawnPlayerEntity(this.ecsWorld);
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
    disposeAll(this.rs.cmm, this.rs.scenes.worldScene);
    disposeAmbientEffects(this.rs.ambient, this.rs.scenes.worldScene);
    disposeMobRenderSystem(this.rs.mrSys);
    disposeItemDropRenderer(this.rs.idSys);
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
      this.rs.material.uniforms['uDaylight'].value = getDaylightFactor();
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

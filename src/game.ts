import * as THREE from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE, PLAYER_WIDTH, PLAYER_HEIGHT } from './core/utils/constants';
import {
  createScenes,
  updateSceneLighting,
  updateSunPosition,
  type SceneManagerState,
} from './render/sceneManager';
import { createRenderer, renderFrame, updateFrustum, type RendererState } from './render/renderer';
import { createCamera, handleCameraResize } from './render/camera';
import { createTerrainMaterial } from './render/shaders/terrainMaterial';
import {
  createChunkMeshManager,
  processPendingMeshes,
  removeChunkAt,
  disposeAll,
  type ChunkMeshManagerState,
} from './render/chunkMeshManager';
import {
  createBlockHighlight,
  updateHighlight,
  type BlockHighlightState,
} from './render/effects/blockHighlight';
import {
  createParticleSystem,
  updateParticles,
  type ParticleSystemState,
} from './render/effects/particles';
import {
  createSkyObjects,
  updateSky as updateSkyObj,
  getSunDirection,
  getSkyColor,
  type SkyState,
} from './render/sky/skyRenderer';
import {
  createRenderSystem,
  updateRenderSystem,
  type RenderSystemState,
} from './render/systems/renderSystem';
import {
  createMobRenderSystem,
  updateMobRenderSystem,
  disposeMobRenderSystem,
  type MobRenderState,
} from './render/systems/mobRenderSystem';
import {
  createItemDropRenderer,
  updateItemDropRenderer,
  disposeItemDropRenderer,
  type ItemDropRenderState,
} from './render/systems/itemDropRenderer';
import { createInputSystem } from './gameplay/systems/inputSystem';
import {
  createBlockInteractionSystem,
  getBreakProgress,
  getLookTarget,
} from './gameplay/systems/blockInteraction';
import { createAiSystem } from './gameplay/systems/aiSystem';
import { createPlayerMovementSystem } from './gameplay/systems/playerMovement';
import { createPhysicsSystem } from './gameplay/systems/physicsSystem';
import { createCollisionSystem } from './gameplay/systems/collisionSystem';
import { createCombatSystem } from './gameplay/systems/combatSystem';
import { createItemPickupSystem } from './gameplay/systems/itemPickupSystem';
import { createSpawnSystem } from './gameplay/systems/spawnSystem';
import {
  createDayNightSystem,
  getDaylightFactor,
  getGameTime,
} from './gameplay/systems/dayNightSystem';
import { createHungerSystem } from './gameplay/systems/hungerSystem';
import { createDurabilitySystem } from './gameplay/systems/durabilitySystem';
import { hungers } from './gameplay/components/hunger';
import { transforms } from './gameplay/components/transform';
import { velocities } from './gameplay/components/velocity';
import { colliders } from './gameplay/components/collider';
import { healths } from './gameplay/components/health';
import { inventories } from './gameplay/components/inventory';
import { playerTags } from './gameplay/components/playerTag';
import { inputState } from './gameplay/components/inputState';
import { Chunk } from './world/chunk/chunk';
import { worldToChunk } from './world/chunk/chunkCoord';
import { buildChunkMesh } from './world/meshing/meshBuilder';
import { loadChunk } from './world/storage/worldStorage';
import type { ChunkWorkerResponse } from './world/workers/chunkWorker';
import { registerBlockEvents } from './world/blockEvents';
import { initAudio } from './audio/audioManager';
import { preloadSounds, ALL_SOUNDS } from './audio/soundBank';
import { updateHud } from './ui/hud';
import { HotbarUI } from './ui/hotbar';
const RENDER_DIST = 4,
  LOAD_PER_FRAME = 2;
export class Game {
  private ecsWorld: EcsWorld;
  private eventBus: EventBus;
  private chunkManager: ChunkManager;
  private scenes: SceneManagerState;
  private rdr: RendererState;
  private camera: THREE.PerspectiveCamera;
  private material: THREE.ShaderMaterial;
  private cmm: ChunkMeshManagerState;
  private hl: BlockHighlightState;
  private particles: ParticleSystemState;
  private sky: SkyState;
  private rSys: RenderSystemState;
  private mrSys: MobRenderState;
  private idSys: ItemDropRenderState;
  readonly hotbar: HotbarUI;
  private worker: Worker | null = null;
  private playerEntity = -1;
  private frameId = 0;
  private lastTime = 0;
  private accumulator = 0;
  private running = false;
  private seed = 0;
  private worldId = 'default';
  private pending = new Set<string>();
  private cleanupResize: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    atlas: THREE.CanvasTexture,
  ) {
    this.ecsWorld = new EcsWorld();
    this.eventBus = new EventBus();
    this.chunkManager = new ChunkManager(this.eventBus);
    this.scenes = createScenes();
    this.rdr = createRenderer(canvas, this.scenes);
    this.camera = createCamera(75);
    this.cleanupResize = handleCameraResize(this.camera);
    this.material = createTerrainMaterial(atlas);
    this.cmm = createChunkMeshManager(this.eventBus, this.scenes.worldScene, this.material);
    this.hl = createBlockHighlight(this.scenes.worldScene);
    this.particles = createParticleSystem(this.scenes.worldScene);
    this.sky = createSkyObjects(this.scenes.skyScene);
    this.rSys = createRenderSystem(this.camera);
    this.mrSys = createMobRenderSystem(this.scenes.worldScene);
    this.idSys = createItemDropRenderer(this.scenes.worldScene, atlas);
    this.hotbar = new HotbarUI();
    this.registerSystems();
    registerBlockEvents(this.ecsWorld, this.chunkManager, this.eventBus);
  }

  private registerSystems(): void {
    const w = this.ecsWorld,
      cm = this.chunkManager,
      bus = this.eventBus;
    w.registerSystem(createInputSystem());
    w.registerSystem(createBlockInteractionSystem(cm, bus));
    w.registerSystem(createAiSystem());
    w.registerSystem(createPlayerMovementSystem());
    w.registerSystem(createPhysicsSystem());
    w.registerSystem(createCollisionSystem(cm));
    w.registerSystem(createCombatSystem(w, bus));
    w.registerSystem(createItemPickupSystem(w));
    w.registerSystem(createSpawnSystem(w));
    w.registerSystem(createDayNightSystem(bus));
    w.registerSystem(createHungerSystem());
    w.registerSystem(createDurabilitySystem());
  }

  start(seed: number, worldId: string): void {
    this.seed = seed;
    this.worldId = worldId;
    this.running = true;
    initAudio();
    preloadSounds(ALL_SOUNDS);
    this.spawnPlayer();
    this.startWorker();
    this.lastTime = performance.now();
    this.accumulator = 0;
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  stop(): void {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0;
    this.cleanupResize?.();
    this.terminateWorker();
    disposeAll(this.cmm, this.scenes.worldScene);
    disposeMobRenderSystem(this.mrSys);
    disposeItemDropRenderer(this.idSys);
    this.chunkManager.clear();
    this.pending.clear();
    this.cleanupPlayer();
  }

  get ecs(): EcsWorld {
    return this.ecsWorld;
  }
  get chunks(): ChunkManager {
    return this.chunkManager;
  }
  get isRunning(): boolean {
    return this.running;
  }
  getLoadedChunkCount(): number {
    return this.chunkManager.size;
  }
  getPendingChunkCount(): number {
    return this.pending.size;
  }
  requestPointerLock(): void {
    this.canvas.requestPointerLock();
  }
  setFov(fov: number): void {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }
  private spawnPlayer(): void {
    const e = this.ecsWorld.spawn();
    this.playerEntity = e;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    colliders.set(e, { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH });
    healths.set(e, { current: 20, max: 20, iframeCooldown: 0 });
    inventories.set(e, { slots: new Array(36).fill(null) as null[], size: 36 });
    hungers.set(e, { food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 });
    playerTags.set(e, {});
  }
  private cleanupPlayer(): void {
    const e = this.playerEntity;
    if (e < 0) return;
    transforms.remove(e);
    velocities.remove(e);
    colliders.remove(e);
    healths.remove(e);
    inventories.remove(e);
    playerTags.remove(e);
    hungers.remove(e);
    this.ecsWorld.despawn(e);
    this.playerEntity = -1;
  }

  private startWorker(): void {
    this.worker = new Worker(new URL('./world/workers/chunkWorker.ts', import.meta.url), {
      type: 'module',
    });
    this.worker.onmessage = (ev: MessageEvent<ChunkWorkerResponse>) =>
      this.onChunkGenerated(ev.data);
  }
  private terminateWorker(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
  }
  private onChunkGenerated(r: ChunkWorkerResponse): void {
    const chunk = Chunk.deserialize(r.cx, r.cz, r.blocks);
    this.chunkManager.set(r.cx, r.cz, chunk);
    this.pending.delete(`${r.cx},${r.cz}`);
    this.eventBus.emit('ChunkMeshed', { cx: r.cx, cz: r.cz, data: r.mesh });
  }

  private updateChunkLoading(): void {
    const tf = transforms.get(this.playerEntity);
    if (!tf) return;
    const pcx = worldToChunk(Math.floor(tf.x)),
      pcz = worldToChunk(Math.floor(tf.z));
    let loaded = 0;
    for (const [cx, cz] of this.chunkManager.spiralOrder(pcx, pcz, RENDER_DIST)) {
      if (loaded >= LOAD_PER_FRAME) break;
      if (this.chunkManager.has(cx, cz)) continue;
      const key = `${cx},${cz}`;
      if (this.pending.has(key)) continue;
      this.pending.add(key);
      this.requestChunk(cx, cz);
      loaded++;
    }
    this.unloadFar(pcx, pcz);
  }

  private async requestChunk(cx: number, cz: number): Promise<void> {
    try {
      const saved = await loadChunk(this.worldId, cx, cz);
      if (saved) {
        this.chunkManager.set(cx, cz, saved);
        this.eventBus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(saved) });
        this.pending.delete(`${cx},${cz}`);
        return;
      }
    } catch {
      /* generate via worker */
    }
    this.worker?.postMessage({ cx, cz, seed: this.seed });
  }

  private unloadFar(pcx: number, pcz: number): void {
    const max = RENDER_DIST + 2,
      toRemove: [number, number][] = [];
    for (const c of this.chunkManager.allChunks())
      if (Math.abs(c.cx - pcx) > max || Math.abs(c.cz - pcz) > max) toRemove.push([c.cx, c.cz]);
    for (const [cx, cz] of toRemove) {
      removeChunkAt(this.cmm, this.scenes.worldScene, cx, cz);
      this.chunkManager.remove(cx, cz);
    }
  }

  private loop(timestamp: number): void {
    if (!this.running) return;
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp;
    this.accumulator += dt;
    while (this.accumulator >= TICK_RATE) {
      this.ecsWorld.update(TICK_RATE);
      this.accumulator -= TICK_RATE;
    }
    this.material.uniforms['uTime'].value += dt;
    this.material.uniforms['uDaylight'].value = getDaylightFactor();
    this.updateChunkLoading();
    processPendingMeshes(this.cmm, this.scenes.worldScene, this.material);
    this.updateSky(dt);
    updateRenderSystem(this.rSys, this.ecsWorld);
    updateMobRenderSystem(this.mrSys, this.ecsWorld, dt);
    updateItemDropRenderer(this.idSys, this.ecsWorld, dt);
    updateHighlight(this.hl, getLookTarget(), getBreakProgress());
    updateParticles(this.particles, dt);
    updateFrustum(this.rdr, this.camera);
    renderFrame(this.rdr, this.camera);
    this.hotbar.update(dt, this.ecsWorld);
    updateHud(this.ecsWorld, this.chunkManager, dt, inputState.sprint, inputState.crouch);
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  private updateSky(dt: number): void {
    const dl = getDaylightFactor(),
      time = getGameTime();
    const [sdx, sdy, sdz] = getSunDirection(time);
    const fog = getSkyColor(dl).clone();
    updateSkyObj(this.sky, dl, time, dt);
    updateSceneLighting(this.scenes, dl, fog);
    const tf = transforms.get(this.playerEntity);
    if (tf)
      updateSunPosition(this.scenes, new THREE.Vector3(tf.x, tf.y + 1.6, tf.z), sdx, sdy, sdz);
    this.material.uniforms['uFogColor'].value.copy(fog);
    this.scenes.sunLight.castShadow = dl > 0.1;
  }
}

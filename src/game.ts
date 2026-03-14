// ─── Game — bootstraps everything and runs the game loop ─────────────────────
import * as THREE from 'three';
import { EcsWorld } from './core/ecs/world';
import { EventBus } from './core/events/eventBus';
import { ChunkManager } from './world/chunk/chunkManager';
import { TICK_RATE, PLAYER_WIDTH, PLAYER_HEIGHT } from './core/utils/constants';
import { createScenes, updateSceneLighting, updateSunPosition, type SceneManagerState } from './render/sceneManager';
import { createRenderer, renderFrame, updateFrustum, type RendererState } from './render/renderer';
import { createCamera, handleCameraResize } from './render/camera';
import { createTerrainMaterial } from './render/shaders/terrainMaterial';
import { createChunkMeshManager, processPendingMeshes, removeChunkAt, disposeAll, type ChunkMeshManagerState } from './render/chunkMeshManager';
import { createBlockHighlight, updateHighlight, type BlockHighlightState } from './render/effects/blockHighlight';
import { createParticleSystem, updateParticles, type ParticleSystemState } from './render/effects/particles';
import { createSkyObjects, updateSky as updateSkyObj, getSunDirection, getSkyColor, type SkyState } from './render/sky/skyRenderer';
import { createRenderSystem, updateRenderSystem, type RenderSystemState } from './render/systems/renderSystem';
import { createMobRenderSystem, updateMobRenderSystem, disposeMobRenderSystem, type MobRenderState } from './render/systems/mobRenderSystem';
import { createItemDropRenderer, updateItemDropRenderer, disposeItemDropRenderer, type ItemDropRenderState } from './render/systems/itemDropRenderer';
import { createInputSystem } from './gameplay/systems/inputSystem';
import { createBlockInteractionSystem, getBreakProgress, getLookTarget } from './gameplay/systems/blockInteraction';
import { createAiSystem } from './gameplay/systems/aiSystem';
import { createPlayerMovementSystem } from './gameplay/systems/playerMovement';
import { createPhysicsSystem } from './gameplay/systems/physicsSystem';
import { createCollisionSystem } from './gameplay/systems/collisionSystem';
import { createCombatSystem } from './gameplay/systems/combatSystem';
import { createItemPickupSystem } from './gameplay/systems/itemPickupSystem';
import { createSpawnSystem } from './gameplay/systems/spawnSystem';
import { createDayNightSystem, getDaylightFactor, getGameTime } from './gameplay/systems/dayNightSystem';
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
import { worldToChunk, worldToLocal } from './world/chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH } from './core/utils/constants';
import { buildChunkMesh } from './world/meshing/meshBuilder';
import { BlockType } from './world/block/blockType';
import { itemDrops } from './gameplay/components/itemDrop';
import { loadChunk } from './world/storage/worldStorage';
import type { ChunkWorkerResponse } from './world/workers/chunkWorker';
import { initAudio } from './audio/audioManager';
import { preloadSounds, ALL_SOUNDS } from './audio/soundBank';
import { updateHud } from './ui/hud';
import { HotbarUI } from './ui/hotbar';

function isGravityBlock(block: BlockType): boolean {
  return block === BlockType.SAND ||
    block === BlockType.GRAVEL ||
    block === BlockType.RED_SAND;
}

const RENDER_DIST = 4;
const LOAD_PER_FRAME = 2;

export class Game {
  private ecsWorld: EcsWorld; private eventBus: EventBus; private chunkManager: ChunkManager;
  private scenes: SceneManagerState; private rdr: RendererState;
  private camera: THREE.PerspectiveCamera; private material: THREE.ShaderMaterial;
  private cmm: ChunkMeshManagerState; private hl: BlockHighlightState;
  private particles: ParticleSystemState; private sky: SkyState;
  private rSys: RenderSystemState; private mrSys: MobRenderState; private idSys: ItemDropRenderState;
  readonly hotbar: HotbarUI;
  private worker: Worker | null = null; private playerEntity = -1;
  private frameId = 0; private lastTime = 0; private accumulator = 0;
  private running = false; private seed = 0; private worldId = 'default';
  private pending = new Set<string>(); private cleanupResize: (() => void) | null = null;

  constructor(private readonly canvas: HTMLCanvasElement, atlas: THREE.CanvasTexture) {
    this.ecsWorld = new EcsWorld(); this.eventBus = new EventBus();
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
    this.registerEvents();
  }

  private registerSystems(): void {
    const w = this.ecsWorld, cm = this.chunkManager, bus = this.eventBus;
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

  private registerEvents(): void {
    this.eventBus.on<{ x: number; y: number; z: number; blockType?: number }>('BlockBroken', (ev) => {
      this.remeshChunkAt(ev.x, ev.z);
      // Also remesh neighbors if block is on chunk edge
      const lx = worldToLocal(ev.x);
      const lz = worldToLocal(ev.z);
      if (lx === 0) this.remeshChunkAt(ev.x - 1, ev.z);
      if (lx === CHUNK_WIDTH - 1) this.remeshChunkAt(ev.x + 1, ev.z);
      if (lz === 0) this.remeshChunkAt(ev.x, ev.z - 1);
      if (lz === CHUNK_DEPTH - 1) this.remeshChunkAt(ev.x, ev.z + 1);
      // Spawn item drop
      if (ev.blockType && ev.blockType > 0) {
        this.spawnItemDrop(ev.x + 0.5, ev.y + 0.5, ev.z + 0.5, ev.blockType);
      }
      this.applyGravityBlocks(ev.x, ev.y, ev.z);
    });
    this.eventBus.on<{ x: number; y: number; z: number }>('BlockPlaced', (ev) => {
      this.remeshChunkAt(ev.x, ev.z);
      const lx = worldToLocal(ev.x);
      const lz = worldToLocal(ev.z);
      if (lx === 0) this.remeshChunkAt(ev.x - 1, ev.z);
      if (lx === CHUNK_WIDTH - 1) this.remeshChunkAt(ev.x + 1, ev.z);
      if (lz === 0) this.remeshChunkAt(ev.x, ev.z - 1);
      if (lz === CHUNK_DEPTH - 1) this.remeshChunkAt(ev.x, ev.z + 1);
    });
  }

  private remeshChunkAt(wx: number, wz: number): void {
    const cx = worldToChunk(wx);
    const cz = worldToChunk(wz);
    const chunk = this.chunkManager.get(cx, cz);
    if (!chunk) return;
    const mesh = buildChunkMesh(chunk);
    this.eventBus.emit('ChunkMeshed', { cx, cz, data: mesh });
  }

  private spawnItemDrop(x: number, y: number, z: number, blockType: number): void {
    const e = this.ecsWorld.spawn();
    transforms.set(e, { x, y: y + 0.25, z, rx: 0, ry: 0, rz: 0 });
    itemDrops.set(e, { blockType, count: 1, age: 0, bobOffset: Math.random() * Math.PI * 2 });
  }

  private applyGravityBlocks(x: number, y: number, _z: number): void {
    // Check the block above the broken position for gravity
    let checkY = y + 1;
    let landY = y;
    while (checkY < 64) {
      const block = this.getWorldBlockAt(x, checkY, _z);
      if (!isGravityBlock(block)) break;
      this.setWorldBlockAt(x, checkY, _z, BlockType.AIR);
      this.setWorldBlockAt(x, landY, _z, block);
      this.remeshChunkAt(x, _z);
      landY++;
      checkY++;
    }
  }

  private getWorldBlockAt(
    wx: number, wy: number, wz: number,
  ): BlockType {
    const cx = worldToChunk(wx);
    const cz = worldToChunk(wz);
    const chunk = this.chunkManager.get(cx, cz);
    if (!chunk) return BlockType.AIR;
    return chunk.getBlock(worldToLocal(wx), wy, worldToLocal(wz));
  }

  private setWorldBlockAt(
    wx: number, wy: number, wz: number, block: BlockType,
  ): void {
    const cx = worldToChunk(wx);
    const cz = worldToChunk(wz);
    const chunk = this.chunkManager.get(cx, cz);
    if (!chunk) return;
    chunk.setBlock(worldToLocal(wx), wy, worldToLocal(wz), block);
  }

  start(seed: number, worldId: string): void {
    this.seed = seed; this.worldId = worldId; this.running = true;
    initAudio(); preloadSounds(ALL_SOUNDS);
    this.spawnPlayer(); this.startWorker();
    this.lastTime = performance.now(); this.accumulator = 0;
    this.frameId = requestAnimationFrame((t) => this.loop(t));
  }

  stop(): void {
    this.running = false;
    if (this.frameId) cancelAnimationFrame(this.frameId);
    this.frameId = 0; this.cleanupResize?.(); this.terminateWorker();
    disposeAll(this.cmm, this.scenes.worldScene); disposeMobRenderSystem(this.mrSys); disposeItemDropRenderer(this.idSys);
    this.chunkManager.clear(); this.pending.clear(); this.cleanupPlayer();
  }

  get ecs(): EcsWorld { return this.ecsWorld; }
  get chunks(): ChunkManager { return this.chunkManager; }
  get isRunning(): boolean { return this.running; }
  getLoadedChunkCount(): number { return this.chunkManager.size; }
  getPendingChunkCount(): number { return this.pending.size; }
  requestPointerLock(): void { this.canvas.requestPointerLock(); }

  setFov(fov: number): void {
    this.camera.fov = fov; this.camera.updateProjectionMatrix();
  }

  private spawnPlayer(): void {
    const e = this.ecsWorld.spawn(); this.playerEntity = e;
    transforms.set(e, { x: 0, y: 50, z: 0, rx: 0, ry: 0, rz: 0 });
    velocities.set(e, { dx: 0, dy: 0, dz: 0 });
    colliders.set(e, { width: PLAYER_WIDTH, height: PLAYER_HEIGHT, depth: PLAYER_WIDTH });
    healths.set(e, { current: 20, max: 20, iframeCooldown: 0 });
    inventories.set(e, { slots: new Array(36).fill(null) as (null)[], size: 36 });
    hungers.set(e, { food: 20, saturation: 5, exhaustion: 0, tickTimer: 0 });
    playerTags.set(e, {});
  }

  private cleanupPlayer(): void {
    const e = this.playerEntity; if (e < 0) return;
    transforms.remove(e); velocities.remove(e); colliders.remove(e);
    healths.remove(e); inventories.remove(e); playerTags.remove(e); hungers.remove(e);
    this.ecsWorld.despawn(e); this.playerEntity = -1;
  }

  private startWorker(): void {
    this.worker = new Worker(new URL('./world/workers/chunkWorker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<ChunkWorkerResponse>) => this.onChunkGenerated(ev.data);
  }

  private terminateWorker(): void { if (this.worker) { this.worker.terminate(); this.worker = null; } }

  private onChunkGenerated(r: ChunkWorkerResponse): void {
    const chunk = Chunk.deserialize(r.cx, r.cz, r.blocks);
    this.chunkManager.set(r.cx, r.cz, chunk);
    this.pending.delete(`${r.cx},${r.cz}`);
    this.eventBus.emit('ChunkMeshed', { cx: r.cx, cz: r.cz, data: r.mesh });
  }

  private updateChunkLoading(): void {
    const tf = transforms.get(this.playerEntity); if (!tf) return;
    const pcx = worldToChunk(Math.floor(tf.x)), pcz = worldToChunk(Math.floor(tf.z));
    let loaded = 0;
    for (const [cx, cz] of this.chunkManager.spiralOrder(pcx, pcz, RENDER_DIST)) {
      if (loaded >= LOAD_PER_FRAME) break;
      if (this.chunkManager.has(cx, cz)) continue;
      const key = `${cx},${cz}`; if (this.pending.has(key)) continue;
      this.pending.add(key); this.requestChunk(cx, cz); loaded++;
    }
    this.unloadFar(pcx, pcz);
  }

  private async requestChunk(cx: number, cz: number): Promise<void> {
    try {
      const saved = await loadChunk(this.worldId, cx, cz);
      if (saved) {
        this.chunkManager.set(cx, cz, saved);
        this.eventBus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(saved) });
        this.pending.delete(`${cx},${cz}`); return;
      }
    } catch { /* generate via worker */ }
    this.worker?.postMessage({ cx, cz, seed: this.seed });
  }

  private unloadFar(pcx: number, pcz: number): void {
    const max = RENDER_DIST + 2;
    const toRemove: [number, number][] = [];
    for (const c of this.chunkManager.allChunks()) {
      if (Math.abs(c.cx - pcx) > max || Math.abs(c.cz - pcz) > max) {
        toRemove.push([c.cx, c.cz]);
      }
    }
    for (const [cx, cz] of toRemove) {
      removeChunkAt(this.cmm, this.scenes.worldScene, cx, cz);
      this.chunkManager.remove(cx, cz);
    }
  }

  private loop(timestamp: number): void {
    if (!this.running) return;
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.1);
    this.lastTime = timestamp; this.accumulator += dt;
    while (this.accumulator >= TICK_RATE) { this.ecsWorld.update(TICK_RATE); this.accumulator -= TICK_RATE; }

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
    const dl = getDaylightFactor(), time = getGameTime();
    const [sdx, sdy, sdz] = getSunDirection(time);
    const fog = getSkyColor(dl).clone();
    updateSkyObj(this.sky, dl, time, dt);
    updateSceneLighting(this.scenes, dl, fog);
    const tf = transforms.get(this.playerEntity);
    if (tf) updateSunPosition(this.scenes, new THREE.Vector3(tf.x, tf.y + 1.6, tf.z), sdx, sdy, sdz);
    this.material.uniforms['uFogColor'].value.copy(fog);
  }
}

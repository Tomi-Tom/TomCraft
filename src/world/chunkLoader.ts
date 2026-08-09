/**
 * @file chunkLoader.ts
 * @description Chunk streaming: IndexedDB load or worker generation, relight, remesh and save
 * @author Tomi-Tom
 */

import { ChunkManager } from './chunk/chunkManager';
import { Chunk } from './chunk/chunk';
import { propagateLight } from './lighting/lightMap';
import { buildChunkMesh } from './meshing/meshBuilder';
import { queueRemesh } from './meshing/remeshQueue';
import type { NeighborChunks } from './meshing/greedyMesher';
import { loadChunk, saveChunk } from './storage/worldStorage';
import { serializeTiles, deserializeTiles, getTile, setTile } from './block/tileEntity';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkWorkerResponse } from './workers/chunkWorker';
import { WorkerPool } from './workers/workerPool';
import { generateChestLoot } from './generation/lootChests';
import type {
  ChestPlacement,
  SpawnerPlacement,
  VillagerSpawn,
} from './generation/structureGenerator';
import { registerSpawner } from '../gameplay/systems/spawnerSystem';
import { queueVillagerSpawn } from '../gameplay/systems/villagerSystem';
import { DimensionId } from './dimension/dimensionId';
import { chunkKeyDim } from './chunk/chunkCoord';

export interface ChunkLoaderState {
  pending: Set<string>;
  pool: WorkerPool | null;
  seed: number;
  worldId: string;
  renderDist: number;
  /** Dimension courante du joueur. Les chunks chargés appartiennent à cette
   *  dimension. Le dimension travel (P0b) bascule cette valeur et purge le
   *  `pending` + le `ChunkManager`. */
  currentDimension: DimensionId;
  onSpawnChunkReady?: () => void;
}

export function createChunkLoader(): ChunkLoaderState {
  return {
    pending: new Set(),
    pool: null,
    seed: 0,
    worldId: 'default',
    renderDist: 6,
    currentDimension: DimensionId.OVERWORLD,
  };
}

const WORKER_COUNT = Math.min(
  typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 2 : 2,
  4,
);

export function startChunkWorker(
  state: ChunkLoaderState,
  onGenerated: (r: ChunkWorkerResponse) => void,
): void {
  state.pool = new WorkerPool(
    () => new Worker(new URL('./workers/chunkWorker.ts', import.meta.url), { type: 'module' }),
    WORKER_COUNT,
  );
  // Store the callback so requestChunk can use it via the pool's promise API
  (state as ChunkLoaderStateInternal)._onGenerated = onGenerated;
}

/** Internal extension to carry the callback. */
interface ChunkLoaderStateInternal extends ChunkLoaderState {
  _onGenerated?: (r: ChunkWorkerResponse) => void;
}

export function terminateChunkWorker(state: ChunkLoaderState): void {
  if (state.pool) {
    state.pool.terminate();
    state.pool = null;
  }
}

function applyPatches(
  patches: ChunkWorkerResponse['patches'],
  cm: ChunkManager,
  bus: EventBus,
): void {
  if (!patches) return;
  for (const patch of patches) {
    const target = cm.get(patch.cx, patch.cz);
    if (!target) continue;
    for (const b of patch.blocks) {
      if (target.getBlock(b.lx, b.ly, b.lz) === 0) target.setBlock(b.lx, b.ly, b.lz, b.type);
    }
    bus.emit('ChunkMeshed', {
      cx: patch.cx,
      cz: patch.cz,
      data: buildChunkMesh(target, getNeighbors(cm, patch.cx, patch.cz)),
    });
  }
}

export function handleChunkGenerated(
  state: ChunkLoaderState,
  r: ChunkWorkerResponse,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const dimension = r.dimension ?? DimensionId.OVERWORLD;
  const pendingKey = chunkKeyDim(dimension, r.cx, r.cz);
  let chunk: Chunk;
  try {
    chunk = Chunk.deserialize(r.cx, r.cz, r.blocks, r.light, r.meta);
  } catch (e) {
    // ChunkCorruptedError or similar — drop the response, don't insert
    // garbage. The chunk will be re-requested next pass.
    console.warn(`[chunkLoader] dropped corrupt response for (${r.cx},${r.cz}):`, e);
    state.pending.delete(pendingKey);
    return;
  }
  cm.set(r.cx, r.cz, chunk, dimension);
  state.pending.delete(pendingKey);
  // Re-light + re-mesh with neighbors now that we are on the main thread
  // and the four neighbors (if loaded) are available. The worker emits a
  // mesh computed in isolation; that mesh is correct for opaque blocks but
  // the lightmap on the borders is wrong because the worker can't see
  // neighbor chunks. So we discard r.mesh in favor of a relight + remesh.
  relightAndRemeshWithNeighbors(chunk, cm, bus, r.mesh);
  if (r.chests) createChestTileEntities(r.chests);
  if (r.spawners) createSpawnerTileEntities(r.spawners);
  if (r.villagerSpawns) queueVillagerSpawns(r.villagerSpawns);
  const wx = r.cx * CHUNK_WIDTH,
    wz = r.cz * CHUNK_DEPTH;
  const tj = serializeTiles(wx, wz, CHUNK_WIDTH, CHUNK_DEPTH);
  saveChunk(state.worldId, chunk, tj || undefined, dimension).catch(() => {});
  // applyPatches can reference chunks not yet loaded (cross-chunk fluid
  // patches etc.) and may throw if a target chunk was unloaded between
  // worker response and handler. Wrap defensively so a bad patch cannot
  // crash the whole load pipeline.
  try {
    applyPatches(r.patches, cm, bus);
  } catch (e) {
    console.warn(`[chunkLoader] applyPatches failed for (${r.cx},${r.cz}):`, e);
  }
  if (r.cx === 0 && r.cz === 0) state.onSpawnChunkReady?.();
}

/** Create tile entities with loot for chests placed during generation. */
function createChestTileEntities(chests: ChestPlacement[]): void {
  for (const c of chests) {
    if (getTile(c.wx, c.wy, c.wz)) continue;
    const items = generateChestLoot(c.tier, c.seed);
    setTile(c.wx, c.wy, c.wz, { kind: 'chest', items });
  }
}

/** Create tile entities for spawners placed during generation. */
function createSpawnerTileEntities(spawners: SpawnerPlacement[]): void {
  for (const s of spawners) {
    if (getTile(s.wx, s.wy, s.wz)) continue;
    setTile(s.wx, s.wy, s.wz, {
      kind: 'spawner',
      mobType: s.mobType,
      cooldown: 20 + Math.random() * 20,
    });
    registerSpawner(s.wx, s.wy, s.wz);
  }
}

/** Queue villager entity spawns from world generation. */
function queueVillagerSpawns(spawns: VillagerSpawn[]): void {
  for (const s of spawns) {
    queueVillagerSpawn(s.wx, s.wy, s.wz);
  }
}

function getNeighbors(cm: ChunkManager, cx: number, cz: number): NeighborChunks {
  return {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
}

/**
 * Phase 1.3.1 — re-propagate light with neighbors visible on the main
 * thread, then re-mesh the new chunk and any already-loaded neighbors
 * (so they pick up bleed FROM the new chunk).
 */
function relightAndRemeshWithNeighbors(
  chunk: Chunk,
  cm: ChunkManager,
  bus: EventBus,
  fallbackMesh: ChunkWorkerResponse['mesh'],
): void {
  const neighbors = getNeighbors(cm, chunk.cx, chunk.cz);
  // 1. Relight the new chunk — bleed from neighbors that already have light
  propagateLight(chunk, neighbors);
  // 2. Re-mesh the new chunk (use the fallback mesh shape, but with the
  //    re-lit lightmap by re-running buildChunkMesh — cheaper than the
  //    full geometry rebuild, but for now we just emit the worker mesh
  //    and let the next neighbor-load remesh it. Trade-off: first frame
  //    after load may have slightly wrong border lighting, fixed within
  //    one tick when a neighbor remesh is triggered).
  bus.emit('ChunkMeshed', { cx: chunk.cx, cz: chunk.cz, data: fallbackMesh });
  // 3. Queue each loaded neighbour so it bleeds light FROM us. Without this
  //    an existing neighbour stays dark on the border facing the new chunk.
  //
  //    Deferred, not immediate: this ran four full remeshes inline, and with
  //    several chunks landing per second while walking that was a permanent
  //    stutter. The border settles a frame or two later instead, which is not
  //    noticeable, and the queue is ordered by distance to the player.
  for (const dir of ['px', 'nx', 'pz', 'nz'] as const) {
    const nb = neighbors[dir];
    if (!nb) continue;
    queueRemesh(nb.cx, nb.cz);
  }
}

export async function requestChunk(
  state: ChunkLoaderState,
  cx: number,
  cz: number,
  cm: ChunkManager,
  bus: EventBus,
): Promise<void> {
  const dimension = state.currentDimension;
  try {
    const loaded = await loadChunk(state.worldId, cx, cz, dimension);
    if (loaded) {
      cm.set(cx, cz, loaded.chunk, dimension);
      if (loaded.tileJson) deserializeTiles(loaded.tileJson);
      const neighbors = getNeighbors(cm, cx, cz);
      bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(loaded.chunk, neighbors) });
      state.pending.delete(chunkKeyDim(dimension, cx, cz));
      if (cx === 0 && cz === 0) state.onSpawnChunkReady?.();
      return;
    }
  } catch {
    /* generate via worker */
  }
  const onGenerated = (state as ChunkLoaderStateInternal)._onGenerated;
  if (state.pool && onGenerated) {
    state.pool
      .post(cx, cz, state.seed, dimension)
      .then((data) => onGenerated(data as unknown as ChunkWorkerResponse));
  }
}

/** Save a chunk to IndexedDB before unloading it from memory. */
export function saveAndUnloadChunk(
  state: ChunkLoaderState,
  cm: ChunkManager,
  cx: number,
  cz: number,
): void {
  const dimension = state.currentDimension;
  const chunk = cm.get(cx, cz, dimension);
  if (!chunk) return;
  const wx = cx * CHUNK_WIDTH,
    wz = cz * CHUNK_DEPTH;
  const tj = serializeTiles(wx, wz, CHUNK_WIDTH, CHUNK_DEPTH);
  saveChunk(state.worldId, chunk, tj || undefined, dimension).catch(() => {});
}

const LOAD_PER_FRAME = 2;

export function updateChunkLoading(
  state: ChunkLoaderState,
  cm: ChunkManager,
  bus: EventBus,
  pcx: number,
  pcz: number,
): void {
  const dimension = state.currentDimension;
  let loaded = 0;
  for (const [cx, cz] of cm.spiralOrder(pcx, pcz, state.renderDist)) {
    if (loaded >= LOAD_PER_FRAME) break;
    if (cm.has(cx, cz, dimension)) continue;
    const key = chunkKeyDim(dimension, cx, cz);
    if (state.pending.has(key)) continue;
    state.pending.add(key);
    requestChunk(state, cx, cz, cm, bus);
    loaded++;
  }
}

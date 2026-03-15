import { ChunkManager } from './chunk/chunkManager';
import { Chunk } from './chunk/chunk';
import { buildChunkMesh } from './meshing/meshBuilder';
import type { NeighborChunks } from './meshing/greedyMesher';
import { loadChunk, saveChunk } from './storage/worldStorage';
import type { EventBus } from '../core/events/eventBus';
import type { ChunkWorkerResponse } from './workers/chunkWorker';

export interface ChunkLoaderState {
  pending: Set<string>;
  worker: Worker | null;
  seed: number;
  worldId: string;
  renderDist: number;
  onSpawnChunkReady?: () => void;
}

export function createChunkLoader(): ChunkLoaderState {
  return { pending: new Set(), worker: null, seed: 0, worldId: 'default', renderDist: 4 };
}

export function startChunkWorker(
  state: ChunkLoaderState,
  onGenerated: (r: ChunkWorkerResponse) => void,
): void {
  state.worker = new Worker(new URL('./workers/chunkWorker.ts', import.meta.url), {
    type: 'module',
  });
  state.worker.onmessage = (ev: MessageEvent<ChunkWorkerResponse>) => onGenerated(ev.data);
}

export function terminateChunkWorker(state: ChunkLoaderState): void {
  if (state.worker) {
    state.worker.terminate();
    state.worker = null;
  }
}

export function handleChunkGenerated(
  state: ChunkLoaderState,
  r: ChunkWorkerResponse,
  cm: ChunkManager,
  bus: EventBus,
): void {
  const chunk = Chunk.deserialize(r.cx, r.cz, r.blocks, r.light, r.meta);
  cm.set(r.cx, r.cz, chunk);
  state.pending.delete(`${r.cx},${r.cz}`);
  bus.emit('ChunkMeshed', { cx: r.cx, cz: r.cz, data: r.mesh });
  // Persist newly generated chunk to IndexedDB
  saveChunk(state.worldId, chunk).catch(() => {});

  // Apply patches to already-generated neighbor chunks
  if (r.patches) {
    for (const patch of r.patches) {
      const target = cm.get(patch.cx, patch.cz);
      if (!target) continue;
      for (const block of patch.blocks) {
        if (target.getBlock(block.lx, block.ly, block.lz) === 0) {
          target.setBlock(block.lx, block.ly, block.lz, block.type);
        }
      }
      const neighbors = getNeighbors(cm, patch.cx, patch.cz);
      bus.emit('ChunkMeshed', {
        cx: patch.cx,
        cz: patch.cz,
        data: buildChunkMesh(target, neighbors),
      });
    }
  }

  if (r.cx === 0 && r.cz === 0) state.onSpawnChunkReady?.();
}

function getNeighbors(cm: ChunkManager, cx: number, cz: number): NeighborChunks {
  return {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
}

export async function requestChunk(
  state: ChunkLoaderState,
  cx: number,
  cz: number,
  cm: ChunkManager,
  bus: EventBus,
): Promise<void> {
  try {
    const saved = await loadChunk(state.worldId, cx, cz);
    if (saved) {
      cm.set(cx, cz, saved);
      const neighbors = getNeighbors(cm, cx, cz);
      bus.emit('ChunkMeshed', { cx, cz, data: buildChunkMesh(saved, neighbors) });
      state.pending.delete(`${cx},${cz}`);
      if (cx === 0 && cz === 0) state.onSpawnChunkReady?.();
      return;
    }
  } catch {
    /* generate via worker */
  }
  state.worker?.postMessage({ cx, cz, seed: state.seed });
}

/** Save a chunk to IndexedDB before unloading it from memory. */
export function saveAndUnloadChunk(
  state: ChunkLoaderState,
  cm: ChunkManager,
  cx: number,
  cz: number,
): void {
  const chunk = cm.get(cx, cz);
  if (chunk) saveChunk(state.worldId, chunk).catch(() => {});
}

const LOAD_PER_FRAME = 2;

export function updateChunkLoading(
  state: ChunkLoaderState,
  cm: ChunkManager,
  bus: EventBus,
  pcx: number,
  pcz: number,
): void {
  let loaded = 0;
  for (const [cx, cz] of cm.spiralOrder(pcx, pcz, state.renderDist)) {
    if (loaded >= LOAD_PER_FRAME) break;
    if (cm.has(cx, cz)) continue;
    const key = `${cx},${cz}`;
    if (state.pending.has(key)) continue;
    state.pending.add(key);
    requestChunk(state, cx, cz, cm, bus);
    loaded++;
  }
}

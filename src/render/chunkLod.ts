/**
 * @file chunkLod.ts
 * @description Distance-based chunk LOD selection, rebuilding full or LOD meshes a few chunks per frame
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { buildChunkMesh, type SplitMeshData, type MeshData } from '../world/meshing/meshBuilder';
import { buildLodMesh } from '../world/meshing/lodMesher';
import { getNeighbors } from '../world/chunk/chunkAccess';
import type { ChunkMeshManagerState } from './chunkMeshManager';

const LOD_THRESHOLD = 4; // chunks; <= 4 = LOD 0, > 4 = LOD 1

/**
 * Full-detail rebuilds allowed per frame.
 *
 * Deliberately 1. Promoting a chunk back to LOD 0 runs the full mesher, which
 * the project bench puts at 8-38 ms; at the previous budget of 4 a single
 * frame could spend over 100 ms in here. Crossing a chunk boundary flips a
 * whole ring of chunks at once, so this path is hit in bursts — exactly when
 * a frame spike is most visible.
 */
const MAX_LOD_UPDATES_PER_FRAME = 1;

/**
 * Parse "cx,cz" without memoising.
 *
 * There used to be a module-level cache here that was never cleared, so it
 * grew by one entry and one tuple for every chunk ever visited. Two parseInt
 * calls per chunk per frame are far cheaper than that leak.
 */
function parseChunkKey(key: string): [number, number] {
  const sep = key.indexOf(',');
  return [parseInt(key, 10), parseInt(key.substring(sep + 1), 10)];
}

const EMPTY_MESH: MeshData = {
  positions: new Float32Array(0),
  normals: new Float32Array(0),
  uvs: new Float32Array(0),
  colors: new Float32Array(0),
  indices: new Uint32Array(0),
  ao: new Float32Array(0),
  light: new Float32Array(0),
  animTypes: new Float32Array(0),
  tileIndices: new Float32Array(0),
  vertCount: 0,
  indexCount: 0,
};

export function getLodLevel(cx: number, cz: number, playerPos: { x: number; z: number }): 0 | 1 {
  const pcx = Math.floor(playerPos.x / CHUNK_WIDTH);
  const pcz = Math.floor(playerPos.z / CHUNK_DEPTH);
  const dist = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
  return dist > LOD_THRESHOLD ? 1 : 0;
}

function buildLodSplitMesh(cm: ChunkManager, cx: number, cz: number): SplitMeshData | null {
  const chunk = cm.get(cx, cz);
  if (!chunk) return null;
  const raw = buildLodMesh(chunk);
  return { opaque: raw as MeshData, water: EMPTY_MESH };
}

function buildFullSplitMesh(cm: ChunkManager, cx: number, cz: number): SplitMeshData | null {
  const chunk = cm.get(cx, cz);
  if (!chunk) return null;
  return buildChunkMesh(chunk, getNeighbors(cm, cx, cz));
}

export function updateLodLevels(
  state: ChunkMeshManagerState,
  cm: ChunkManager,
  playerPos: { x: number; y: number; z: number },
): void {
  let updated = 0;
  for (const [key] of state.meshes) {
    if (updated >= MAX_LOD_UPDATES_PER_FRAME) break;
    const [cx, cz] = parseChunkKey(key);
    const newLod = getLodLevel(cx, cz, playerPos);
    const curLod = state.lodLevels.get(key) ?? 0;
    if (newLod === curLod) continue;
    const data = newLod === 1 ? buildLodSplitMesh(cm, cx, cz) : buildFullSplitMesh(cm, cx, cz);
    if (!data) continue;
    state.pendingMeshes.set(key, data);
    state.lodLevels.set(key, newLod);
    updated++;
  }
}

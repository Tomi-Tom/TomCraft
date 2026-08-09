/**
 * @file chunkLod.ts
 * @description Distance-based chunk LOD selection, rebuilding full or LOD meshes a few chunks per frame
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';
import type { ChunkManager } from '../world/chunk/chunkManager';
import { buildChunkMesh, type SplitMeshData, type MeshData } from '../world/meshing/meshBuilder';
import { buildLodMesh } from '../world/meshing/lodMesher';
import type { NeighborChunks } from '../world/meshing/greedyMesher';
import type { ChunkMeshManagerState } from './chunkMeshManager';

const LOD_THRESHOLD = 4; // chunks; <= 4 = LOD 0, > 4 = LOD 1
const MAX_LOD_UPDATES_PER_FRAME = 4;

const _coordCache = new Map<string, [number, number]>();

function parseChunkKey(key: string): [number, number] {
  let coords = _coordCache.get(key);
  if (!coords) {
    const sep = key.indexOf(',');
    coords = [parseInt(key, 10), parseInt(key.substring(sep + 1), 10)];
    _coordCache.set(key, coords);
  }
  return coords;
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
  const neighbors: NeighborChunks = {
    px: cm.get(cx + 1, cz) ?? undefined,
    nx: cm.get(cx - 1, cz) ?? undefined,
    pz: cm.get(cx, cz + 1) ?? undefined,
    nz: cm.get(cx, cz - 1) ?? undefined,
  };
  return buildChunkMesh(chunk, neighbors);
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

import * as THREE from 'three';
import type { EventBus } from '../core/events/eventBus';
import type { SplitMeshData, MeshData } from '../world/meshing/meshBuilder';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';
import { getLodLevel } from './chunkLod';

const MAX_DIRTY_PER_FRAME = 8;
const _chunkCenter = new THREE.Vector3();

export interface ChunkMeshEvent {
  cx: number;
  cz: number;
  data: SplitMeshData;
}

interface ChunkMeshPair {
  opaque: THREE.Mesh;
  water: THREE.Mesh | null;
}
const FADE_DURATION = 0.2,
  FADE_START_SCALE = 0.8;

export interface ChunkMeshManagerState {
  meshes: Map<string, ChunkMeshPair>;
  pendingMeshes: Map<string, SplitMeshData>;
  lodLevels: Map<string, number>;
  fadingChunks: Map<string, number>;
  unsubscribe: () => void;
}

function chunkKey(cx: number, cz: number): string {
  return `${cx},${cz}`;
}

export function createChunkMeshManager(
  eventBus: EventBus,
  _scene: THREE.Scene,
  _material: THREE.ShaderMaterial,
): ChunkMeshManagerState {
  const meshes = new Map<string, ChunkMeshPair>();
  const pendingMeshes = new Map<string, SplitMeshData>();
  const lodLevels = new Map<string, number>();

  const unsub = eventBus.on<ChunkMeshEvent>('ChunkMeshed', (ev) => {
    pendingMeshes.set(chunkKey(ev.cx, ev.cz), ev.data);
  });

  const fadingChunks = new Map<string, number>();
  return { meshes, pendingMeshes, lodLevels, fadingChunks, unsubscribe: unsub };
}

function chunkSortKey(
  cx: number,
  cz: number,
  frustum: THREE.Frustum | undefined,
  px: number,
  pz: number,
): [boolean, number] {
  let inFrustum = true;
  if (frustum) {
    _chunkCenter.set(cx * CHUNK_WIDTH + 8, 32, cz * CHUNK_DEPTH + 8);
    inFrustum = frustum.containsPoint(_chunkCenter);
  }
  const dx = cx * CHUNK_WIDTH + 8 - px;
  const dz = cz * CHUNK_DEPTH + 8 - pz;
  return [inFrustum, dx * dx + dz * dz];
}

function sortEntries(
  entries: [string, SplitMeshData][],
  playerPos?: { x: number; y: number; z: number },
  frustum?: THREE.Frustum,
): void {
  if (entries.length <= 1 || (!playerPos && !frustum)) return;
  const px = playerPos?.x ?? 0,
    pz = playerPos?.z ?? 0;
  entries.sort(([keyA], [keyB]) => {
    const [cxA, czA] = keyA.split(',').map(Number);
    const [cxB, czB] = keyB.split(',').map(Number);
    const [ifA, distA] = chunkSortKey(cxA, czA, frustum, px, pz);
    const [ifB, distB] = chunkSortKey(cxB, czB, frustum, px, pz);
    if (ifA !== ifB) return ifA ? -1 : 1;
    return distA - distB;
  });
}

export function processPendingMeshes(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  opaqueMaterial: THREE.ShaderMaterial,
  waterMaterial: THREE.ShaderMaterial,
  playerPos?: { x: number; y: number; z: number },
  frustum?: THREE.Frustum,
): void {
  const entries = Array.from(state.pendingMeshes.entries());
  sortEntries(entries, playerPos, frustum);
  let built = 0;
  for (const [key, data] of entries) {
    if (built >= MAX_DIRTY_PER_FRAME) break;
    state.pendingMeshes.delete(key);
    if (playerPos && !state.lodLevels.has(key)) {
      const [cx, cz] = key.split(',').map(Number);
      state.lodLevels.set(key, getLodLevel(cx, cz, playerPos));
    }
    rebuildChunkMesh(state, scene, opaqueMaterial, waterMaterial, key, data);
    built++;
  }
}

function buildMesh(
  geo: THREE.BufferGeometry,
  mat: THREE.ShaderMaterial,
  x: number,
  z: number,
  shadow: boolean,
  order: number,
): THREE.Mesh {
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, 0, z);
  m.frustumCulled = true;
  m.castShadow = shadow;
  m.receiveShadow = true;
  m.renderOrder = order;
  return m;
}

function rebuildChunkMesh(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  opaqueMat: THREE.ShaderMaterial,
  waterMat: THREE.ShaderMaterial,
  key: string,
  data: SplitMeshData,
): void {
  removeChunkMesh(state, scene, key);
  const [cx, cz] = key.split(',').map(Number);
  const px = cx * CHUNK_WIDTH,
    pz = cz * CHUNK_DEPTH;

  const opaque = buildMesh(createGeometry(data.opaque), opaqueMat, px, pz, true, 0);
  scene.add(opaque);

  let water: THREE.Mesh | null = null;
  if (data.water.vertCount > 0) {
    water = buildMesh(createGeometry(data.water), waterMat, px, pz, false, 1);
    scene.add(water);
  }
  opaque.scale.y = FADE_START_SCALE;
  if (water) water.scale.y = FADE_START_SCALE;
  state.fadingChunks.set(key, 0);
  state.meshes.set(key, { opaque, water });
}

function createGeometry(data: MeshData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  geo.setAttribute('ao', new THREE.BufferAttribute(data.ao, 1));
  geo.setAttribute('blockLight', new THREE.BufferAttribute(data.light, 1));
  geo.setAttribute('animType', new THREE.BufferAttribute(data.animTypes, 1));
  geo.setAttribute('tileIndex', new THREE.BufferAttribute(data.tileIndices, 1));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  return geo;
}

export function updateChunkFades(state: ChunkMeshManagerState, dt: number): void {
  for (const [key, elapsed] of state.fadingChunks) {
    const t = Math.min((elapsed + dt) / FADE_DURATION, 1);
    const s = FADE_START_SCALE + (1 - FADE_START_SCALE) * t;
    const pair = state.meshes.get(key);
    if (pair) {
      pair.opaque.scale.y = s;
      if (pair.water) pair.water.scale.y = s;
    }
    if (t >= 1) state.fadingChunks.delete(key);
    else state.fadingChunks.set(key, elapsed + dt);
  }
}

export function removeChunkMesh(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  key: string,
): void {
  const existing = state.meshes.get(key);
  if (existing) {
    scene.remove(existing.opaque);
    existing.opaque.geometry.dispose();
    if (existing.water) {
      scene.remove(existing.water);
      existing.water.geometry.dispose();
    }
    state.meshes.delete(key);
    state.fadingChunks.delete(key);
  }
}

export function removeChunkAt(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  cx: number,
  cz: number,
): void {
  const key = chunkKey(cx, cz);
  removeChunkMesh(state, scene, key);
  state.lodLevels.delete(key);
}

export function disposeAll(state: ChunkMeshManagerState, scene: THREE.Scene): void {
  for (const [key] of state.meshes) removeChunkMesh(state, scene, key);
  state.pendingMeshes.clear();
  state.lodLevels.clear();
  state.fadingChunks.clear();
  state.unsubscribe();
}

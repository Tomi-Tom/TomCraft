import * as THREE from 'three';
import type { EventBus } from '../core/events/eventBus';
import type { SplitMeshData, MeshData } from '../world/meshing/meshBuilder';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';

const MAX_DIRTY_PER_FRAME = 8;

export interface ChunkMeshEvent {
  cx: number;
  cz: number;
  data: SplitMeshData;
}

interface ChunkMeshPair {
  opaque: THREE.Mesh;
  water: THREE.Mesh | null;
}

export interface ChunkMeshManagerState {
  meshes: Map<string, ChunkMeshPair>;
  pendingMeshes: Map<string, SplitMeshData>;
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

  const unsub = eventBus.on<ChunkMeshEvent>('ChunkMeshed', (ev) => {
    pendingMeshes.set(chunkKey(ev.cx, ev.cz), ev.data);
  });

  return { meshes, pendingMeshes, unsubscribe: unsub };
}

export function processPendingMeshes(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  opaqueMaterial: THREE.ShaderMaterial,
  waterMaterial: THREE.ShaderMaterial,
): void {
  let built = 0;
  for (const [key, data] of state.pendingMeshes) {
    if (built >= MAX_DIRTY_PER_FRAME) break;
    state.pendingMeshes.delete(key);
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
  state.meshes.set(key, { opaque, water });
}

function createGeometry(data: MeshData): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(data.uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  geo.setAttribute('ao', new THREE.BufferAttribute(data.ao, 1));
  geo.setAttribute('tileIndex', new THREE.BufferAttribute(data.tileIndices, 1));
  geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
  return geo;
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
  }
}

export function removeChunkAt(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  cx: number,
  cz: number,
): void {
  removeChunkMesh(state, scene, chunkKey(cx, cz));
}

export function disposeAll(state: ChunkMeshManagerState, scene: THREE.Scene): void {
  for (const [key] of state.meshes) {
    removeChunkMesh(state, scene, key);
  }
  state.pendingMeshes.clear();
  state.unsubscribe();
}

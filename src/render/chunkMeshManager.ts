import * as THREE from 'three';
import type { EventBus } from '../core/events/eventBus';
import type { MeshData } from '../world/meshing/meshBuilder';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../core/utils/constants';

const MAX_DIRTY_PER_FRAME = 8;

export interface ChunkMeshEvent {
  cx: number;
  cz: number;
  data: MeshData;
}

export interface ChunkMeshManagerState {
  meshes: Map<string, THREE.Mesh>;
  pendingMeshes: Map<string, MeshData>;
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
  const meshes = new Map<string, THREE.Mesh>();
  const pendingMeshes = new Map<string, MeshData>();

  const unsub = eventBus.on<ChunkMeshEvent>('ChunkMeshed', (ev) => {
    pendingMeshes.set(chunkKey(ev.cx, ev.cz), ev.data);
  });

  return { meshes, pendingMeshes, unsubscribe: unsub };
}

export function processPendingMeshes(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  material: THREE.ShaderMaterial,
): void {
  let built = 0;
  for (const [key, data] of state.pendingMeshes) {
    if (built >= MAX_DIRTY_PER_FRAME) break;
    state.pendingMeshes.delete(key);
    rebuildChunkMesh(state, scene, material, key, data);
    built++;
  }
}

function rebuildChunkMesh(
  state: ChunkMeshManagerState,
  scene: THREE.Scene,
  material: THREE.ShaderMaterial,
  key: string,
  data: MeshData,
): void {
  removeChunkMesh(state, scene, key);

  const geo = createGeometry(data);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  const mesh = new THREE.Mesh(geo, material);
  const [cx, cz] = key.split(',').map(Number);
  mesh.position.set(cx * CHUNK_WIDTH, 0, cz * CHUNK_DEPTH);
  mesh.frustumCulled = true;
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  state.meshes.set(key, mesh);
  scene.add(mesh);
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
    scene.remove(existing);
    existing.geometry.dispose();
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

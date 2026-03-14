// ─── ItemDropRenderer — 3D spinning cubes for dropped items ──────────────────
import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { itemDrops } from '../../gameplay/components/itemDrop';
import { getAtlasIndex } from '../../world/block/blockRegistry';
import { BLOCKS_PER_ROW, NET_COLS, NET_ROWS, N_BLOCK_ROWS } from '../textureAtlas';

export interface ItemDropRenderState {
  scene: THREE.Scene;
  material: THREE.MeshBasicMaterial;
  meshes: Map<Entity, THREE.Mesh>;
  spinAngles: Map<Entity, number>;
}

export function createItemDropRenderer(
  scene: THREE.Scene,
  atlas: THREE.Texture,
): ItemDropRenderState {
  const mat = new THREE.MeshBasicMaterial({ map: atlas });
  mat.map!.magFilter = THREE.NearestFilter;
  mat.map!.minFilter = THREE.NearestFilter;
  return { scene, material: mat, meshes: new Map(), spinAngles: new Map() };
}

export function updateItemDropRenderer(
  state: ItemDropRenderState,
  ecs: EcsWorld,
  dt: number,
): void {
  removeDeadEntities(state, ecs);
  syncDropMeshes(state, ecs, dt);
}

function removeDeadEntities(state: ItemDropRenderState, ecs: EcsWorld): void {
  for (const [entity, mesh] of state.meshes) {
    if (!ecs.isAlive(entity) || !itemDrops.has(entity)) {
      state.scene.remove(mesh);
      mesh.geometry.dispose();
      state.meshes.delete(entity);
      state.spinAngles.delete(entity);
    }
  }
}

function syncDropMeshes(
  state: ItemDropRenderState,
  ecs: EcsWorld,
  dt: number,
): void {
  for (const entity of ecs.allEntities()) {
    const drop = itemDrops.get(entity);
    const tf = transforms.get(entity);
    if (!drop || !tf) continue;
    let mesh = state.meshes.get(entity);
    if (!mesh) {
      mesh = buildDropMesh(state.material, drop.blockType);
      state.scene.add(mesh);
      state.meshes.set(entity, mesh);
      state.spinAngles.set(entity, 0);
    }
    updateDropTransform(state, entity, mesh, tf, drop.bobOffset, dt);
  }
}

function updateDropTransform(
  state: ItemDropRenderState,
  entity: Entity,
  mesh: THREE.Mesh,
  tf: { x: number; y: number; z: number },
  bobPhase: number,
  dt: number,
): void {
  const bob = Math.sin(bobPhase) * 0.1;
  mesh.position.set(tf.x, tf.y + bob, tf.z);
  const angle = (state.spinAngles.get(entity) ?? 0) + dt * 1.5;
  state.spinAngles.set(entity, angle);
  mesh.rotation.y = angle;
}

function buildDropMesh(
  material: THREE.MeshBasicMaterial,
  blockType: number,
): THREE.Mesh {
  const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  applyFrontFaceUVs(geo, blockType);
  return new THREE.Mesh(geo, material);
}

function applyFrontFaceUVs(geo: THREE.BoxGeometry, blockType: number): void {
  const idx = getAtlasIndex(blockType);
  if (idx < 0) return;
  const uvs = computeFrontFaceUV(idx);
  setAllFaceUVs(geo, uvs);
}

function computeFrontFaceUV(
  idx: number,
): [number, number, number, number] {
  const cellCol = idx % BLOCKS_PER_ROW;
  const cellRow = Math.floor(idx / BLOCKS_PER_ROW);
  const atlasW = BLOCKS_PER_ROW * NET_COLS;
  const atlasH = N_BLOCK_ROWS * NET_ROWS;
  const u0 = (cellCol * NET_COLS + 1) / atlasW;
  const v0 = (cellRow * NET_ROWS + 1) / atlasH;
  const u1 = (cellCol * NET_COLS + 2) / atlasW;
  const v1 = (cellRow * NET_ROWS + 2) / atlasH;
  return [u0, v0, u1, v1];
}

function setAllFaceUVs(
  geo: THREE.BoxGeometry,
  [u0, v0, u1, v1]: [number, number, number, number],
): void {
  const uv = geo.getAttribute('uv');
  // BoxGeometry has 6 faces, 4 verts each = 24 verts
  for (let i = 0; i < 24; i += 4) {
    uv.setXY(i, u0, v0);
    uv.setXY(i + 1, u1, v0);
    uv.setXY(i + 2, u0, v1);
    uv.setXY(i + 3, u1, v1);
  }
  uv.needsUpdate = true;
}

export function disposeItemDropRenderer(state: ItemDropRenderState): void {
  for (const [, mesh] of state.meshes) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
  }
  state.meshes.clear();
  state.spinAngles.clear();
  state.material.dispose();
}

/**
 * @file itemDropRenderer.ts
 * @description Spinning bobbing cubes for dropped-item entities, UV-mapped from the block atlas
 * @author Tomi-Tom
 */

// ─── ItemDropRenderer — 3D spinning cubes for dropped items ──────────────────
import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { itemDrops } from '../../gameplay/components/itemDrop';
import { BlockType } from '../../world/block/blockType';
import { getFaceTextureIndex, TEXTURES_PER_ROW, N_BLOCK_ROWS } from '../textureAtlas';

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
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestFilter;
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

function syncDropMeshes(state: ItemDropRenderState, ecs: EcsWorld, dt: number): void {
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
  const angle = (state.spinAngles.get(entity) ?? 0) + dt;
  state.spinAngles.set(entity, angle);
  const bob = Math.sin(angle * Math.PI + bobPhase) * 0.1;
  mesh.position.set(tf.x, tf.y + bob, tf.z);
  mesh.rotation.y = angle;
}

function buildDropMesh(material: THREE.MeshBasicMaterial, blockType: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
  applyFrontFaceUVs(geo, blockType);
  return new THREE.Mesh(geo, material);
}

function applyFrontFaceUVs(geo: THREE.BoxGeometry, blockType: number): void {
  const texIdx = getFaceTextureIndex(blockType as BlockType, 2);
  const col = texIdx % TEXTURES_PER_ROW;
  const row = Math.floor(texIdx / TEXTURES_PER_ROW);
  const u0 = col / TEXTURES_PER_ROW;
  const v0 = row / N_BLOCK_ROWS;
  const u1 = (col + 1) / TEXTURES_PER_ROW;
  const v1 = (row + 1) / N_BLOCK_ROWS;
  setAllFaceUVs(geo, [u0, v0, u1, v1]);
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

/**
 * Drop every rendered item, keeping the renderer usable.
 *
 * The material is created once with the renderer and is deliberately not
 * disposed: the same state object serves every play session.
 */
export function resetItemDropRenderer(state: ItemDropRenderState): void {
  for (const [, mesh] of state.meshes) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
  }
  state.meshes.clear();
  state.spinAngles.clear();
}

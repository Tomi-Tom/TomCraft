/**
 * @file fallingBlockRenderer.ts
 * @description Syncs falling-block entities to atlas-textured cube meshes, creating and disposing per entity
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { fallingBlocks } from '../../gameplay/components/fallingBlock';
import { BlockType } from '../../world/block/blockType';
import { getFaceTextureIndex, TEXTURES_PER_ROW, N_BLOCK_ROWS } from '../textureAtlas';

export interface FallingBlockRenderState {
  scene: THREE.Scene;
  material: THREE.MeshBasicMaterial;
  meshes: Map<Entity, THREE.Mesh>;
}

export function createFallingBlockRenderer(
  scene: THREE.Scene,
  atlas: THREE.Texture,
): FallingBlockRenderState {
  const mat = new THREE.MeshBasicMaterial({ map: atlas });
  atlas.magFilter = THREE.NearestFilter;
  atlas.minFilter = THREE.NearestFilter;
  return { scene, material: mat, meshes: new Map() };
}

export function updateFallingBlockRenderer(state: FallingBlockRenderState, ecs: EcsWorld): void {
  // Remove dead
  for (const [entity, mesh] of state.meshes) {
    if (!ecs.isAlive(entity) || !fallingBlocks.has(entity)) {
      state.scene.remove(mesh);
      mesh.geometry.dispose();
      state.meshes.delete(entity);
    }
  }

  // Sync
  for (const entity of ecs.allEntities()) {
    const fb = fallingBlocks.get(entity);
    const tf = transforms.get(entity);
    if (!fb || !tf) continue;

    let mesh = state.meshes.get(entity);
    if (!mesh) {
      mesh = buildBlockMesh(state.material, fb.blockType);
      state.scene.add(mesh);
      state.meshes.set(entity, mesh);
    }
    mesh.position.set(tf.x - 0.5, tf.y, tf.z - 0.5);
  }
}

function buildBlockMesh(material: THREE.MeshBasicMaterial, blockType: number): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1, 1, 1);
  // Offset geometry so block origin is at bottom
  geo.translate(0.5, 0.5, 0.5);
  applyUVs(geo, blockType);
  return new THREE.Mesh(geo, material);
}

function applyUVs(geo: THREE.BoxGeometry, blockType: number): void {
  // Use front face texture index from the flat atlas
  const texIdx = getFaceTextureIndex(blockType as BlockType, 2);
  const col = texIdx % TEXTURES_PER_ROW;
  const row = Math.floor(texIdx / TEXTURES_PER_ROW);
  const u0 = col / TEXTURES_PER_ROW;
  const v0 = row / N_BLOCK_ROWS;
  const u1 = (col + 1) / TEXTURES_PER_ROW;
  const v1 = (row + 1) / N_BLOCK_ROWS;
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < 24; i += 4) {
    uv.setXY(i, u0, v0);
    uv.setXY(i + 1, u1, v0);
    uv.setXY(i + 2, u0, v1);
    uv.setXY(i + 3, u1, v1);
  }
  uv.needsUpdate = true;
}

/**
 * Drop every rendered falling block, keeping the renderer usable.
 * The shared material outlives the session, so it is not disposed here.
 */
export function resetFallingBlockRenderer(state: FallingBlockRenderState): void {
  for (const [, mesh] of state.meshes) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
  }
  state.meshes.clear();
}

import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { fallingBlocks } from '../../gameplay/components/fallingBlock';
import { getAtlasIndex } from '../../world/block/blockRegistry';
import { BLOCKS_PER_ROW, NET_COLS, NET_ROWS, N_BLOCK_ROWS } from '../textureAtlas';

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
  const idx = getAtlasIndex(blockType);
  if (idx < 0) return;
  const cellCol = idx % BLOCKS_PER_ROW;
  const cellRow = Math.floor(idx / BLOCKS_PER_ROW);
  const atlasW = BLOCKS_PER_ROW * NET_COLS;
  const atlasH = N_BLOCK_ROWS * NET_ROWS;
  const u0 = (cellCol * NET_COLS + 1) / atlasW;
  const v0 = (cellRow * NET_ROWS + 1) / atlasH;
  const u1 = (cellCol * NET_COLS + 2) / atlasW;
  const v1 = (cellRow * NET_ROWS + 2) / atlasH;
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < 24; i += 4) {
    uv.setXY(i, u0, v0);
    uv.setXY(i + 1, u1, v0);
    uv.setXY(i + 2, u0, v1);
    uv.setXY(i + 3, u1, v1);
  }
  uv.needsUpdate = true;
}

export function disposeFallingBlockRenderer(state: FallingBlockRenderState): void {
  for (const [, mesh] of state.meshes) {
    state.scene.remove(mesh);
    mesh.geometry.dispose();
  }
  state.meshes.clear();
  state.material.dispose();
}

import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { getAtlasIndex } from '../../world/block/blockRegistry';
import { isToolItem } from '../../gameplay/systems/toolDefs';
import { getAtlasCanvas, BLOCKS_PER_ROW, NET_COLS, NET_ROWS } from '../textureAtlas';
import { inputState } from '../../gameplay/components/inputState';
import { queryEntities } from '../../core/ecs/query';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import { getBreakProgress } from '../../gameplay/systems/blockInteraction';

const TILE = 32;
const HOTBAR_OFF = 27;

export interface FirstPersonHandState {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  armGroup: THREE.Group;
  blockMesh: THREE.Mesh | null;
  currentBlock: number;
  swingPhase: number;
  bobPhase: number;
  atlas: THREE.CanvasTexture | null;
}

export function createFirstPersonHand(): FirstPersonHandState {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dirLight = new THREE.DirectionalLight(0xffffff, 0.6);
  dirLight.position.set(1, 2, 1);
  scene.add(dirLight);
  const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 10);
  const armGroup = createArm(scene);
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
  });
  return {
    scene,
    camera,
    armGroup,
    blockMesh: null,
    currentBlock: -1,
    swingPhase: 0,
    bobPhase: 0,
    atlas: null,
  };
}

function createArm(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xd4a373 });
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.5, 0.15), skinMat);
  arm.position.set(0, -0.15, 0);
  group.add(arm);
  group.position.set(0.45, -0.4, -0.6);
  group.rotation.set(-0.1, -0.3, 0.1);
  scene.add(group);
  return group;
}

function getHeldBlock(_ecs: EcsWorld): number {
  const ps = queryEntities([playerTags, inventories]);
  if (ps.length === 0) return BlockType.AIR;
  const inv = inventories.get(ps[0]);
  return inv?.slots[HOTBAR_OFF + inputState.hotbarSlot]?.type ?? BlockType.AIR;
}

function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const idx = getAtlasIndex(blockType as BlockType);
  const cellCol = idx % BLOCKS_PER_ROW;
  const cellRow = Math.floor(idx / BLOCKS_PER_ROW);
  const tex = extractBlockTexture(atlasCanvas, cellCol, cellRow);
  const mat = new THREE.MeshLambertMaterial({ map: tex });
  const geo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0, 0.12, -0.06);
  return mesh;
}

function extractBlockTexture(
  atlas: HTMLCanvasElement,
  cellCol: number,
  cellRow: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TILE * 2;
  c.height = TILE * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);
  ctx.imageSmoothingEnabled = false;
  const sx = (cellCol * NET_COLS + 1) * TILE;
  const sy = (cellRow * NET_ROWS + 1) * TILE;
  ctx.drawImage(atlas, sx, sy, TILE, TILE, 0, 0, TILE * 2, TILE * 2);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function getToolColor(blockType: number): number {
  if (blockType >= 50 && blockType <= 53) return 0xb8956a;
  if (blockType >= 54 && blockType <= 57) return 0x888888;
  if (blockType >= 58 && blockType <= 61) return 0xcccccc;
  if (blockType >= 62 && blockType <= 65) return 0xffd700;
  if (blockType >= 66 && blockType <= 69) return 0x55ffff;
  return 0xb8956a;
}

function createToolMesh(blockType: number): THREE.Mesh {
  const color = getToolColor(blockType);
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.3, 0.04),
    new THREE.MeshLambertMaterial({ color: 0x8b6914 }),
  );
  group.add(handle);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.1, 0.04),
    new THREE.MeshLambertMaterial({ color }),
  );
  head.position.y = 0.18;
  group.add(head);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01));
  mesh.visible = false;
  mesh.add(group);
  mesh.position.set(0, 0.1, -0.06);
  mesh.rotation.z = -0.4;
  return mesh;
}

export function updateFirstPersonHand(
  state: FirstPersonHandState,
  ecs: EcsWorld,
  dt: number,
): void {
  const held = getHeldBlock(ecs);
  if (held !== state.currentBlock) updateHeldItem(state, held);
  animateHand(state, dt);
}

function updateHeldItem(state: FirstPersonHandState, blockType: number): void {
  state.currentBlock = blockType;
  if (state.blockMesh) {
    state.armGroup.remove(state.blockMesh);
    state.blockMesh = null;
  }
  if (blockType === BlockType.AIR) return;
  if (!state.atlas) {
    const c = getAtlasCanvas();
    if (c) state.atlas = new THREE.CanvasTexture(c);
  }
  if (isToolItem(blockType)) {
    state.blockMesh = createToolMesh(blockType);
  } else if (state.atlas && getAtlasIndex(blockType as BlockType) >= 0) {
    const c = getAtlasCanvas();
    if (c) state.blockMesh = createBlockMesh(blockType, c);
  }
  if (state.blockMesh) state.armGroup.add(state.blockMesh);
}

function animateHand(state: FirstPersonHandState, dt: number): void {
  const bp = getBreakProgress();
  const attacking = inputState.attack && bp > 0;
  if (attacking) {
    state.swingPhase += dt * 12;
    const swing = Math.sin(state.swingPhase) * 0.6;
    state.armGroup.rotation.x = -0.1 + swing;
  } else {
    state.swingPhase = 0;
    state.bobPhase += dt * 2;
    const bob = Math.sin(state.bobPhase) * 0.01;
    state.armGroup.rotation.x = -0.1 + bob;
  }
  state.armGroup.position.y = -0.4 + Math.sin(state.bobPhase * 0.7) * 0.005;
}

export function disposeFirstPersonHand(state: FirstPersonHandState): void {
  if (state.blockMesh) state.armGroup.remove(state.blockMesh);
  state.scene.clear();
}

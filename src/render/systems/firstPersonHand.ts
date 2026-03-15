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
  swingVel: number;
  bobPhase: number;
  atlas: THREE.CanvasTexture | null;
}

function skin(c: number, w: number, h: number, d: number, y: number): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshLambertMaterial({ color: c }),
  );
  m.position.y = y;
  return m;
}

export function createFirstPersonHand(): FirstPersonHandState {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const dir = new THREE.DirectionalLight(0xffffff, 0.6);
  dir.position.set(1, 2, 1);
  scene.add(dir);
  const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.01, 10);
  const armGroup = buildArmMesh(scene);
  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  return {
    scene,
    camera,
    armGroup,
    blockMesh: null,
    currentBlock: -1,
    swingPhase: 0,
    swingVel: 0,
    bobPhase: 0,
    atlas: null,
  };
}

function buildArmMesh(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();
  g.add(skin(0x3cb0c8, 0.19, 0.22, 0.19, -0.05)); // sleeve
  g.add(skin(0xc8a882, 0.16, 0.18, 0.16, -0.2)); // upper forearm
  g.add(skin(0xbf9e78, 0.14, 0.16, 0.14, -0.37)); // lower forearm
  const hand = skin(0xd4ad8a, 0.13, 0.1, 0.15, -0.49); // hand/fist
  hand.position.z = -0.01;
  g.add(hand);
  g.position.set(0.42, -0.38, -0.55);
  g.rotation.set(-0.15, -0.35, 0.15);
  scene.add(g);
  return g;
}

function getHeldBlock(_ecs: EcsWorld): number {
  const ps = queryEntities([playerTags, inventories]);
  if (ps.length === 0) return BlockType.AIR;
  const inv = inventories.get(ps[0]);
  return inv?.slots[HOTBAR_OFF + inputState.hotbarSlot]?.type ?? BlockType.AIR;
}

function extractBlockTexture(
  atlas: HTMLCanvasElement,
  col: number,
  row: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = TILE * 2;
  c.height = TILE * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(
    atlas,
    (col * NET_COLS + 1) * TILE,
    (row * NET_ROWS + 1) * TILE,
    TILE,
    TILE,
    0,
    0,
    TILE * 2,
    TILE * 2,
  );
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const idx = getAtlasIndex(blockType as BlockType);
  const tex = extractBlockTexture(
    atlasCanvas,
    idx % BLOCKS_PER_ROW,
    Math.floor(idx / BLOCKS_PER_ROW),
  );
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.22, 0.22),
    new THREE.MeshLambertMaterial({ map: tex }),
  );
  mesh.position.set(0, -0.36, -0.06);
  return mesh;
}

function getToolColor(bt: number): number {
  if (bt >= 50 && bt <= 53) return 0xb8956a;
  if (bt >= 54 && bt <= 57) return 0x888888;
  if (bt >= 58 && bt <= 61) return 0xcccccc;
  if (bt >= 62 && bt <= 65) return 0xffd700;
  if (bt >= 66 && bt <= 69) return 0x55ffff;
  return 0xb8956a;
}

function createToolMesh(blockType: number): THREE.Mesh {
  const group = new THREE.Group();
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.3, 0.04),
    new THREE.MeshLambertMaterial({ color: 0x8b6914 }),
  );
  group.add(handle);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.1, 0.04),
    new THREE.MeshLambertMaterial({ color: getToolColor(blockType) }),
  );
  head.position.y = 0.18;
  group.add(head);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01));
  mesh.visible = false;
  mesh.add(group);
  mesh.position.set(0, -0.38, -0.06);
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
  const bp = getBreakProgress();
  const attacking = inputState.attack && bp > 0;
  if (attacking) animateSwing(state, dt);
  else animateIdle(state, dt);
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

function animateSwing(state: FirstPersonHandState, dt: number): void {
  state.swingVel = Math.min(state.swingVel + dt * 18, 14);
  state.swingPhase += state.swingVel * dt;
  const swing = Math.sin(state.swingPhase) * 0.55;
  const follow = Math.sin(state.swingPhase * 0.8) * 0.12;
  state.armGroup.rotation.x = -0.15 + swing;
  state.armGroup.rotation.z = 0.15 + follow;
  state.armGroup.position.y = -0.38 + Math.abs(swing) * 0.03;
}

function animateIdle(state: FirstPersonHandState, dt: number): void {
  state.swingPhase *= 0.85;
  state.swingVel *= 0.85;
  state.bobPhase += dt * 1.8;
  const bob = Math.sin(state.bobPhase) * 0.008;
  const sway = Math.sin(state.bobPhase * 0.6) * 0.004;
  state.armGroup.rotation.x = -0.15 + bob + state.swingPhase * 0.1;
  state.armGroup.rotation.z = 0.15 + sway;
  state.armGroup.position.y = -0.38 + Math.sin(state.bobPhase * 0.7) * 0.004;
}

export function disposeFirstPersonHand(state: FirstPersonHandState): void {
  if (state.blockMesh) state.armGroup.remove(state.blockMesh);
  state.scene.clear();
}

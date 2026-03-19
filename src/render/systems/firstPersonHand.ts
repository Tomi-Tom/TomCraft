import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { isToolItem } from '../../gameplay/systems/toolDefs';
import { getAtlasCanvas, getFaceTextureIndex } from '../textureAtlas';
import { inputState } from '../../gameplay/components/inputState';
import { queryEntities } from '../../core/ecs/query';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import { getBreakProgress } from '../../gameplay/systems/blockInteraction';
import { createBlockMesh, createToolMesh } from './handMeshes';

const HOTBAR_OFF = 27;

type SwitchPhase = 'idle' | 'lowering' | 'raising';
const SWITCH_HALF = 0.1; // seconds per half-transition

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
  switchPhase: SwitchPhase;
  switchTimer: number;
  pendingBlock: number;
  punchTimer: number;
  prevAttack: boolean;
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
  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  });
  return {
    scene,
    camera,
    armGroup: buildArmMesh(scene),
    blockMesh: null,
    currentBlock: -1,
    swingPhase: 0,
    swingVel: 0,
    bobPhase: 0,
    atlas: null,
    switchPhase: 'idle' as SwitchPhase,
    switchTimer: 0,
    pendingBlock: -1,
    punchTimer: 0,
    prevAttack: false,
  };
}

function buildArmMesh(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();
  // Upper arm (shoulder area, partially off-screen)
  g.add(skin(0x3cb0c8, 0.18, 0.3, 0.18, 0.15)); // sleeve
  // Forearm — long and visible
  g.add(skin(0xc8a882, 0.15, 0.35, 0.15, -0.15)); // upper forearm
  g.add(skin(0xbf9e78, 0.14, 0.3, 0.14, -0.42)); // lower forearm
  // Hand — wider, at the end of the arm
  const h = skin(0xd4ad8a, 0.15, 0.12, 0.18, -0.6);
  h.position.z = -0.02;
  g.add(h);
  // Position: bottom-right, angled like holding something
  g.position.set(0.45, -0.65, -0.55);
  g.rotation.set(-0.15, -0.4, 0.1);
  scene.add(g);
  return g;
}

function getHeldBlock(_ecs: EcsWorld): number {
  const ps = queryEntities([playerTags, inventories]);
  if (ps.length === 0) return BlockType.AIR;
  const inv = inventories.get(ps[0]);
  return inv?.slots[HOTBAR_OFF + inputState.hotbarSlot]?.type ?? BlockType.AIR;
}

export function updateFirstPersonHand(
  state: FirstPersonHandState,
  ecs: EcsWorld,
  dt: number,
): void {
  const held = getHeldBlock(ecs);
  if (held !== state.currentBlock && state.switchPhase === 'idle') {
    if (state.currentBlock === -1) {
      // First load: show item immediately, no animation
      updateHeldItem(state, held);
    } else {
      state.switchPhase = 'lowering';
      state.switchTimer = 0;
      state.pendingBlock = held;
    }
  }
  // Retry if atlas wasn't ready when we last tried to build the mesh
  if (state.currentBlock !== BlockType.AIR && !state.blockMesh && state.switchPhase === 'idle') {
    updateHeldItem(state, state.currentBlock);
  }
  applySwitchAnimation(state, dt);
  if (inputState.attack && !state.prevAttack) state.punchTimer = 0.25;
  state.prevAttack = inputState.attack;
  const bp = getBreakProgress();
  const breaking = inputState.attack && bp > 0;
  if (breaking) animateSwing(state, dt);
  else if (state.punchTimer > 0) animatePunch(state, dt);
  else animateIdle(state, dt);
}

function applySwitchAnimation(s: FirstPersonHandState, dt: number): void {
  if (s.switchPhase === 'idle') return;
  s.switchTimer += dt;
  const t = Math.min(s.switchTimer / SWITCH_HALF, 1);
  if (s.switchPhase === 'lowering') {
    s.armGroup.position.y = REST_Y - 0.3 * t;
    if (t >= 1) {
      updateHeldItem(s, s.pendingBlock);
      s.switchPhase = 'raising';
      s.switchTimer = 0;
    }
  } else {
    s.armGroup.position.y = REST_Y - 0.3 * (1 - t);
    if (t >= 1) s.switchPhase = 'idle';
  }
}

function updateHeldItem(s: FirstPersonHandState, blockType: number): void {
  s.currentBlock = blockType;
  if (s.blockMesh) {
    s.armGroup.remove(s.blockMesh);
    s.blockMesh = null;
  }
  if (blockType === BlockType.AIR) return;
  if (!s.atlas) {
    const c = getAtlasCanvas();
    if (c) s.atlas = new THREE.CanvasTexture(c);
  }
  if (isToolItem(blockType)) s.blockMesh = createToolMesh(blockType);
  else {
    const c = getAtlasCanvas();
    if (c && getFaceTextureIndex(blockType as BlockType, 0) >= 0)
      s.blockMesh = createBlockMesh(blockType, c);
  }
  if (s.blockMesh) s.armGroup.add(s.blockMesh);
}

const REST_Y = -0.65;
const REST_RX = -0.15;
const REST_RZ = 0.1;

function animateSwing(s: FirstPersonHandState, dt: number): void {
  s.swingVel = Math.min(s.swingVel + dt * 18, 14);
  s.swingPhase += s.swingVel * dt;
  const sw = Math.sin(s.swingPhase) * 0.55;
  s.armGroup.rotation.x = REST_RX + sw;
  s.armGroup.rotation.z = REST_RZ + Math.sin(s.swingPhase * 0.8) * 0.12;
  s.armGroup.position.y = REST_Y + Math.abs(sw) * 0.03;
}

function animatePunch(s: FirstPersonHandState, dt: number): void {
  const t = 1 - s.punchTimer / 0.25;
  const angle = (t < 0.35 ? t / 0.35 : (1 - t) / 0.65) * 0.8;
  s.armGroup.rotation.x = REST_RX + angle;
  s.armGroup.rotation.z = REST_RZ - angle * 0.3;
  s.armGroup.position.y = REST_Y + angle * 0.04;
  s.punchTimer = Math.max(s.punchTimer - dt, 0);
}

function animateIdle(s: FirstPersonHandState, dt: number): void {
  s.swingPhase *= 0.85;
  s.swingVel *= 0.85;
  s.bobPhase += dt * 1.8;
  const bob = Math.sin(s.bobPhase) * 0.008;
  s.armGroup.rotation.x = REST_RX + bob + s.swingPhase * 0.1;
  s.armGroup.rotation.z = REST_RZ + Math.sin(s.bobPhase * 0.6) * 0.004;
  s.armGroup.position.y = REST_Y + Math.sin(s.bobPhase * 0.7) * 0.004;
}

export function disposeFirstPersonHand(state: FirstPersonHandState): void {
  if (state.blockMesh) state.armGroup.remove(state.blockMesh);
  state.scene.clear();
}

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
const SWITCH_HALF = 0.1;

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

export function createFirstPersonHand(): FirstPersonHandState {
  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 0.8));
  const dir = new THREE.DirectionalLight(0xffffff, 0.5);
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
    armGroup: buildArm(scene),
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

/**
 * Minecraft-style first-person arm: a single rectangular arm seen from
 * the right side, positioned in the bottom-right of the screen.
 * Skin tone base with a darker inner side for depth.
 */
function buildArm(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();

  // Main arm — Minecraft-style single rectangular prism (4x12x4 pixels → 0.16x0.48x0.16)
  const armGeo = new THREE.BoxGeometry(0.16, 0.55, 0.16);
  const skinLight = new THREE.MeshLambertMaterial({ color: 0xd4a574 });
  const skinDark = new THREE.MeshLambertMaterial({ color: 0xc49464 });
  const sleeve = new THREE.MeshLambertMaterial({ color: 0x3cb0c8 });
  // Materials: +X, -X, +Y, -Y, +Z, -Z
  const arm = new THREE.Mesh(armGeo, [skinLight, skinDark, sleeve, skinLight, skinLight, skinDark]);
  arm.position.y = -0.1;
  g.add(arm);

  // Hand at the bottom — slightly wider and different tone
  const handGeo = new THREE.BoxGeometry(0.15, 0.14, 0.17);
  const hand = new THREE.Mesh(handGeo, new THREE.MeshLambertMaterial({ color: 0xdbb08a }));
  hand.position.set(0, -0.44, 0.01);
  g.add(hand);

  // Position the whole arm: bottom-right, angled forward
  g.position.set(REST_X, REST_Y, REST_Z);
  g.rotation.set(REST_RX, REST_RY, REST_RZ);
  scene.add(g);
  return g;
}

function getHeldBlock(_ecs: EcsWorld): number {
  const ps = queryEntities([playerTags, inventories]);
  if (ps.length === 0) return BlockType.AIR;
  const inv = inventories.get(ps[0]);
  return inv?.slots[HOTBAR_OFF + inputState.hotbarSlot]?.type ?? BlockType.AIR;
}

export function updateFirstPersonHand(s: FirstPersonHandState, ecs: EcsWorld, dt: number): void {
  const held = getHeldBlock(ecs);
  if (held !== s.currentBlock && s.switchPhase === 'idle') {
    if (s.currentBlock === -1) updateHeldItem(s, held);
    else {
      s.switchPhase = 'lowering';
      s.switchTimer = 0;
      s.pendingBlock = held;
    }
  }
  if (s.currentBlock !== BlockType.AIR && !s.blockMesh && s.switchPhase === 'idle') {
    updateHeldItem(s, s.currentBlock);
  }
  applySwitchAnimation(s, dt);
  if (inputState.attack && !s.prevAttack) s.punchTimer = 0.25;
  s.prevAttack = inputState.attack;
  const breaking = inputState.attack && getBreakProgress() > 0;
  if (breaking) animateSwing(s, dt);
  else if (s.punchTimer > 0) animatePunch(s, dt);
  else animateIdle(s, dt);
}

function applySwitchAnimation(s: FirstPersonHandState, dt: number): void {
  if (s.switchPhase === 'idle') return;
  s.switchTimer += dt;
  const t = Math.min(s.switchTimer / SWITCH_HALF, 1);
  if (s.switchPhase === 'lowering') {
    s.armGroup.position.y = REST_Y - 0.35 * t;
    if (t >= 1) {
      updateHeldItem(s, s.pendingBlock);
      s.switchPhase = 'raising';
      s.switchTimer = 0;
    }
  } else {
    s.armGroup.position.y = REST_Y - 0.35 * (1 - t);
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
  if (isToolItem(blockType)) {
    s.blockMesh = createToolMesh(blockType);
  } else {
    const c = getAtlasCanvas();
    if (c && getFaceTextureIndex(blockType as BlockType, 0) >= 0)
      s.blockMesh = createBlockMesh(blockType, c);
  }
  if (s.blockMesh) s.armGroup.add(s.blockMesh);
}

// Rest position — Minecraft-style: arm visible in bottom-right
const REST_X = 0.44;
const REST_Y = -0.58;
const REST_Z = -0.5;
const REST_RX = -0.1;
const REST_RY = -0.25;
const REST_RZ = 0.05;

function animateSwing(s: FirstPersonHandState, dt: number): void {
  s.swingVel = Math.min(s.swingVel + dt * 18, 14);
  s.swingPhase += s.swingVel * dt;
  const sw = Math.sin(s.swingPhase) * 0.5;
  s.armGroup.rotation.x = REST_RX + sw;
  s.armGroup.rotation.z = REST_RZ + Math.sin(s.swingPhase * 0.8) * 0.1;
  s.armGroup.position.y = REST_Y + Math.abs(sw) * 0.03;
}

function animatePunch(s: FirstPersonHandState, dt: number): void {
  const t = 1 - s.punchTimer / 0.25;
  const angle = (t < 0.35 ? t / 0.35 : (1 - t) / 0.65) * 0.7;
  s.armGroup.rotation.x = REST_RX + angle;
  s.armGroup.rotation.z = REST_RZ - angle * 0.25;
  s.armGroup.position.y = REST_Y + angle * 0.04;
  s.punchTimer = Math.max(s.punchTimer - dt, 0);
}

function animateIdle(s: FirstPersonHandState, dt: number): void {
  s.swingPhase *= 0.85;
  s.swingVel *= 0.85;
  s.bobPhase += dt * 1.8;
  const bob = Math.sin(s.bobPhase) * 0.006;
  s.armGroup.rotation.x = REST_RX + bob + s.swingPhase * 0.1;
  s.armGroup.rotation.z = REST_RZ + Math.sin(s.bobPhase * 0.6) * 0.003;
  s.armGroup.position.y = REST_Y + Math.sin(s.bobPhase * 0.7) * 0.003;
}

export function disposeFirstPersonHand(state: FirstPersonHandState): void {
  if (state.blockMesh) state.armGroup.remove(state.blockMesh);
  state.scene.clear();
}

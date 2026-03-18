import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { isToolItem } from '../../gameplay/systems/toolDefs';
import { getAtlasCanvas, S, TEXTURES_PER_ROW, getFaceTextureIndex } from '../textureAtlas';
import { inputState } from '../../gameplay/components/inputState';
import { queryEntities } from '../../core/ecs/query';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import { getBreakProgress } from '../../gameplay/systems/blockInteraction';

const HOTBAR_OFF = 27;
const OUT = S * 2; // extracted face canvas size (power of 2)

const BOX_TO_FACE = [5, 4, 0, 1, 2, 3]; // +X,-X,+Y,-Y,+Z,-Z -> right,left,top,bottom,front,back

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
  };
}

function buildArmMesh(scene: THREE.Scene): THREE.Group {
  const g = new THREE.Group();
  g.add(skin(0x3cb0c8, 0.19, 0.22, 0.19, -0.05)); // sleeve
  g.add(skin(0xc8a882, 0.16, 0.18, 0.16, -0.2)); // upper forearm
  g.add(skin(0xbf9e78, 0.14, 0.16, 0.14, -0.37)); // lower forearm
  const h = skin(0xd4ad8a, 0.13, 0.1, 0.15, -0.49); // hand
  h.position.z = -0.01;
  g.add(h);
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

function extractTile(atlas: HTMLCanvasElement, texIdx: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = OUT;
  c.height = OUT;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);
  ctx.imageSmoothingEnabled = false;
  const sx = (texIdx % TEXTURES_PER_ROW) * S;
  ctx.drawImage(atlas, sx, Math.floor(texIdx / TEXTURES_PER_ROW) * S, S, S, 0, 0, OUT, OUT);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const mats = BOX_TO_FACE.map((fi) => {
    return new THREE.MeshLambertMaterial({
      map: extractTile(atlasCanvas, getFaceTextureIndex(blockType as BlockType, fi)),
    });
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), mats);
  mesh.position.set(0, -0.36, -0.06);
  return mesh;
}

const TOOL_COLORS: [number, number, number][] = [
  [50, 53, 0xb8956a],
  [54, 57, 0x888888],
  [58, 61, 0xcccccc],
  [62, 65, 0xffd700],
  [66, 69, 0x55ffff],
];
function getToolColor(bt: number): number {
  return TOOL_COLORS.find(([lo, hi]) => bt >= lo && bt <= hi)?.[2] ?? 0xb8956a;
}

function createToolMesh(blockType: number): THREE.Mesh {
  const g = new THREE.Group();
  g.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.3, 0.04),
      new THREE.MeshLambertMaterial({ color: 0x8b6914 }),
    ),
  );
  const hd = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.1, 0.04),
    new THREE.MeshLambertMaterial({ color: getToolColor(blockType) }),
  );
  hd.position.y = 0.18;
  g.add(hd);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01));
  m.visible = false;
  m.add(g);
  m.position.set(0, -0.38, -0.06);
  m.rotation.z = -0.4;
  return m;
}

export function updateFirstPersonHand(
  state: FirstPersonHandState,
  ecs: EcsWorld,
  dt: number,
): void {
  const held = getHeldBlock(ecs);
  if (held !== state.currentBlock && state.switchPhase === 'idle') {
    state.switchPhase = 'lowering';
    state.switchTimer = 0;
    state.pendingBlock = held;
  }
  applySwitchAnimation(state, dt);
  const bp = getBreakProgress();
  const attacking = inputState.attack && bp > 0;
  if (attacking) animateSwing(state, dt);
  else animateIdle(state, dt);
}

function applySwitchAnimation(s: FirstPersonHandState, dt: number): void {
  if (s.switchPhase === 'idle') return;
  s.switchTimer += dt;
  const t = Math.min(s.switchTimer / SWITCH_HALF, 1);
  if (s.switchPhase === 'lowering') {
    s.armGroup.position.y = -0.38 - 0.3 * t;
    if (t >= 1) {
      updateHeldItem(s, s.pendingBlock);
      s.switchPhase = 'raising';
      s.switchTimer = 0;
    }
  } else {
    s.armGroup.position.y = -0.38 - 0.3 * (1 - t);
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

function animateSwing(s: FirstPersonHandState, dt: number): void {
  s.swingVel = Math.min(s.swingVel + dt * 18, 14);
  s.swingPhase += s.swingVel * dt;
  const sw = Math.sin(s.swingPhase) * 0.55;
  s.armGroup.rotation.x = -0.15 + sw;
  s.armGroup.rotation.z = 0.15 + Math.sin(s.swingPhase * 0.8) * 0.12;
  s.armGroup.position.y = -0.38 + Math.abs(sw) * 0.03;
}

function animateIdle(s: FirstPersonHandState, dt: number): void {
  s.swingPhase *= 0.85;
  s.swingVel *= 0.85;
  s.bobPhase += dt * 1.8;
  const bob = Math.sin(s.bobPhase) * 0.008;
  s.armGroup.rotation.x = -0.15 + bob + s.swingPhase * 0.1;
  s.armGroup.rotation.z = 0.15 + Math.sin(s.bobPhase * 0.6) * 0.004;
  s.armGroup.position.y = -0.38 + Math.sin(s.bobPhase * 0.7) * 0.004;
}

export function disposeFirstPersonHand(state: FirstPersonHandState): void {
  if (state.blockMesh) state.armGroup.remove(state.blockMesh);
  state.scene.clear();
}

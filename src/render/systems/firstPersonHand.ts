import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import { BlockType } from '../../world/block/blockType';
import { getAtlasIndex } from '../../world/block/blockRegistry';
import { isToolItem } from '../../gameplay/systems/toolDefs';
import { getAtlasCanvas, S, BLOCKS_PER_ROW, NET_COLS, NET_ROWS, FACE_NET } from '../textureAtlas';
import { inputState } from '../../gameplay/components/inputState';
import { queryEntities } from '../../core/ecs/query';
import { playerTags } from '../../gameplay/components/playerTag';
import { inventories } from '../../gameplay/components/inventory';
import { getBreakProgress } from '../../gameplay/systems/blockInteraction';

const HOTBAR_OFF = 27;
const OUT = S * 2; // extracted face canvas size (power of 2)

// Three.js BoxGeometry face order: +X, -X, +Y, -Y, +Z, -Z
// Maps to FACE_NET indices:        right, left, top, bottom, front, back
const BOX_TO_NET = [5, 4, 0, 1, 2, 3];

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

/** Extract one face tile from the atlas and return it as a texture. */
function extractFace(
  atlas: HTMLCanvasElement,
  cellCol: number,
  cellRow: number,
  netCol: number,
  netRow: number,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = OUT;
  c.height = OUT;
  const ctx = c.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(c);
  ctx.imageSmoothingEnabled = false;
  const sx = (cellCol * NET_COLS + netCol) * S;
  const sy = (cellRow * NET_ROWS + netRow) * S;
  ctx.drawImage(atlas, sx, sy, S, S, 0, 0, OUT, OUT);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Build a 6-material array mapping each BoxGeometry face to its atlas tile. */
function buildBlockMaterials(
  atlas: HTMLCanvasElement,
  cellCol: number,
  cellRow: number,
): THREE.MeshLambertMaterial[] {
  return BOX_TO_NET.map((fi) => {
    const [nc, nr] = FACE_NET[fi];
    return new THREE.MeshLambertMaterial({ map: extractFace(atlas, cellCol, cellRow, nc, nr) });
  });
}

function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const idx = getAtlasIndex(blockType as BlockType);
  const col = idx % BLOCKS_PER_ROW;
  const row = Math.floor(idx / BLOCKS_PER_ROW);
  const mats = buildBlockMaterials(atlasCanvas, col, row);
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
  const hnd = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.3, 0.04),
    new THREE.MeshLambertMaterial({ color: 0x8b6914 }),
  );
  g.add(hnd);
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

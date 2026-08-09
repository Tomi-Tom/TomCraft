/**
 * @file blockHighlight.ts
 * @description Target wireframe, ten-stage procedural crack overlay and creative ghost placement preview
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const CRACK_SIZE = 16;

export interface BlockHighlightState {
  wireframe: THREE.Mesh;
  breakOverlay: THREE.Mesh;
  crackTextures: THREE.CanvasTexture[];
  crackStage: number;
  ghost: THREE.Mesh;
}

export function createBlockHighlight(scene: THREE.Scene): BlockHighlightState {
  const wireframe = createWireframe();
  const crackTextures = buildCrackTextures();
  const breakOverlay = createBreakOverlay(crackTextures[0]);
  const ghost = createGhostMesh();

  wireframe.visible = false;
  breakOverlay.visible = false;
  ghost.visible = false;
  scene.add(wireframe);
  scene.add(breakOverlay);
  scene.add(ghost);

  return { wireframe, breakOverlay, crackTextures, crackStage: -1, ghost };
}

function createGhostMesh(): THREE.Mesh {
  const geo = new THREE.BoxGeometry(0.98, 0.98, 0.98);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
  });
  return new THREE.Mesh(geo, mat);
}

export interface GhostTarget {
  x: number;
  y: number;
  z: number;
}

export function updateGhostPreview(state: BlockHighlightState, target: GhostTarget | null): void {
  if (!target) {
    state.ghost.visible = false;
    return;
  }
  state.ghost.visible = true;
  state.ghost.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);
}

function createWireframe(): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1.002, 1.002, 1.002);
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true });
  return new THREE.Mesh(geo, mat);
}

function createBreakOverlay(texture: THREE.CanvasTexture): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1.006, 1.006, 1.006);
  const mat = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  return new THREE.Mesh(geo, mat);
}

export interface HighlightTarget {
  x: number;
  y: number;
  z: number;
}

export function updateHighlight(
  state: BlockHighlightState,
  target: HighlightTarget | null,
  progress: number,
  hardness = 0,
): void {
  if (!target) {
    hideHighlight(state);
    return;
  }
  showHighlight(state, target, progress, hardness);
}

function hardnessColor(h: number): [number, number, number] {
  if (h < 0 || h > 3) return [1, 0.2, 0.2];
  if (h >= 1) return [1, 1, 0.2];
  return [0.2, 1, 0.2];
}

function showHighlight(
  state: BlockHighlightState,
  target: HighlightTarget,
  progress: number,
  hardness: number,
): void {
  state.wireframe.visible = true;
  state.wireframe.position.set(target.x + 0.5, target.y + 0.5, target.z + 0.5);

  const mat = state.wireframe.material as THREE.MeshBasicMaterial;
  const breaking = progress > 0.01;
  const [r, g, b] = breaking ? [1, Math.max(0, 1 - progress * 1.5), 0] : hardnessColor(hardness);
  mat.color.setRGB(r, g, b);

  const showCrack = progress > 0.01;
  state.breakOverlay.visible = showCrack;

  if (showCrack) {
    state.breakOverlay.position.copy(state.wireframe.position);
    const stage = Math.min(9, Math.floor(progress * 10));
    if (stage !== state.crackStage) {
      state.crackStage = stage;
      const brMat = state.breakOverlay.material as THREE.MeshBasicMaterial;
      brMat.map = state.crackTextures[stage];
      brMat.needsUpdate = true;
    }
  } else {
    state.crackStage = -1;
  }
}

function hideHighlight(state: BlockHighlightState): void {
  state.wireframe.visible = false;
  state.breakOverlay.visible = false;
  state.crackStage = -1;
}

function buildCrackTextures(): THREE.CanvasTexture[] {
  return Array.from({ length: 10 }, (_, stage) => buildCrackStage(stage));
}

/** Seeded pseudo-random for deterministic crack patterns */
function crackRng(seed: number): number {
  let h = (seed * 0x45d9f3b + 0x12345) | 0;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  return (((h >> 16) ^ h) & 0xffff) / 0xffff;
}

function generateCrackPixels(stage: number): Set<number> {
  const total = CRACK_SIZE * CRACK_SIZE;
  const count = Math.floor(total * (0.04 + stage * 0.09));
  const placed = new Set<number>();
  const spread = 0.3 + stage * 0.07;
  for (let i = 0; i < count; i++) {
    const r = crackRng(i * 137 + stage * 7),
      r2 = crackRng(i * 251 + stage * 13 + 99);
    const x = Math.max(
      0,
      Math.min(CRACK_SIZE - 1, Math.floor((0.5 + (r - 0.5) * spread * 2) * CRACK_SIZE)),
    );
    const y = Math.max(
      0,
      Math.min(CRACK_SIZE - 1, Math.floor((0.5 + (r2 - 0.5) * spread * 2) * CRACK_SIZE)),
    );
    placed.add(y * CRACK_SIZE + x);
  }
  return placed;
}

function buildCrackStage(stage: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = CRACK_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(canvas);
  ctx.clearRect(0, 0, CRACK_SIZE, CRACK_SIZE);
  ctx.imageSmoothingEnabled = false;
  const placed = generateCrackPixels(stage);
  ctx.fillStyle = `rgba(0,0,0,${0.55 + stage * 0.04})`;
  for (const key of placed) ctx.fillRect(key % CRACK_SIZE, Math.floor(key / CRACK_SIZE), 1, 1);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  return tex;
}

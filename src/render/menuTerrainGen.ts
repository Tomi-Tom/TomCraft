/**
 * @file menuTerrainGen.ts
 * @description Simplex-noise voxel island with water and trees baked into one instanced mesh for the menu
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

const TERRAIN_SIZE = 128;
const TERRAIN_HALF = TERRAIN_SIZE / 2;
const WATER_LEVEL = 8;
const SCALE = 0.025;

const COL_GRASS_TOP = new THREE.Color(0x5b9a2f);
const COL_DIRT = new THREE.Color(0x8b6b3d);
const COL_STONE = new THREE.Color(0x7f7f7f);
const COL_SAND = new THREE.Color(0xdbc67b);
const COL_WATER = new THREE.Color(0x3366aa);
const COL_SNOW = new THREE.Color(0xf0f0f0);
const COL_LOG = new THREE.Color(0x6b4226);
const COL_LEAVES = new THREE.Color(0x2d7a2d);

function getBlockColor(height: number, isTop: boolean, depth = 0): THREE.Color {
  if (height >= 26) return COL_SNOW;
  if (height <= WATER_LEVEL + 1) return COL_SAND;
  if (!isTop) return depth >= 3 ? COL_STONE : COL_DIRT;
  return COL_GRASS_TOP;
}

function generateHeightmap(noise2D: ReturnType<typeof createNoise2D>): number[][] {
  const heights: number[][] = [];
  for (let x = 0; x < TERRAIN_SIZE; x++) {
    heights[x] = [];
    for (let z = 0; z < TERRAIN_SIZE; z++) {
      const nx = (x - TERRAIN_HALF) * SCALE;
      const nz = (z - TERRAIN_HALF) * SCALE;
      let h = noise2D(nx, nz) * 0.5 + 0.5;
      h += (noise2D(nx * 2.3, nz * 2.3) * 0.5 + 0.5) * 0.35;
      h += (noise2D(nx * 5.1, nz * 5.1) * 0.5 + 0.5) * 0.15;
      heights[x][z] = Math.floor(h * 18) + 4;
    }
  }
  return heights;
}

function collectBlocks(
  heights: number[][],
  noise2D: ReturnType<typeof createNoise2D>,
  matrices: THREE.Matrix4[],
  colors: number[],
  treePositions: { x: number; y: number; z: number }[],
  _mat: THREE.Matrix4,
): void {
  for (let x = 0; x < TERRAIN_SIZE; x++) {
    for (let z = 0; z < TERRAIN_SIZE; z++) {
      const h = heights[x][z];
      const wx = x - TERRAIN_HALF,
        wz = z - TERRAIN_HALF;
      addColumn(h, wx, wz, matrices, colors, _mat);
      addWater(h, wx, wz, matrices, colors, _mat);
      maybeAddTree(h, x, z, wx, wz, noise2D, treePositions);
    }
  }
}

function addColumn(
  h: number,
  wx: number,
  wz: number,
  matrices: THREE.Matrix4[],
  colors: number[],
  _mat: THREE.Matrix4,
): void {
  const col = getBlockColor(h, true);
  _mat.makeTranslation(wx, h, wz);
  matrices.push(_mat.clone());
  colors.push(col.r, col.g, col.b);
  const fillDepth = Math.min(3, h);
  for (let dy = 1; dy <= fillDepth; dy++) {
    const sideCol = getBlockColor(h, false, dy);
    _mat.makeTranslation(wx, h - dy, wz);
    matrices.push(_mat.clone());
    colors.push(sideCol.r, sideCol.g, sideCol.b);
  }
}

function addWater(
  h: number,
  wx: number,
  wz: number,
  matrices: THREE.Matrix4[],
  colors: number[],
  _mat: THREE.Matrix4,
): void {
  if (h < WATER_LEVEL) {
    _mat.makeTranslation(wx, WATER_LEVEL, wz);
    matrices.push(_mat.clone());
    colors.push(COL_WATER.r, COL_WATER.g, COL_WATER.b);
  }
}

function maybeAddTree(
  h: number,
  x: number,
  z: number,
  wx: number,
  wz: number,
  noise2D: ReturnType<typeof createNoise2D>,
  treePositions: { x: number; y: number; z: number }[],
): void {
  if (
    h > WATER_LEVEL + 1 &&
    h < 22 &&
    x > 4 &&
    x < TERRAIN_SIZE - 4 &&
    z > 4 &&
    z < TERRAIN_SIZE - 4 &&
    noise2D(wx * 0.4, wz * 0.4) > 0.55 &&
    Math.random() < 0.15
  ) {
    treePositions.push({ x: wx, y: h + 1, z: wz });
  }
}

function buildTrees(
  treePositions: { x: number; y: number; z: number }[],
  matrices: THREE.Matrix4[],
  colors: number[],
  _mat: THREE.Matrix4,
): void {
  for (const t of treePositions) {
    const trunkH = 4 + Math.floor(Math.random() * 3);
    for (let dy = 0; dy < trunkH; dy++) {
      _mat.makeTranslation(t.x, t.y + dy, t.z);
      matrices.push(_mat.clone());
      colors.push(COL_LOG.r, COL_LOG.g, COL_LOG.b);
    }
    buildLeaves(t, trunkH, matrices, colors, _mat);
  }
}

function buildLeaves(
  t: { x: number; y: number; z: number },
  trunkH: number,
  matrices: THREE.Matrix4[],
  colors: number[],
  _mat: THREE.Matrix4,
): void {
  const leafY = t.y + trunkH;
  for (let lx = -2; lx <= 2; lx++)
    for (let lz = -2; lz <= 2; lz++)
      for (let ly = -1; ly <= 2; ly++) {
        if (Math.abs(lx) + Math.abs(lz) + Math.abs(ly) > 3) continue;
        if (lx === 0 && lz === 0 && ly < 0) continue;
        _mat.makeTranslation(t.x + lx, leafY + ly, t.z + lz);
        matrices.push(_mat.clone());
        const v = 0.9 + Math.random() * 0.2;
        colors.push(COL_LEAVES.r * v, COL_LEAVES.g * v, COL_LEAVES.b * v);
      }
}

function createInstancedMesh(
  blockGeo: THREE.BoxGeometry,
  matrices: THREE.Matrix4[],
  colors: number[],
): THREE.InstancedMesh {
  const count = matrices.length;
  const merged = new THREE.InstancedMesh(
    blockGeo,
    new THREE.MeshLambertMaterial({ vertexColors: false }),
    count,
  );
  const colorAttr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    merged.setMatrixAt(i, matrices[i]);
    colorAttr[i * 3] = colors[i * 3];
    colorAttr[i * 3 + 1] = colors[i * 3 + 1];
    colorAttr[i * 3 + 2] = colors[i * 3 + 2];
  }
  merged.instanceColor = new THREE.InstancedBufferAttribute(colorAttr, 3);
  merged.instanceMatrix.needsUpdate = true;
  merged.castShadow = false;
  merged.receiveShadow = false;
  return merged;
}

export function buildTerrain(scene: THREE.Scene): void {
  const noise2D = createNoise2D();
  const heights = generateHeightmap(noise2D);
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const matrices: THREE.Matrix4[] = [];
  const colors: number[] = [];
  const treePositions: { x: number; y: number; z: number }[] = [];
  const _mat = new THREE.Matrix4();
  collectBlocks(heights, noise2D, matrices, colors, treePositions, _mat);
  buildTrees(treePositions, matrices, colors, _mat);
  scene.add(createInstancedMesh(blockGeo, matrices, colors));
}

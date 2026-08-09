/**
 * @file handMeshes.ts
 * @description Held-in-hand meshes: per-face atlas-tiled block cubes and tier-colored tool models
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { BlockType } from '../../world/block/blockType.js';
import { S, TEXTURES_PER_ROW, getFaceTextureIndex } from '../textureAtlas.js';

const OUT = S * 2;

// Map BoxGeometry face order to our atlas face indices
// Three.js BoxGeometry faces: +X, -X, +Y, -Y, +Z, -Z
const BOX_TO_FACE = [5, 4, 0, 1, 2, 3];

const TOOL_COLORS: [number, number, number][] = [
  [50, 53, 0xb8956a], // wood
  [54, 57, 0x888888], // stone
  [58, 61, 0xcccccc], // iron
  [62, 65, 0xffd700], // gold
  [66, 69, 0x55ffff], // diamond
];

function getToolColor(bt: number): number {
  return TOOL_COLORS.find(([lo, hi]) => bt >= lo && bt <= hi)?.[2] ?? 0xb8956a;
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

/** Create a textured block mesh to hold in hand. */
export function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const mats = BOX_TO_FACE.map((fi) => {
    return new THREE.MeshLambertMaterial({
      map: extractTile(atlasCanvas, getFaceTextureIndex(blockType as BlockType, fi)),
    });
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), mats);
  mesh.position.set(0, 0, 0);
  mesh.rotation.set(0.15, 0.45, 0.1);
  return mesh;
}

/** Create a tool mesh (handle + head) to hold in hand. */
export function createToolMesh(blockType: number): THREE.Mesh {
  const g = new THREE.Group();

  // Handle (wooden stick)
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.32, 0.05),
    new THREE.MeshLambertMaterial({ color: 0x8b6914 }),
  );
  g.add(handle);

  // Tool head
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.12, 0.05),
    new THREE.MeshLambertMaterial({ color: getToolColor(blockType) }),
  );
  head.position.y = 0.2;
  g.add(head);

  // Wrapper for positioning
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.01, 0.01));
  m.visible = false;
  m.add(g);
  m.position.set(0, 0, 0);
  m.rotation.set(0.1, 0.3, -0.5);
  return m;
}

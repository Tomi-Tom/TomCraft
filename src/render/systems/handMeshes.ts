import * as THREE from 'three';
import type { BlockType } from '../../world/block/blockType.js';
import { S, TEXTURES_PER_ROW, getFaceTextureIndex } from '../textureAtlas.js';

const OUT = S * 2; // extracted face canvas size (power of 2)

const BOX_TO_FACE = [5, 4, 0, 1, 2, 3]; // +X,-X,+Y,-Y,+Z,-Z -> right,left,top,bottom,front,back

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

export function createBlockMesh(blockType: number, atlasCanvas: HTMLCanvasElement): THREE.Mesh {
  const mats = BOX_TO_FACE.map((fi) => {
    return new THREE.MeshLambertMaterial({
      map: extractTile(atlasCanvas, getFaceTextureIndex(blockType as BlockType, fi)),
    });
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), mats);
  // Position at the hand — visible in the lower-right of the screen
  mesh.position.set(0.0, -0.42, -0.06);
  mesh.rotation.set(0.2, 0.4, 0);
  return mesh;
}

export function createToolMesh(blockType: number): THREE.Mesh {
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
  m.position.set(0.0, -0.38, -0.04);
  m.rotation.z = -0.4;
  return m;
}

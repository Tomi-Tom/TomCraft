import * as THREE from 'three';
import { BlockType } from '../world/block/blockType';
import { registerAllBlockTextures } from './blockTextureDefs';

// ─── Flat atlas layout ──────────────────────────────────────────────────────────
//  Each texture = single S×S tile in a flat grid.
//  tileIndex stored per vertex = flat texture index directly.

export const S = 32;
export const TEXTURES_PER_ROW = 16;

// Legacy compat exports (shaders still receive these as uniforms)
export const NET_COLS = 1;
export const NET_ROWS = 1;
export const FACES_PER_BLOCK = 1;
export const BLOCKS_PER_ROW = TEXTURES_PER_ROW;

// ── Per-face texture types ─────────────────────────────────────────────────────
export type FaceTex = [number, number, number, number, number, number];

const TEXTURE_LIST: string[] = [];
const textureNameToIndex = new Map<string, number>();
const BLOCK_FACES = new Map<BlockType, FaceTex>();

function tex(name: string): number {
  const existing = textureNameToIndex.get(name);
  if (existing !== undefined) return existing;
  const idx = TEXTURE_LIST.length;
  TEXTURE_LIST.push(name);
  textureNameToIndex.set(name, idx);
  return idx;
}

function allFaces(name: string): FaceTex {
  const i = tex(name);
  return [i, i, i, i, i, i];
}
function topBottomSides(top: string, bot: string, side: string): FaceTex {
  const t = tex(top),
    b = tex(bot),
    s = tex(side);
  return [t, b, s, s, s, s];
}
function topSides(top: string, side: string): FaceTex {
  return topBottomSides(top, top, side);
}
function defBlock(bt: BlockType, faces: FaceTex): void {
  BLOCK_FACES.set(bt, faces);
}
function defCross(bt: BlockType, name: string): void {
  const i = tex(name);
  BLOCK_FACES.set(bt, [i, i, i, i, i, i]);
}

/** Registrar interface passed to blockTextureDefs for registration. */
export interface TexRegistrar {
  tex: (name: string) => number;
  allFaces: (name: string) => FaceTex;
  topSides: (top: string, side: string) => FaceTex;
  topBottomSides: (top: string, bot: string, side: string) => FaceTex;
  defBlock: (bt: BlockType, faces: FaceTex) => void;
  defCross: (bt: BlockType, name: string) => void;
}

// Register all block texture definitions
registerAllBlockTextures({ tex, allFaces, topSides, topBottomSides, defBlock, defCross });

// ── Public API ────────────────────────────────────────────────────────────────

export const N_TEXTURES = TEXTURE_LIST.length;
export const N_BLOCK_ROWS = Math.ceil(N_TEXTURES / TEXTURES_PER_ROW);
export const N_BLOCKS = N_TEXTURES;

export function getFaceTextureIndex(bt: BlockType, face: number): number {
  const faces = BLOCK_FACES.get(bt);
  return faces ? (faces[face] ?? faces[0]) : 0;
}

export function getBlockAtlasIndex(bt: BlockType): number {
  const faces = BLOCK_FACES.get(bt);
  return faces ? faces[0] : 0;
}

let atlasCanvasRef: HTMLCanvasElement | null = null;
export function getAtlasCanvas(): HTMLCanvasElement | null {
  return atlasCanvasRef;
}

export const BLOCK_IDX: Partial<Record<number, number>> = {};
for (const [bt, faces] of BLOCK_FACES) BLOCK_IDX[bt] = faces[0];

// ── Atlas builder ─────────────────────────────────────────────────────────────

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`[atlas] failed: ${url}`));
    img.src = url;
  });
}

function drawFallback(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#ff00ff';
  ctx.fillRect(x, y, S, S);
  ctx.fillStyle = '#000';
  ctx.fillRect(x + S / 4, y + S / 4, S / 2, S / 2);
}

export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const W = TEXTURES_PER_ROW * S;
  const H = N_BLOCK_ROWS * S;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot create 2d context');
  ctx.imageSmoothingEnabled = false;

  await Promise.all(
    TEXTURE_LIST.map(async (name, idx) => {
      const cx = (idx % TEXTURES_PER_ROW) * S;
      const cy = Math.floor(idx / TEXTURES_PER_ROW) * S;
      try {
        const img = await loadImage(`/assets/textures/faces/${name}.png`);
        ctx.drawImage(img, cx, cy, S, S);
      } catch {
        console.warn(`[atlas] ${name}.png missing — magenta fallback`);
        drawFallback(ctx, cx, cy);
      }
    }),
  );

  atlasCanvasRef = canvas;
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  return t;
}

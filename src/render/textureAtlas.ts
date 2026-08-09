/**
 * @file textureAtlas.ts
 * @description Flat block texture atlas: per-face texture registry, async canvas build and biome tinting
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { BlockType } from '../world/block/blockType';
import { registerAllBlockTextures } from './blockTextureDefs';
import { FACE_SOURCES, PACK_ROOT, isCubeNet } from './textureSources';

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

const SRC_TILE = 16; // cube-net face tile size

function drawFallback(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#ff00ff';
  ctx.fillRect(x, y, S, S);
}

/** Cache loaded images so each PNG is fetched only once. */
const imgCache = new Map<string, HTMLImageElement>();

async function loadCached(url: string): Promise<HTMLImageElement> {
  const cached = imgCache.get(url);
  if (cached) return cached;
  const img = await loadImage(url);
  imgCache.set(url, img);
  return img;
}

/** Textures that need transparency preserved (not filled black). */
const TRANSPARENT_TEXTURES = new Set([
  'leaves',
  'birch_leaves',
  'spruce_leaves',
  'glass',
  'tall_grass',
  'rose',
  'dandelion',
  'fern',
  'poppy',
  'fence',
  'ladder',
  'lantern',
  'torch',
  'redstone_dust',
  'redstone_torch',
  'redstone_torch_off',
  'lever',
  'rail',
  'powered_rail',
  'powered_rail_on',
  'fence_gate_oak',
  'fence_gate_oak_open',
]);

/**
 * Grayscale textures that Minecraft tints with biome colors at runtime.
 * We apply the tint at atlas build time.  Map: texture name → [r, g, b] (0-255).
 */
const GRASS_TINT: [number, number, number] = [124, 189, 107];
const FOLIAGE_TINT: [number, number, number] = [106, 173, 90];
const BIRCH_TINT: [number, number, number] = [128, 180, 100];
const SPRUCE_TINT: [number, number, number] = [97, 153, 97];
const TINTED_TEXTURES = new Map<string, [number, number, number]>([
  ['grass_top', GRASS_TINT],
  ['grass_side', GRASS_TINT],
  ['tall_grass', GRASS_TINT],
  ['fern', GRASS_TINT],
  ['leaves', FOLIAGE_TINT],
  ['birch_leaves', BIRCH_TINT],
  ['spruce_leaves', SPRUCE_TINT],
]);

/** Apply a color multiply tint to a region of the canvas. */
function applyTint(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tint: [number, number, number],
): void {
  const imageData = ctx.getImageData(x, y, w, h);
  const d = imageData.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = (d[i] * tint[0]) >> 8;
    d[i + 1] = (d[i + 1] * tint[1]) >> 8;
    d[i + 2] = (d[i + 2] * tint[2]) >> 8;
  }
  ctx.putImageData(imageData, x, y);
}

async function drawOneFace(
  ctx: CanvasRenderingContext2D,
  name: string,
  dx: number,
  dy: number,
): Promise<void> {
  const src = FACE_SOURCES[name];
  if (!src) {
    drawFallback(ctx, dx, dy);
    return;
  }
  if (TRANSPARENT_TEXTURES.has(name)) ctx.clearRect(dx, dy, S, S);
  if (isCubeNet(src)) {
    const img = await loadCached(`${PACK_ROOT}/${src.file}.png`);
    ctx.drawImage(img, src.col * SRC_TILE, src.row * SRC_TILE, SRC_TILE, SRC_TILE, dx, dy, S, S);
  } else {
    const img = await loadCached(`${PACK_ROOT}/${src.path}`);
    ctx.drawImage(img, 0, 0, img.width, img.height, dx, dy, S, S);
  }
  const tint = TINTED_TEXTURES.get(name);
  if (tint) applyTint(ctx, dx, dy, S, S, tint);
}

async function drawAllFaces(ctx: CanvasRenderingContext2D): Promise<void> {
  await Promise.all(
    TEXTURE_LIST.map(async (name, idx) => {
      const dx = (idx % TEXTURES_PER_ROW) * S;
      const dy = Math.floor(idx / TEXTURES_PER_ROW) * S;
      try {
        await drawOneFace(ctx, name, dx, dy);
      } catch {
        drawFallback(ctx, dx, dy);
      }
    }),
  );
}

export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const W = TEXTURES_PER_ROW * S,
    H = N_BLOCK_ROWS * S;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  // willReadFrequently: the atlas is read back tile by tile via getImageData
  // while it is assembled, which the browser otherwise warns about.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Cannot create 2d context');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  await drawAllFaces(ctx);
  atlasCanvasRef = canvas;
  const t = new THREE.CanvasTexture(canvas);
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.flipY = false;
  return t;
}

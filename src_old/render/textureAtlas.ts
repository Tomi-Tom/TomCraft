import * as THREE from 'three';
import { BlockType } from '../engine/chunk';

// ─── Atlas layout ──────────────────────────────────────────────────────────────
//
//  Each block occupies one "cell" in the atlas.
//  A cell matches the cube-net PNG format (64×48 px, 4×3 face tiles):
//
//    col:  0     1     2     3
//    row 0:      [Top ]
//    row 1: [Lt] [Fr]  [Rt]  [Bk]
//    row 2:      [Bot]
//
//  Cells are packed BLOCKS_PER_ROW per atlas row.
//  Atlas size = (BLOCKS_PER_ROW × 4 × S) × (N_BLOCK_ROWS × 3 × S) = 512 × 192 px
//
//  tileIndex (mesher → shader) = blockIdx * FACES_PER_BLOCK + faceIdx
//    0 = top(+Y)  1 = bottom(-Y)  2 = front(+Z)
//    3 = back(-Z) 4 = right(+X)   5 = left(-X)

const S = 16;

export const NET_COLS        = 4;
export const NET_ROWS        = 3;
export const FACES_PER_BLOCK = 6;
export const BLOCKS_PER_ROW  = 8;

// (netCol, netRow) for each faceIdx
export const FACE_NET: readonly [number, number][] = [
  [1, 0], // 0 top
  [1, 2], // 1 bottom
  [1, 1], // 2 front  (+Z)
  [3, 1], // 3 back   (-Z)
  [2, 1], // 4 right  (+X)
  [0, 1], // 5 left   (-X)
];

// Ordered block list — index in this array = cell index in the atlas.
// Each entry: [BlockType, filename (without .png)]
const BLOCK_ORDER: [BlockType, string][] = [
  [BlockType.GRASS,           'grass'],
  [BlockType.DIRT,            'dirt'],
  [BlockType.STONE,           'stone'],
  [BlockType.SAND,            'sand'],
  [BlockType.WATER,           'water'],
  [BlockType.WOOD,            'wood'],
  [BlockType.LEAVES,          'leaves'],
  [BlockType.BEDROCK,         'bedrock'],
  [BlockType.COBBLESTONE,     'cobblestone'],
  [BlockType.GRAVEL,          'gravel'],
  [BlockType.COAL_ORE,        'coal_ore'],
  [BlockType.IRON_ORE,        'iron_ore'],
  [BlockType.SNOW_GRASS,      'snow_grass'],
  [BlockType.BIRCH_WOOD,      'birch_wood'],
  [BlockType.BIRCH_LEAVES,    'birch_leaves'],
  [BlockType.SPRUCE_WOOD,     'spruce_wood'],
  [BlockType.SPRUCE_LEAVES,   'spruce_leaves'],
  [BlockType.PODZOL,          'podzol'],
  [BlockType.CACTUS,          'cactus'],
  [BlockType.RED_SAND,        'red_sand'],
  [BlockType.OAK_PLANKS,      'oak_planks'],
  [BlockType.GLASS,           'glass'],
  [BlockType.SANDSTONE,       'sandstone'],
  [BlockType.STONE_BRICKS,    'stone_bricks'],
  [BlockType.CRAFTING_TABLE,  'crafting_table'],
  [BlockType.GOLD_ORE,        'gold_ore'],
  [BlockType.DIAMOND_ORE,     'diamond_ore'],
  [BlockType.TALL_GRASS,      'tall_grass'],
  [BlockType.ROSE,            'rose'],
  [BlockType.DANDELION,       'dandelion'],
  [BlockType.FERN,            'fern'],
  [BlockType.POPPY,           'poppy'],
];

export const N_BLOCKS     = BLOCK_ORDER.length;                    // 32
export const N_BLOCK_ROWS = Math.ceil(N_BLOCKS / BLOCKS_PER_ROW); // 4

// BlockType → cell index (used by mesher to compute tileIndex)
export const BLOCK_IDX: Partial<Record<number, number>> = {};
for (let i = 0; i < BLOCK_ORDER.length; i++) BLOCK_IDX[BLOCK_ORDER[i][0]] = i;

// ─── Atlas assembly ────────────────────────────────────────────────────────────

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error(`[atlas] failed to load ${url}`));
    img.src = url;
  });
}

export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const W = BLOCKS_PER_ROW * NET_COLS * S;   // 512 px
  const H = N_BLOCK_ROWS  * NET_ROWS  * S;   // 192 px

  const canvas = document.createElement('canvas');
  canvas.width  = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  // Load all block PNGs in parallel then stamp each into its atlas cell
  await Promise.all(
    BLOCK_ORDER.map(async ([, name], idx) => {
      const cellX = (idx % BLOCKS_PER_ROW) * NET_COLS * S;
      const cellY = Math.floor(idx / BLOCKS_PER_ROW) * NET_ROWS * S;
      try {
        const img = await loadImage(`/assets/textures/blocks/${name}.png`);
        ctx.drawImage(img, cellX, cellY, NET_COLS * S, NET_ROWS * S);
      } catch {
        console.warn(`[atlas] ${name}.png missing — using magenta fallback`);
        ctx.fillStyle = '#ff00ff';
        ctx.fillRect(cellX + S, cellY, S, S);
        ctx.fillRect(cellX, cellY + S, NET_COLS * S, S);
        ctx.fillRect(cellX + S, cellY + 2 * S, S, S);
      }
    }),
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter       = THREE.NearestFilter;
  tex.minFilter       = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY           = false;
  return tex;
}

import * as THREE from 'three';

// 4×4 grid of 16 px tiles → 64×64 canvas atlas.
export const ATLAS_COLS = 4;
const TILE_SIZE = 16;

// Tile index → PNG filename in public/assets/textures/blocks/.
// The index is what getTile() in mesher.ts returns.
export const TILE_NAMES = [
  'grass_top',   // 0
  'grass_side',  // 1
  'dirt',        // 2
  'stone',       // 3
  'sand',        // 4
  'water',       // 5
  'wood_top',    // 6
  'wood_side',   // 7
  'leaves',      // 8
  'bedrock',     // 9
  'cobblestone', // 10
  'gravel',      // 11
  'coal_ore',    // 12
  'iron_ore',    // 13
  'snow_top',    // 14
  'snow_side',   // 15
];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => resolve(img);
    img.onerror = () => reject(new Error(`Cannot load texture: ${url}`));
    img.src = url;
  });
}

/**
 * Pack all block PNGs into a single 64×64 CanvasTexture.
 *
 * PNG files load without tainting the canvas (same-origin, no SVG workaround
 * needed).  UV (0,0) = top-left of the canvas = atlas row 0.
 * tex.flipY = false keeps this convention consistent in the shader.
 */
export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const size   = TILE_SIZE * ATLAS_COLS; // 64 px
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;

  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  await Promise.all(
    TILE_NAMES.map(async (name, i) => {
      const col = i % ATLAS_COLS;
      const row = Math.floor(i / ATLAS_COLS);
      const img = await loadImage(`/assets/textures/blocks/${name}.png`);
      ctx.drawImage(img, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }),
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter       = THREE.NearestFilter;
  tex.minFilter       = THREE.NearestFilter;
  tex.generateMipmaps = false;
  // Keep canvas coordinate convention: canvas y=0 (top) = UV v=0.
  // The shader computes atlasUV = (col + fract(u), row + fract(v)) / ATLAS_COLS.
  tex.flipY = false;
  return tex;
}

import * as THREE from 'three';

// 8×4 grid of 16 px tiles → 128×64 canvas atlas.
export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 5;
const TILE_SIZE = 16;

// Tile index → PNG filename in public/assets/textures/blocks/.
// Layout: row 0 = tiles 0-7, row 1 = tiles 8-15, row 2 = tiles 16-23, row 3 = tiles 24-31
export const TILE_NAMES = [
  // Row 0 — original blocks
  'grass_top',    //  0
  'grass_side',   //  1
  'dirt',         //  2
  'stone',        //  3
  'sand',         //  4
  'water',        //  5
  'wood_top',     //  6  (oak)
  'wood_side',    //  7  (oak)
  // Row 1 — original blocks continued
  'leaves',       //  8  (oak)
  'bedrock',      //  9
  'cobblestone',  // 10
  'gravel',       // 11
  'coal_ore',     // 12
  'iron_ore',     // 13
  'snow_top',     // 14  (snow_grass top face)
  'snow_side',    // 15  (snow_grass side face)
  // Row 2 — birch & spruce trees
  'birch_top',    // 16
  'birch_side',   // 17
  'birch_leaves', // 18
  'spruce_top',   // 19
  'spruce_side',  // 20
  'spruce_leaves',// 21
  'podzol_top',   // 22  (taiga forest floor)
  'podzol_side',  // 23
  // Row 3 — biome blocks + decorative cross sprites
  'cactus_top',   // 24
  'cactus_side',  // 25
  'red_sand',     // 26  (mesa biome)
  'tall_grass',   // 27
  'rose',         // 28
  'dandelion',    // 29
  'fern',         // 30
  'poppy',        // 31
  // Row 4 — craftable blocks
  'oak_planks',   // 32
  'glass',        // 33
  'sandstone',    // 34
  'stone_bricks', // 35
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
  const canvas = document.createElement('canvas');
  canvas.width  = TILE_SIZE * ATLAS_COLS; // 128 px
  canvas.height = TILE_SIZE * ATLAS_ROWS; //  64 px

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

import * as THREE from 'three';

// 4×4 grid of 16 px tiles → 64×64 canvas atlas.
export const ATLAS_GRID = 4;
const TILE_SIZE = 16;

// Tile index → SVG filename.  The index is what getTile() in mesher.ts returns.
const TILE_NAMES = [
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

/**
 * Load an SVG via fetch → Blob URL → <img>.
 * Using a Blob URL prevents the browser from tainting the canvas
 * (which would block WebGL from using it as a texture).
 */
async function loadSvgImage(url: string): Promise<HTMLImageElement> {
  const res  = await fetch(url);
  const blob = await res.blob();
  const blobUrl = URL.createObjectURL(blob);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload  = () => { URL.revokeObjectURL(blobUrl); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(blobUrl); reject(new Error(`Cannot load texture: ${url}`)); };
    img.src = blobUrl;
  });
}

export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const size   = TILE_SIZE * ATLAS_GRID; // 64 px
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;

  const ctx = canvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  await Promise.all(
    TILE_NAMES.map(async (name, i) => {
      const col = i % ATLAS_GRID;
      const row = Math.floor(i / ATLAS_GRID);
      const img = await loadSvgImage(`/assets/textures/blocks/${name}.svg`);
      ctx.drawImage(img, col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);
    }),
  );

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter       = THREE.NearestFilter;
  tex.minFilter       = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY           = false; // keep canvas y=0 at UV v=0 (atlas top-left)
  return tex;
}

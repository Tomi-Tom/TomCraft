import * as THREE from 'three';
import { BlockType } from '../world/block/blockType';

// ─── Atlas layout ──────────────────────────────────────────────────────────────
//  Each block occupies one cell in the atlas.
//  A cell matches the cube-net PNG format (64x48 px, 4x3 face tiles):
//
//    col:  0     1     2     3
//    row 0:      [Top ]
//    row 1: [Lt] [Fr]  [Rt]  [Bk]
//    row 2:      [Bot]
//
//  tileIndex = blockIdx * FACES_PER_BLOCK + faceIdx

export const S = 32;

export const NET_COLS = 4;
export const NET_ROWS = 3;
export const FACES_PER_BLOCK = 6;
export const BLOCKS_PER_ROW = 8;

// (netCol, netRow) for each faceIdx — must match BlockFace enum order
export const FACE_NET: readonly [number, number][] = [
  [1, 0], // 0 top
  [1, 2], // 1 bottom
  [1, 1], // 2 front  (+Z)
  [3, 1], // 3 back   (-Z)
  [0, 1], // 4 left   (-X)
  [2, 1], // 5 right  (+X)
];

// Block order — index = cell index in atlas
const BLOCK_ORDER: [BlockType, string][] = [
  [BlockType.GRASS, 'grass'],
  [BlockType.DIRT, 'dirt'],
  [BlockType.STONE, 'stone'],
  [BlockType.SAND, 'sand'],
  [BlockType.WATER, 'water'],
  [BlockType.WOOD_OAK, 'wood'],
  [BlockType.LEAVES_OAK, 'leaves'],
  [BlockType.BEDROCK, 'bedrock'],
  [BlockType.COBBLESTONE, 'cobblestone'],
  [BlockType.GRAVEL, 'gravel'],
  [BlockType.COAL_ORE, 'coal_ore'],
  [BlockType.IRON_ORE, 'iron_ore'],
  [BlockType.SNOW_GRASS, 'snow_grass'],
  [BlockType.WOOD_BIRCH, 'birch_wood'],
  [BlockType.LEAVES_BIRCH, 'birch_leaves'],
  [BlockType.WOOD_SPRUCE, 'spruce_wood'],
  [BlockType.LEAVES_SPRUCE, 'spruce_leaves'],
  [BlockType.PODZOL, 'podzol'],
  [BlockType.CACTUS, 'cactus'],
  [BlockType.RED_SAND, 'red_sand'],
  [BlockType.PLANKS_OAK, 'oak_planks'],
  [BlockType.GLASS, 'glass'],
  [BlockType.SANDSTONE, 'sandstone'],
  [BlockType.STONE_BRICKS, 'stone_bricks'],
  [BlockType.CRAFTING_TABLE, 'crafting_table'],
  [BlockType.GOLD_ORE, 'gold_ore'],
  [BlockType.DIAMOND_ORE, 'diamond_ore'],
  [BlockType.TALL_GRASS, 'tall_grass'],
  [BlockType.FLOWER_RED, 'rose'],
  [BlockType.DANDELION, 'dandelion'],
  [BlockType.FERN, 'fern'],
  [BlockType.POPPY, 'poppy'],
  [BlockType.SNOW_BLOCK, 'snow_block'],
  [BlockType.MOSSY_STONE_BRICKS, 'mossy_stone_bricks'],
  [BlockType.PLANKS_SPRUCE, 'spruce_planks'],
  [BlockType.PLANKS_BIRCH, 'birch_planks'],
  [BlockType.FENCE, 'fence'],
  [BlockType.LADDER, 'ladder'],
  [BlockType.LANTERN, 'lantern'],
  [BlockType.WOOL, 'wool'],
  [BlockType.RED_SANDSTONE, 'red_sandstone'],
  [BlockType.FARMLAND, 'farmland'],
  [BlockType.LAVA, 'lava'],
  [BlockType.DOOR_OAK, 'door_oak'],
  [BlockType.DOOR_BIRCH, 'door_birch'],
  [BlockType.DOOR_SPRUCE, 'door_spruce'],
  [BlockType.DOOR_OAK_OPEN, 'door_oak_open'],
  [BlockType.DOOR_BIRCH_OPEN, 'door_birch_open'],
  [BlockType.DOOR_SPRUCE_OPEN, 'door_spruce_open'],
  [BlockType.TORCH, 'torch'],
  [BlockType.CHEST, 'chest'],
  [BlockType.FURNACE, 'furnace'],
  [BlockType.FURNACE_LIT, 'furnace_lit'],
  [BlockType.BED_HEAD, 'bed_head'],
  [BlockType.BED_FOOT, 'bed_foot'],
  [BlockType.SLAB_OAK, 'oak_planks'],
  [BlockType.SLAB_STONE, 'stone'],
  [BlockType.SLAB_COBBLE, 'cobblestone'],
  [BlockType.STAIRS_OAK, 'oak_planks'],
  [BlockType.STAIRS_STONE, 'stone'],
  [BlockType.STAIRS_COBBLE, 'cobblestone'],
  [BlockType.SPAWNER, 'stone_bricks'],
  [BlockType.TNT, 'red_sand'],
  [BlockType.SIGN, 'oak_planks'],
  // Redstone
  [BlockType.REDSTONE_DUST, 'redstone_dust'],
  [BlockType.REDSTONE_TORCH, 'redstone_torch'],
  [BlockType.REDSTONE_TORCH_OFF, 'redstone_torch_off'],
  [BlockType.LEVER, 'lever'],
  [BlockType.BUTTON_STONE, 'stone'],
  [BlockType.BUTTON_WOOD, 'oak_planks'],
  [BlockType.PRESSURE_PLATE_STONE, 'stone'],
  [BlockType.PRESSURE_PLATE_WOOD, 'oak_planks'],
  [BlockType.REPEATER, 'repeater'],
  [BlockType.REPEATER_ON, 'repeater_on'],
  [BlockType.COMPARATOR, 'comparator'],
  [BlockType.COMPARATOR_ON, 'comparator_on'],
  [BlockType.REDSTONE_LAMP, 'redstone_lamp'],
  [BlockType.REDSTONE_LAMP_ON, 'redstone_lamp_on'],
  [BlockType.PISTON, 'piston'],
  [BlockType.STICKY_PISTON, 'sticky_piston'],
  [BlockType.PISTON_HEAD, 'piston_head'],
  [BlockType.DISPENSER, 'dispenser'],
  [BlockType.DROPPER, 'dropper'],
  // Rails
  [BlockType.RAIL, 'rail'],
  [BlockType.POWERED_RAIL, 'powered_rail'],
  [BlockType.POWERED_RAIL_ON, 'powered_rail_on'],
  // Doors/gates
  [BlockType.IRON_DOOR, 'iron_door'],
  [BlockType.IRON_DOOR_OPEN, 'iron_door_open'],
  [BlockType.TRAPDOOR_OAK, 'trapdoor_oak'],
  [BlockType.TRAPDOOR_OAK_OPEN, 'trapdoor_oak_open'],
  [BlockType.FENCE_GATE_OAK, 'fence_gate_oak'],
  [BlockType.FENCE_GATE_OAK_OPEN, 'fence_gate_oak_open'],
];

export const N_BLOCKS = BLOCK_ORDER.length;
export const N_BLOCK_ROWS = Math.ceil(N_BLOCKS / BLOCKS_PER_ROW);

/** Populated after buildTextureAtlas() resolves. */
let atlasCanvasRef: HTMLCanvasElement | null = null;

/** Returns the atlas canvas (available after buildTextureAtlas). */
export function getAtlasCanvas(): HTMLCanvasElement | null {
  return atlasCanvasRef;
}

// BlockType -> cell index (used by mesher)
export const BLOCK_IDX: Partial<Record<number, number>> = {};
for (let i = 0; i < BLOCK_ORDER.length; i++) {
  BLOCK_IDX[BLOCK_ORDER[i][0]] = i;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`[atlas] failed: ${url}`));
    img.src = url;
  });
}

function drawFallback(ctx: CanvasRenderingContext2D, cellX: number, cellY: number): void {
  ctx.fillStyle = '#ff00ff';
  ctx.fillRect(cellX + S, cellY, S, S);
  ctx.fillRect(cellX, cellY + S, NET_COLS * S, S);
  ctx.fillRect(cellX + S, cellY + 2 * S, S, S);
}

export async function buildTextureAtlas(): Promise<THREE.CanvasTexture> {
  const W = BLOCKS_PER_ROW * NET_COLS * S;
  const H = N_BLOCK_ROWS * NET_ROWS * S;

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Cannot create 2d context');
  ctx.imageSmoothingEnabled = false;

  await Promise.all(
    BLOCK_ORDER.map(async ([, name], idx) => {
      const cellX = (idx % BLOCKS_PER_ROW) * NET_COLS * S;
      const cellY = Math.floor(idx / BLOCKS_PER_ROW) * NET_ROWS * S;
      try {
        const img = await loadImage(`/assets/textures/blocks/${name}.png`);
        ctx.drawImage(img, cellX, cellY, NET_COLS * S, NET_ROWS * S);
      } catch {
        console.warn(`[atlas] ${name}.png missing — magenta fallback`);
        drawFallback(ctx, cellX, cellY);
      }
    }),
  );

  atlasCanvasRef = canvas;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.flipY = false;
  return tex;
}

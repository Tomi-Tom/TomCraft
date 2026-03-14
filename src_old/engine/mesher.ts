import { Chunk, BlockType, BLOCK_TRANSPARENT, BLOCK_CROSS, CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH } from './chunk';
import { BLOCK_IDX, FACES_PER_BLOCK } from '../render/textureAtlas';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChunkNeighbors {
  px: Chunk | null; // +X
  nx: Chunk | null; // -X
  pz: Chunk | null; // +Z
  nz: Chunk | null; // -Z
}

export interface MeshData {
  positions:   Float32Array;
  normals:     Float32Array;
  // Per-vertex color:
  //   textured block  → (lm, lm, lm)   light-only factor, shader multiplies by texel
  //   untextured block → (r*lm, g*lm, b*lm)  baked solid color
  colors:      Float32Array;
  // Per-vertex tile UV in "tile-space":
  //   (0,0) → (w,0) → (w,h) → (0,h)  where w,h = quad size in blocks
  //   shader does fract() to tile every block, then maps to atlas cell
  tileUVs:     Float32Array;
  // Per-vertex atlas tile index (0..15) or -1 to use vertex color instead
  tileIndices: Float32Array;
  indices:     Uint32Array;
}

// ─── Atlas tile index per block face ─────────────────────────────────────────
//
// tileIndex = blockIdx * FACES_PER_BLOCK + faceIdx
//
// Face indices:
//   0 = top    (+Y)
//   1 = bottom (-Y)
//   2 = front  (+Z)
//   3 = back   (-Z)
//   4 = right  (+X)
//   5 = left   (-X)
//
// Cross sprites always use face 2 (front) — that's where their texture is drawn.
//
// d = axis (0=X, 1=Y, 2=Z), backFace = normal points in -d direction.
// Returns -1 to fall back to vertex color.

const FACE_TOP    = 0;
const FACE_BOTTOM = 1;
const FACE_FRONT  = 2;  // +Z
const FACE_BACK   = 3;  // -Z
const FACE_RIGHT  = 4;  // +X
const FACE_LEFT   = 5;  // -X

function getTile(type: number, d: number, backFace: boolean): number {
  const idx = BLOCK_IDX[type];
  if (idx === undefined) return -1;

  if (BLOCK_CROSS[type]) return idx * FACES_PER_BLOCK + FACE_FRONT;

  let face: number;
  if      (d === 1 && !backFace) face = FACE_TOP;
  else if (d === 1 &&  backFace) face = FACE_BOTTOM;
  else if (d === 2 && !backFace) face = FACE_FRONT;
  else if (d === 2 &&  backFace) face = FACE_BACK;
  else if (d === 0 && !backFace) face = FACE_RIGHT;
  else                           face = FACE_LEFT;

  return idx * FACES_PER_BLOCK + face;
}

// ─── Solid color per block type [r, g, b] in 0..1 (fallback / tileIndex=-1) ──
const BLOCK_COLORS: Record<number, [number, number, number]> = {
  [BlockType.GRASS]:         [0.29, 0.55, 0.16],
  [BlockType.DIRT]:          [0.48, 0.30, 0.17],
  [BlockType.STONE]:         [0.53, 0.53, 0.53],
  [BlockType.SAND]:          [0.83, 0.75, 0.41],
  [BlockType.WATER]:         [0.19, 0.38, 0.75],
  [BlockType.WOOD]:          [0.55, 0.36, 0.17],
  [BlockType.LEAVES]:        [0.24, 0.48, 0.12],
  [BlockType.BEDROCK]:       [0.24, 0.24, 0.24],
  [BlockType.COBBLESTONE]:   [0.42, 0.42, 0.42],
  [BlockType.GRAVEL]:        [0.47, 0.44, 0.38],
  [BlockType.COAL_ORE]:      [0.35, 0.35, 0.35],
  [BlockType.IRON_ORE]:      [0.53, 0.42, 0.25],
  [BlockType.SNOW_GRASS]:    [0.78, 0.80, 0.88],
  [BlockType.BIRCH_WOOD]:    [0.83, 0.80, 0.73],
  [BlockType.BIRCH_LEAVES]:  [0.29, 0.57, 0.15],
  [BlockType.SPRUCE_WOOD]:   [0.36, 0.25, 0.11],
  [BlockType.SPRUCE_LEAVES]: [0.15, 0.23, 0.08],
  [BlockType.PODZOL]:        [0.29, 0.19, 0.10],
  [BlockType.CACTUS]:        [0.23, 0.44, 0.13],
  [BlockType.RED_SAND]:      [0.69, 0.36, 0.16],
  [BlockType.OAK_PLANKS]:   [0.78, 0.62, 0.37],
  [BlockType.GLASS]:        [0.67, 0.80, 0.87],
  [BlockType.SANDSTONE]:    [0.82, 0.72, 0.38],
  [BlockType.STONE_BRICKS]:   [0.52, 0.52, 0.52],
  [BlockType.CRAFTING_TABLE]: [0.55, 0.36, 0.17],
  [BlockType.GOLD_ORE]:       [0.53, 0.42, 0.10],
  [BlockType.DIAMOND_ORE]:    [0.22, 0.72, 0.78],
};

// Cheap directional shading per axis.
const FACE_LIGHT      = [0.75, 1.00, 0.85]; // front faces (normal +d)
const FACE_LIGHT_BACK = [0.75, 0.55, 0.85]; // back  faces (normal -d)

// Chunk dimension array [X, Y, Z].
const DIMS = [CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH];

// Max mask entries = max(u-dim * v-dim).
const MASK_SIZE = 1024;

// ─── Face visibility ──────────────────────────────────────────────────────────

function shouldRender(a: number, b: number): boolean {
  if (a === BlockType.AIR) return false;
  if (BLOCK_CROSS[a]) return false; // cross sprites have no cube faces
  if (BLOCK_TRANSPARENT[b]) {
    // Render the face of `a` if `b` is transparent, unless both are the same
    // transparent type (e.g. water-water or leaves-leaves interfaces are hidden).
    return a !== b;
  }
  return false;
}

// ─── Greedy mesher ────────────────────────────────────────────────────────────

// ─── Cross-sprite quad emitter ────────────────────────────────────────────────
// Emits two diagonal quads (forming an X) for each cross-block in the chunk.
// Both quads are double-sided and share the same tile texture.

function buildCrossQuads(
  chunk:   Chunk,
  pos: number[], nrm: number[], clr: number[],
  tuv: number[], tid: number[], idx: number[],
): void {
  const lm = 0.95; // slightly below max brightness for gentle shading

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const type = chunk.getBlock(x, y, z);
        if (!BLOCK_CROSS[type]) continue;
        const tile = getTile(type, 1, false);
        if (tile < 0) continue;

        // Two quads:
        //   Q1: (x,y,z)→(x+1,y,z+1)→(x+1,y+1,z+1)→(x,y+1,z)   NW-SE diagonal
        //   Q2: (x+1,y,z)→(x,y,z+1)→(x,y+1,z+1)→(x+1,y+1,z)   NE-SW diagonal
        // Both rendered front+back (double-sided) for visibility from all angles.

        for (let q = 0; q < 2; q++) {
          const vi = pos.length / 3;

          if (q === 0) {
            pos.push(
              x,   y,   z,
              x+1, y,   z+1,
              x+1, y+1, z+1,
              x,   y+1, z,
            );
          } else {
            pos.push(
              x+1, y,   z,
              x,   y,   z+1,
              x,   y+1, z+1,
              x+1, y+1, z,
            );
          }

          // Normals pointing upward — gives consistent Y-face brightness.
          nrm.push(0,1,0, 0,1,0, 0,1,0, 0,1,0);
          clr.push(lm,lm,lm, lm,lm,lm, lm,lm,lm, lm,lm,lm);

          // UV: bottom-left→bottom-right→top-right→top-left of the sprite.
          // v=1 at bottom (ground), v=0 at top (tips) — matches atlas convention.
          tuv.push(0,1, 1,1, 1,0, 0,0);
          tid.push(tile, tile, tile, tile);

          // Front face
          idx.push(vi, vi+1, vi+2, vi, vi+2, vi+3);
          // Back face (reversed winding for double-sided rendering)
          idx.push(vi, vi+2, vi+1, vi, vi+3, vi+2);
        }
      }
    }
  }
}

// ─── Greedy mesher ────────────────────────────────────────────────────────────

export function buildChunkMesh(chunk: Chunk, neighbors: ChunkNeighbors): MeshData | null {
  const getBlock = (x: number, y: number, z: number): number => {
    if (y < 0 || y >= CHUNK_HEIGHT) return BlockType.AIR;
    if (x < 0)            return neighbors.nx?.getBlock(CHUNK_WIDTH  + x, y, z) ?? BlockType.AIR;
    if (x >= CHUNK_WIDTH) return neighbors.px?.getBlock(x - CHUNK_WIDTH, y, z)  ?? BlockType.AIR;
    if (z < 0)            return neighbors.nz?.getBlock(x, y, CHUNK_DEPTH + z)  ?? BlockType.AIR;
    if (z >= CHUNK_DEPTH) return neighbors.pz?.getBlock(x, y, z - CHUNK_DEPTH)  ?? BlockType.AIR;
    return chunk.getBlock(x, y, z);
  };

  const pos: number[] = [];
  const nrm: number[] = [];
  const clr: number[] = [];
  const tuv: number[] = []; // tile UV (u, v) — 2 floats per vertex
  const tid: number[] = []; // tile index   — 1 float  per vertex
  const idx: number[] = [];

  const mask = new Int32Array(MASK_SIZE);
  const q    = [0, 0, 0];
  const qx   = [0, 0, 0];
  const du   = [0, 0, 0];
  const dv   = [0, 0, 0];

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;

    q[0] = 0; q[1] = 0; q[2] = 0;
    q[d] = 1;

    for (let slice = -1; slice < DIMS[d]; slice++) {

      // Build 2-D face mask
      let n = 0;
      for (let j = 0; j < DIMS[v]; j++) {
        for (let i = 0; i < DIMS[u]; i++, n++) {
          const c = [0, 0, 0];
          c[d] = slice; c[u] = i; c[v] = j;

          const a = getBlock(c[0], c[1], c[2]);
          const b = getBlock(c[0] + q[0], c[1] + q[1], c[2] + q[2]);

          if (shouldRender(a, b))      mask[n] =  a;
          else if (shouldRender(b, a)) mask[n] = -b;
          else                         mask[n] =  0;
        }
      }

      // Greedy merge + quad emission
      n = 0;
      for (let j = 0; j < DIMS[v]; j++) {
        for (let i = 0; i < DIMS[u]; ) {
          const c = mask[n];
          if (c === 0) { i++; n++; continue; }

          let w = 1;
          while (i + w < DIMS[u] && mask[n + w] === c) w++;

          let h = 1;
          outer: for (; j + h < DIMS[v]; h++) {
            for (let k = 0; k < w; k++) {
              if (mask[n + k + h * DIMS[u]] !== c) break outer;
            }
          }

          const backFace = c < 0;
          const type     = Math.abs(c);
          const lm       = backFace ? FACE_LIGHT_BACK[d] : FACE_LIGHT[d];
          const tile     = getTile(type, d, backFace);
          const [cr, cg, cb] = BLOCK_COLORS[type] ?? [0.5, 0.5, 0.5];

          const nx = d === 0 ? (backFace ? -1 : 1) : 0;
          const ny = d === 1 ? (backFace ? -1 : 1) : 0;
          const nz = d === 2 ? (backFace ? -1 : 1) : 0;

          qx[d] = slice + 1; qx[u] = i; qx[v] = j;
          du[0] = 0; du[1] = 0; du[2] = 0; du[u] = w;
          dv[0] = 0; dv[1] = 0; dv[2] = 0; dv[v] = h;

          const vi = pos.length / 3;

          pos.push(
            qx[0],              qx[1],              qx[2],
            qx[0]+du[0],        qx[1]+du[1],        qx[2]+du[2],
            qx[0]+du[0]+dv[0],  qx[1]+du[1]+dv[1],  qx[2]+du[2]+dv[2],
            qx[0]+dv[0],        qx[1]+dv[1],         qx[2]+dv[2],
          );
          nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);

          // Textured: emit light factor as grey so shader can multiply texture RGB.
          // Vertex-color fallback: emit baked color.
          if (tile >= 0) {
            clr.push(lm, lm, lm,  lm, lm, lm,  lm, lm, lm,  lm, lm, lm);
          } else {
            clr.push(
              cr*lm, cg*lm, cb*lm,
              cr*lm, cg*lm, cb*lm,
              cr*lm, cg*lm, cb*lm,
              cr*lm, cg*lm, cb*lm,
            );
          }

          // Tile UVs in tile-space — shader does fract() to tile every block.
          // UV convention: U=horizontal, V=vertical with V=0=top (flipY=false).
          //
          //  d=0 (X-face): u=Y(vertical), v=Z(horizontal)
          //    → swap axes and invert V so U tracks Z and V tracks Y↑
          //  d=2 (Z-face): u=X(horizontal), v=Y(vertical)
          //    → only invert V (Y=0 is bottom, but V=0 is top of texture)
          //  d=1 (Y-face, top/bottom): flat tiling, no correction needed.
          if (d === 0) {
            tuv.push(0, w,  0, 0,  h, 0,  h, w);
          } else if (d === 2) {
            tuv.push(0, h,  w, h,  w, 0,  0, 0);
          } else {
            tuv.push(0, 0,  w, 0,  w, h,  0, h);
          }
          tid.push(tile, tile, tile, tile);

          if (!backFace) idx.push(vi, vi+1, vi+2, vi, vi+2, vi+3);
          else           idx.push(vi, vi+2, vi+1, vi, vi+3, vi+2);

          // Clear merged rectangle
          for (let l = 0; l < h; l++)
            for (let k = 0; k < w; k++)
              mask[n + k + l * DIMS[u]] = 0;

          i += w; n += w;
        }
      }
    }
  }

  // Emit cross-sprite quads (flowers, tall grass, etc.)
  buildCrossQuads(chunk, pos, nrm, clr, tuv, tid, idx);

  if (pos.length === 0) return null;

  return {
    positions:   new Float32Array(pos),
    normals:     new Float32Array(nrm),
    colors:      new Float32Array(clr),
    tileUVs:     new Float32Array(tuv),
    tileIndices: new Float32Array(tid),
    indices:     new Uint32Array(idx),
  };
}

import { Chunk, BlockType, CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH } from './chunk';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ChunkNeighbors {
  px: Chunk | null; // +X
  nx: Chunk | null; // -X
  pz: Chunk | null; // +Z
  nz: Chunk | null; // -Z
}

export interface MeshData {
  positions: Float32Array;
  normals:   Float32Array;
  colors:    Float32Array; // per-vertex RGB, block color × face light
  indices:   Uint32Array;
}

// ─── Solid color per block type [r, g, b] in 0..1 ────────────────────────────
const BLOCK_COLORS: Record<number, [number, number, number]> = {
  [BlockType.GRASS]:       [0.29, 0.55, 0.16],
  [BlockType.DIRT]:        [0.48, 0.30, 0.17],
  [BlockType.STONE]:       [0.53, 0.53, 0.53],
  [BlockType.SAND]:        [0.83, 0.75, 0.41],
  [BlockType.WATER]:       [0.19, 0.38, 0.75],
  [BlockType.WOOD]:        [0.55, 0.36, 0.17],
  [BlockType.LEAVES]:      [0.24, 0.48, 0.12],
  [BlockType.BEDROCK]:     [0.24, 0.24, 0.24],
  [BlockType.COBBLESTONE]: [0.42, 0.42, 0.42],
  [BlockType.GRAVEL]:      [0.47, 0.44, 0.38],
  [BlockType.COAL_ORE]:    [0.35, 0.35, 0.35],
  [BlockType.IRON_ORE]:    [0.53, 0.42, 0.25],
  [BlockType.SNOW_GRASS]:  [0.78, 0.80, 0.88],
};

// Cheap directional shading per axis (simulates ambient occlusion cheaply).
// d=0 (X): 0.75, d=1 (Y top): 1.0, d=1 (Y bottom): 0.55, d=2 (Z): 0.85
const FACE_LIGHT      = [0.75, 1.00, 0.85]; // front faces per axis
const FACE_LIGHT_BACK = [0.75, 0.55, 0.85]; // back  faces per axis

// Chunk dimension array [X, Y, Z] — for axis-generic iteration.
const DIMS = [CHUNK_WIDTH, CHUNK_HEIGHT, CHUNK_DEPTH];

// Max mask entries = max(u-dim * v-dim) across all 3 axes.
// d=0 → u=Y(64) v=Z(16) = 1024; d=1 → u=Z(16) v=X(16) = 256; d=2 → u=X(16) v=Y(64) = 1024
const MASK_SIZE = 1024;

// ─── Face visibility ──────────────────────────────────────────────────────────

/**
 * Returns true when block A's face toward block B should be rendered.
 * Rules:
 *  - AIR has no faces.
 *  - Any non-air face into AIR is always visible.
 *  - Solid face into WATER is visible (you can see through water).
 *  - Two same-type transparent blocks don't show internal faces.
 */
function shouldRender(a: number, b: number): boolean {
  if (a === BlockType.AIR) return false;
  if (b === BlockType.AIR) return true;
  if (b === BlockType.WATER && a !== BlockType.WATER) return true;
  return false;
}

// ─── Greedy mesher ────────────────────────────────────────────────────────────

/**
 * Greedy meshing algorithm (Mikola Lysenko, extended with neighbor chunk lookup).
 *
 * For each of the 3 axes, sweeps every slice and builds a 2-D mask of visible
 * faces.  Adjacent same-type faces are merged into the largest possible quad.
 * This dramatically reduces vertex count for flat terrain and solid walls.
 *
 * Returns null when the chunk contains no renderable geometry.
 */
export function buildChunkMesh(chunk: Chunk, neighbors: ChunkNeighbors): MeshData | null {
  // Neighbor-aware block getter — handles all 4 side boundaries + Y clamp.
  const getBlock = (x: number, y: number, z: number): number => {
    if (y < 0 || y >= CHUNK_HEIGHT) return BlockType.AIR;
    if (x < 0)            return neighbors.nx?.getBlock(CHUNK_WIDTH  + x, y, z)            ?? BlockType.AIR;
    if (x >= CHUNK_WIDTH) return neighbors.px?.getBlock(x - CHUNK_WIDTH, y, z)             ?? BlockType.AIR;
    if (z < 0)            return neighbors.nz?.getBlock(x, y, CHUNK_DEPTH + z)            ?? BlockType.AIR;
    if (z >= CHUNK_DEPTH) return neighbors.pz?.getBlock(x, y, z - CHUNK_DEPTH)            ?? BlockType.AIR;
    return chunk.getBlock(x, y, z);
  };

  const pos: number[] = [];
  const nrm: number[] = [];
  const clr: number[] = [];
  const idx: number[] = [];

  const mask = new Int32Array(MASK_SIZE);
  const q    = [0, 0, 0]; // unit step in d-direction
  const qx   = [0, 0, 0]; // quad corner
  const du   = [0, 0, 0]; // quad width  vector
  const dv   = [0, 0, 0]; // quad height vector

  for (let d = 0; d < 3; d++) {
    const u = (d + 1) % 3;
    const v = (d + 2) % 3;

    q[0] = 0; q[1] = 0; q[2] = 0;
    q[d] = 1;

    // Loop from slice -1 so we catch the chunk's outer boundary faces.
    for (let slice = -1; slice < DIMS[d]; slice++) {

      // ── Build 2-D face mask ────────────────────────────────────────────────
      let n = 0;
      for (let j = 0; j < DIMS[v]; j++) {
        for (let i = 0; i < DIMS[u]; i++, n++) {
          const c = [0, 0, 0];
          c[d] = slice; c[u] = i; c[v] = j;

          const a = getBlock(c[0], c[1], c[2]);
          const b = getBlock(c[0] + q[0], c[1] + q[1], c[2] + q[2]);

          if (shouldRender(a, b))      mask[n] =  a; // front face (normal +d)
          else if (shouldRender(b, a)) mask[n] = -b; // back  face (normal -d)
          else                         mask[n] =  0;
        }
      }

      // ── Greedy merge + quad emission ──────────────────────────────────────
      n = 0;
      for (let j = 0; j < DIMS[v]; j++) {
        for (let i = 0; i < DIMS[u]; ) {
          const c = mask[n];
          if (c === 0) { i++; n++; continue; }

          // Max width
          let w = 1;
          while (i + w < DIMS[u] && mask[n + w] === c) w++;

          // Max height
          let h = 1;
          outer: for (; j + h < DIMS[v]; h++) {
            for (let k = 0; k < w; k++) {
              if (mask[n + k + h * DIMS[u]] !== c) break outer;
            }
          }

          // ── Emit quad ──────────────────────────────────────────────────────
          const backFace = c < 0;
          const type     = Math.abs(c);
          const lm       = backFace ? FACE_LIGHT_BACK[d] : FACE_LIGHT[d];
          const [cr, cg, cb] = BLOCK_COLORS[type] ?? [0.5, 0.5, 0.5];

          const nx = d === 0 ? (backFace ? -1 : 1) : 0;
          const ny = d === 1 ? (backFace ? -1 : 1) : 0;
          const nz = d === 2 ? (backFace ? -1 : 1) : 0;

          // Face plane sits at slice+1 for both front and back faces.
          qx[d] = slice + 1; qx[u] = i; qx[v] = j;
          du[0] = 0; du[1] = 0; du[2] = 0; du[u] = w;
          dv[0] = 0; dv[1] = 0; dv[2] = 0; dv[v] = h;

          const vi = pos.length / 3;

          // 4 vertices (CCW when viewed from the normal)
          pos.push(
            qx[0],              qx[1],              qx[2],
            qx[0]+du[0],        qx[1]+du[1],        qx[2]+du[2],
            qx[0]+du[0]+dv[0],  qx[1]+du[1]+dv[1],  qx[2]+du[2]+dv[2],
            qx[0]+dv[0],        qx[1]+dv[1],         qx[2]+dv[2],
          );
          nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
          clr.push(
            cr*lm, cg*lm, cb*lm,
            cr*lm, cg*lm, cb*lm,
            cr*lm, cg*lm, cb*lm,
            cr*lm, cg*lm, cb*lm,
          );

          // Winding reversed for back faces so normals face outward.
          if (!backFace) idx.push(vi, vi+1, vi+2, vi, vi+2, vi+3);
          else           idx.push(vi, vi+2, vi+1, vi, vi+3, vi+2);

          // ── Clear merged rectangle ────────────────────────────────────────
          for (let l = 0; l < h; l++)
            for (let k = 0; k < w; k++)
              mask[n + k + l * DIMS[u]] = 0;

          i += w; n += w;
        }
      }
    }
  }

  if (pos.length === 0) return null;

  return {
    positions: new Float32Array(pos),
    normals:   new Float32Array(nrm),
    colors:    new Float32Array(clr),
    indices:   new Uint32Array(idx),
  };
}

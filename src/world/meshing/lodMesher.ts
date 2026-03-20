import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../block/blockFace';
import { isSolid, isTransparent, isCrossSprite } from '../block/blockRegistry';
import { getFaceTextureIndex } from '../../render/textureAtlas';
import { Chunk } from '../chunk/chunk';
import type { RawGeometry } from './greedyMesher';

const LOD_W = CHUNK_WIDTH / 2; // 8
const LOD_D = CHUNK_DEPTH / 2; // 8
const LOD_H = CHUNK_HEIGHT / 2; // 32
const LOD_VOL = LOD_W * LOD_D * LOD_H;

/* prettier-ignore */
const FACE_VERTS: Record<BlockFace, number[][]> = {
  [BlockFace.TOP]:    [[0,1,1],[1,1,1],[1,1,0],[0,1,0]],
  [BlockFace.BOTTOM]: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],
  [BlockFace.FRONT]:  [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],
  [BlockFace.BACK]:   [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],
  [BlockFace.LEFT]:   [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],
  [BlockFace.RIGHT]:  [[1,0,1],[1,0,0],[1,1,0],[1,1,1]],
};

/* prettier-ignore */
const FACE_UVS: number[][] = [[0,1],[1,1],[1,0],[0,0]];
const FACES: BlockFace[] = [
  BlockFace.TOP,
  BlockFace.BOTTOM,
  BlockFace.FRONT,
  BlockFace.BACK,
  BlockFace.LEFT,
  BlockFace.RIGHT,
];

interface LodBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  aoArr: Float32Array;
  lightArr: Float32Array;
  animTypes: Float32Array;
  tileIndices: Float32Array;
  indices: Uint32Array;
  vc: number;
  ic: number;
}

function lodIndex(x: number, y: number, z: number): number {
  return y * LOD_W * LOD_D + z * LOD_W + x;
}

function createLodBuffers(): LodBuffers {
  const maxFaces = LOD_VOL * 6;
  const maxVerts = maxFaces * 4;
  return {
    positions: new Float32Array(maxVerts * 3),
    normals: new Float32Array(maxVerts * 3),
    uvs: new Float32Array(maxVerts * 2),
    colors: new Float32Array(maxVerts * 3),
    aoArr: new Float32Array(maxVerts),
    lightArr: new Float32Array(maxVerts),
    animTypes: new Float32Array(maxVerts),
    tileIndices: new Float32Array(maxVerts),
    indices: new Uint32Array(maxFaces * 6),
    vc: 0,
    ic: 0,
  };
}

function shouldEmitFace(
  ds: Uint8Array,
  lx: number,
  ly: number,
  lz: number,
  face: BlockFace,
): boolean {
  const n = FACE_NORMALS[face];
  const nx = lx + n[0],
    ny = ly + n[1],
    nz = lz + n[2];
  if (nx < 0 || nx >= LOD_W || ny < 0 || ny >= LOD_H || nz < 0 || nz >= LOD_D) return true;
  return ds[lodIndex(nx, ny, nz)] === BlockType.AIR;
}

function writeLodVerts(
  buf: LodBuffers,
  wx: number,
  wy: number,
  wz: number,
  n: readonly number[],
  verts: number[][],
  light: number,
  tile: number,
): void {
  const { vc } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i;
    buf.positions[vi * 3] = wx + verts[i][0] * 2;
    buf.positions[vi * 3 + 1] = wy + verts[i][1] * 2;
    buf.positions[vi * 3 + 2] = wz + verts[i][2] * 2;
    buf.normals[vi * 3] = n[0];
    buf.normals[vi * 3 + 1] = n[1];
    buf.normals[vi * 3 + 2] = n[2];
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = light;
    buf.colors[vi * 3 + 1] = light;
    buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = 1.0;
    buf.lightArr[vi] = 0;
    buf.animTypes[vi] = 0;
    buf.tileIndices[vi] = tile;
  }
}

function emitLodFace(
  buf: LodBuffers,
  wx: number,
  wy: number,
  wz: number,
  face: BlockFace,
  block: BlockType,
): void {
  const n = FACE_NORMALS[face];
  const tile = getFaceTextureIndex(block, face);
  writeLodVerts(buf, wx, wy, wz, n, FACE_VERTS[face], FACE_LIGHT[face], tile);

  const { vc, ic } = buf;
  buf.indices[ic] = vc;
  buf.indices[ic + 1] = vc + 1;
  buf.indices[ic + 2] = vc + 2;
  buf.indices[ic + 3] = vc;
  buf.indices[ic + 4] = vc + 2;
  buf.indices[ic + 5] = vc + 3;
  buf.vc = vc + 4;
  buf.ic = ic + 6;
}

function extractLodGeometry(buf: LodBuffers): RawGeometry {
  const { vc, ic } = buf;
  return {
    positions: buf.positions.subarray(0, vc * 3),
    normals: buf.normals.subarray(0, vc * 3),
    uvs: buf.uvs.subarray(0, vc * 2),
    colors: buf.colors.subarray(0, vc * 3),
    indices: buf.indices.subarray(0, ic),
    ao: buf.aoArr.subarray(0, vc),
    light: buf.lightArr.subarray(0, vc),
    animTypes: buf.animTypes.subarray(0, vc),
    tileIndices: buf.tileIndices.subarray(0, vc),
    vertCount: vc,
    indexCount: ic,
  };
}

/** Find the majority solid block type in a 2x2x2 group, resetting counts after. */
function majorityBlock(
  chunk: Chunk,
  bx: number,
  by: number,
  bz: number,
  counts: Uint16Array,
): BlockType {
  const used: number[] = [];
  for (let dx = 0; dx < 2; dx++)
    for (let dy = 0; dy < 2; dy++)
      for (let dz = 0; dz < 2; dz++) {
        const bt = chunk.getBlock(bx + dx, by + dy, bz + dz);
        if (bt === BlockType.AIR || isCrossSprite(bt) || (isTransparent(bt) && !isSolid(bt)))
          continue;
        if (counts[bt] === 0) used.push(bt);
        counts[bt]++;
      }
  let best = BlockType.AIR;
  let bestCount = 0;
  for (const bt of used) {
    if (counts[bt] > bestCount) {
      bestCount = counts[bt];
      best = bt as BlockType;
    }
    counts[bt] = 0;
  }
  return best;
}

/** Downsample a chunk by merging each 2x2x2 group into one super-block. */
export function downsampleChunk(chunk: Chunk): Uint8Array {
  const ds = new Uint8Array(LOD_VOL);
  const counts = new Uint16Array(256);

  for (let ly = 0; ly < LOD_H; ly++)
    for (let lz = 0; lz < LOD_D; lz++)
      for (let lx = 0; lx < LOD_W; lx++) {
        ds[lodIndex(lx, ly, lz)] = majorityBlock(chunk, lx * 2, ly * 2, lz * 2, counts);
      }
  return ds;
}

/** Build a simplified LOD mesh from a chunk's downsampled data. */
export function buildLodMesh(chunk: Chunk): RawGeometry {
  const ds = downsampleChunk(chunk);
  const buf = createLodBuffers();

  for (let ly = 0; ly < LOD_H; ly++)
    for (let lz = 0; lz < LOD_D; lz++)
      for (let lx = 0; lx < LOD_W; lx++) {
        const block = ds[lodIndex(lx, ly, lz)] as BlockType;
        if (block === BlockType.AIR) continue;
        for (const face of FACES) {
          if (!shouldEmitFace(ds, lx, ly, lz, face)) continue;
          emitLodFace(buf, lx * 2, ly * 2, lz * 2, face, block);
        }
      }

  return extractLodGeometry(buf);
}

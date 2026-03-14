import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../block/blockFace';
import { isSolid, isTransparent, isCrossSprite, getAtlasIndex } from '../block/blockRegistry';
import { Chunk } from '../chunk/chunk';

export type NeighborChunks = {
  px?: Chunk;
  nx?: Chunk;
  pz?: Chunk;
  nz?: Chunk;
};

export interface RawGeometry {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
  ao: Float32Array;
  tileIndices: Float32Array;
  vertCount: number;
  indexCount: number;
}

const FACES: BlockFace[] = [
  BlockFace.TOP,
  BlockFace.BOTTOM,
  BlockFace.FRONT,
  BlockFace.BACK,
  BlockFace.LEFT,
  BlockFace.RIGHT,
];

/* prettier-ignore */
// Vertices: cross(e1,e2) of first triangle must match the outward face normal.
// Pattern: bottom-left, bottom-right, top-right, top-left (viewed from outside)
const FACE_VERTS: Record<BlockFace, number[][]> = {
  [BlockFace.TOP]:    [[0,1,1],[1,1,1],[1,1,0],[0,1,0]],   // cross→(0,+1,0) ✓
  [BlockFace.BOTTOM]: [[0,0,0],[1,0,0],[1,0,1],[0,0,1]],   // cross→(0,-1,0) ✓
  [BlockFace.FRONT]:  [[0,0,1],[1,0,1],[1,1,1],[0,1,1]],   // cross→(0,0,+1) ✓
  [BlockFace.BACK]:   [[1,0,0],[0,0,0],[0,1,0],[1,1,0]],   // cross→(0,0,-1) ✓
  [BlockFace.LEFT]:   [[0,0,0],[0,0,1],[0,1,1],[0,1,0]],   // cross→(-1,0,0) ✓
  [BlockFace.RIGHT]:  [[1,0,1],[1,0,0],[1,1,0],[1,1,1]],   // cross→(+1,0,0) ✓
};

/* AO corner offsets per face per vertex: [side1, side2, corner] */
const AO_OFFSETS: Record<BlockFace, number[][][]> = buildAoOffsets();

function buildAoOffsets(): Record<BlockFace, number[][][]> {
  const result: Record<number, number[][][]> = {};
  for (const face of FACES) {
    const n = FACE_NORMALS[face];
    const verts = FACE_VERTS[face];
    const offsets: number[][][] = [];
    for (const v of verts) {
      offsets.push(computeCornerOffsets(v, n, face));
    }
    result[face] = offsets;
  }
  return result as Record<BlockFace, number[][][]>;
}

function computeCornerOffsets(v: number[], n: number[], face: BlockFace): number[][] {
  const tangents = getTangents(face);
  const [t1, t2] = tangents;
  const center = [v[0] + n[0] * 0.5, v[1] + n[1] * 0.5, v[2] + n[2] * 0.5];
  const s1dir = sign3(v, center, t1);
  const s2dir = sign3(v, center, t2);
  return [s1dir, s2dir, [s1dir[0] + s2dir[0], s1dir[1] + s2dir[1], s1dir[2] + s2dir[2]]];
}

function sign3(v: number[], c: number[], axis: number[]): number[] {
  const d = (v[0] - c[0]) * axis[0] + (v[1] - c[1]) * axis[1] + (v[2] - c[2]) * axis[2];
  const s = d >= 0 ? 1 : -1;
  return [axis[0] * s, axis[1] * s, axis[2] * s];
}

function getTangents(face: BlockFace): number[][] {
  switch (face) {
    case BlockFace.TOP:
    case BlockFace.BOTTOM:
      return [
        [1, 0, 0],
        [0, 0, 1],
      ];
    case BlockFace.FRONT:
    case BlockFace.BACK:
      return [
        [1, 0, 0],
        [0, 1, 0],
      ];
    case BlockFace.LEFT:
    case BlockFace.RIGHT:
      return [
        [0, 0, 1],
        [0, 1, 0],
      ];
  }
}

function getBlockWithNeighbors(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  neighbors?: NeighborChunks,
): BlockType {
  if (x < 0) return neighbors?.nx ? neighbors.nx.getBlock(x + CHUNK_WIDTH, y, z) : BlockType.AIR;
  if (x >= CHUNK_WIDTH)
    return neighbors?.px ? neighbors.px.getBlock(x - CHUNK_WIDTH, y, z) : BlockType.AIR;
  if (z < 0) return neighbors?.nz ? neighbors.nz.getBlock(x, y, z + CHUNK_DEPTH) : BlockType.AIR;
  if (z >= CHUNK_DEPTH)
    return neighbors?.pz ? neighbors.pz.getBlock(x, y, z - CHUNK_DEPTH) : BlockType.AIR;
  return chunk.getBlock(x, y, z);
}

function shouldCull(
  src: BlockType,
  nx: number,
  ny: number,
  nz: number,
  chunk: Chunk,
  neighbors?: NeighborChunks,
): boolean {
  const neighbor = getBlockWithNeighbors(chunk, nx, ny, nz, neighbors);
  if (neighbor === BlockType.AIR) return false;
  if (isCrossSprite(neighbor)) return false;
  if (isTransparent(src) && isTransparent(neighbor) && src === neighbor) return true;
  if (isSolid(neighbor) && !isTransparent(neighbor)) return true;
  return false;
}

function sampleAo(
  x: number,
  y: number,
  z: number,
  n: number[],
  offsets: number[][][],
  chunk: Chunk,
  neighbors?: NeighborChunks,
): number[] {
  const ao: number[] = [0, 0, 0, 0];
  for (let i = 0; i < 4; i++) {
    const [s1, s2, cn] = offsets[i];
    const b1 = isSolid(
      getBlockWithNeighbors(chunk, x + n[0] + s1[0], y + n[1] + s1[1], z + n[2] + s1[2], neighbors),
    )
      ? 1
      : 0;
    const b2 = isSolid(
      getBlockWithNeighbors(chunk, x + n[0] + s2[0], y + n[1] + s2[1], z + n[2] + s2[2], neighbors),
    )
      ? 1
      : 0;
    const bc = isSolid(
      getBlockWithNeighbors(chunk, x + n[0] + cn[0], y + n[1] + cn[1], z + n[2] + cn[2], neighbors),
    )
      ? 1
      : 0;
    ao[i] = (3 - b1 - b2 - bc) / 3;
  }
  return ao;
}

// UVs for all faces — vertices are always BL,BR,TR,TL viewed from outside.
// With flipY=false: UV(0,0)=tile top-left, UV(1,1)=tile bottom-right.
// BL→(0,1), BR→(1,1), TR→(1,0), TL→(0,0)
const FACE_UVS = [
  [0, 1],
  [1, 1],
  [1, 0],
  [0, 0],
];

interface MeshBuffers {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  aoArr: Float32Array;
  tileIndices: Float32Array;
  indices: Uint32Array;
  vc: number;
  ic: number;
}

function emitFace(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  ao: number[],
  block: BlockType,
): void {
  const n = FACE_NORMALS[face],
    verts = FACE_VERTS[face];
  const light = FACE_LIGHT[face],
    tile = getAtlasIndex(block) * 6 + face;
  const flip = ao[0] + ao[2] > ao[1] + ao[3];
  const { vc, ic } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i;
    buf.positions[vi * 3] = x + verts[i][0];
    buf.positions[vi * 3 + 1] = y + verts[i][1];
    buf.positions[vi * 3 + 2] = z + verts[i][2];
    buf.normals[vi * 3] = n[0];
    buf.normals[vi * 3 + 1] = n[1];
    buf.normals[vi * 3 + 2] = n[2];
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = light;
    buf.colors[vi * 3 + 1] = light;
    buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = ao[i];
    buf.tileIndices[vi] = tile;
  }
  if (flip) {
    buf.indices[ic] = vc + 1;
    buf.indices[ic + 1] = vc + 2;
    buf.indices[ic + 2] = vc;
    buf.indices[ic + 3] = vc + 2;
    buf.indices[ic + 4] = vc + 3;
    buf.indices[ic + 5] = vc;
  } else {
    buf.indices[ic] = vc;
    buf.indices[ic + 1] = vc + 1;
    buf.indices[ic + 2] = vc + 2;
    buf.indices[ic + 3] = vc;
    buf.indices[ic + 4] = vc + 2;
    buf.indices[ic + 5] = vc + 3;
  }
  buf.vc = vc + 4;
  buf.ic = ic + 6;
}

export function greedyMesh(chunk: Chunk, neighbors?: NeighborChunks): RawGeometry {
  const maxVerts = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT * 24;
  const buf: MeshBuffers = {
    positions: new Float32Array(maxVerts * 3),
    normals: new Float32Array(maxVerts * 3),
    uvs: new Float32Array(maxVerts * 2),
    colors: new Float32Array(maxVerts * 3),
    aoArr: new Float32Array(maxVerts),
    tileIndices: new Float32Array(maxVerts),
    indices: new Uint32Array(maxVerts * 2),
    vc: 0,
    ic: 0,
  };
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block === BlockType.AIR || isCrossSprite(block)) continue;
        for (const face of FACES) {
          const n = FACE_NORMALS[face];
          if (shouldCull(block, x + n[0], y + n[1], z + n[2], chunk, neighbors)) continue;
          emitFace(
            buf,
            x,
            y,
            z,
            face,
            sampleAo(x, y, z, n, AO_OFFSETS[face], chunk, neighbors),
            block,
          );
        }
      }
  return {
    positions: buf.positions.subarray(0, buf.vc * 3),
    normals: buf.normals.subarray(0, buf.vc * 3),
    uvs: buf.uvs.subarray(0, buf.vc * 2),
    colors: buf.colors.subarray(0, buf.vc * 3),
    indices: buf.indices.subarray(0, buf.ic),
    ao: buf.aoArr.subarray(0, buf.vc),
    tileIndices: buf.tileIndices.subarray(0, buf.vc),
    vertCount: buf.vc,
    indexCount: buf.ic,
  };
}

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isCrossSprite, getAtlasIndex } from '../block/blockRegistry';
import { Chunk } from '../chunk/chunk';
import type { RawGeometry } from './greedyMesher';

const CROSS_VERTS: number[][][] = [
  [
    [0, 0, 0],
    [0, 1, 0],
    [1, 1, 1],
    [1, 0, 1],
  ],
  [
    [1, 0, 1],
    [1, 1, 1],
    [0, 1, 0],
    [0, 0, 0],
  ],
  [
    [1, 0, 0],
    [1, 1, 0],
    [0, 1, 1],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [0, 1, 1],
    [1, 1, 0],
    [1, 0, 0],
  ],
];
const CROSS_UVS = [
  [0, 1],
  [0, 0],
  [1, 0],
  [1, 1],
];

interface CrossBuf {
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

function emitCrossBlock(buf: CrossBuf, x: number, y: number, z: number, tile: number): void {
  for (const quad of CROSS_VERTS) {
    const { vc } = buf;
    for (let i = 0; i < 4; i++) {
      const vi = vc + i;
      buf.positions[vi * 3] = x + quad[i][0];
      buf.positions[vi * 3 + 1] = y + quad[i][1];
      buf.positions[vi * 3 + 2] = z + quad[i][2];
      buf.normals[vi * 3] = 0;
      buf.normals[vi * 3 + 1] = 1;
      buf.normals[vi * 3 + 2] = 0;
      buf.uvs[vi * 2] = CROSS_UVS[i][0];
      buf.uvs[vi * 2 + 1] = CROSS_UVS[i][1];
      buf.colors[vi * 3] = 0.8;
      buf.colors[vi * 3 + 1] = 0.8;
      buf.colors[vi * 3 + 2] = 0.8;
      buf.aoArr[vi] = 1.0;
      buf.tileIndices[vi] = tile;
    }
    const { ic } = buf;
    buf.indices[ic] = vc;
    buf.indices[ic + 1] = vc + 1;
    buf.indices[ic + 2] = vc + 2;
    buf.indices[ic + 3] = vc;
    buf.indices[ic + 4] = vc + 2;
    buf.indices[ic + 5] = vc + 3;
    buf.vc = vc + 4;
    buf.ic = ic + 6;
  }
}

function createCrossBuf(): CrossBuf {
  const maxVerts = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT * 8;
  return {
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
}

export function buildCrossSprites(chunk: Chunk): RawGeometry {
  const buf = createCrossBuf();
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block !== BlockType.AIR && isCrossSprite(block))
          emitCrossBlock(buf, x, y, z, getAtlasIndex(block) * 6 + 2);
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

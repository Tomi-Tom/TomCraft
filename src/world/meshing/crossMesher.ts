import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isCrossSprite, getAtlasIndex } from '../block/blockRegistry';
import { Chunk } from '../chunk/chunk';
import type { RawGeometry } from './greedyMesher';

// Cross quads in CCW order when viewed from the front of each diagonal
const CROSS_VERTS: number[][][] = [
  // Quad 1: diagonal, CCW from one side
  [[0,0,0],[0,1,0],[1,1,1],[1,0,1]],
  // Quad 1 back face (visible from other side)
  [[1,0,1],[1,1,1],[0,1,0],[0,0,0]],
  // Quad 2: other diagonal, CCW
  [[1,0,0],[1,1,0],[0,1,1],[0,0,1]],
  // Quad 2 back face
  [[0,0,1],[0,1,1],[1,1,0],[1,0,0]],
];

const CROSS_UVS = [[0,1],[0,0],[1,0],[1,1]];

export function buildCrossSprites(chunk: Chunk): RawGeometry {
  const maxVerts = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT * 8;
  const positions = new Float32Array(maxVerts * 3);
  const normals = new Float32Array(maxVerts * 3);
  const uvs = new Float32Array(maxVerts * 2);
  const colors = new Float32Array(maxVerts * 3);
  const aoArr = new Float32Array(maxVerts);
  const tileIndices = new Float32Array(maxVerts);
  const indices = new Uint32Array(maxVerts * 2);
  let vc = 0, ic = 0;

  for (let y = 0; y < CHUNK_HEIGHT; y++) {
    for (let z = 0; z < CHUNK_DEPTH; z++) {
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block === BlockType.AIR || !isCrossSprite(block)) continue;
        const tile = getAtlasIndex(block) * 6;
        for (const quad of CROSS_VERTS) {
          for (let i = 0; i < 4; i++) {
            const vi = vc + i;
            positions[vi*3]   = x + quad[i][0];
            positions[vi*3+1] = y + quad[i][1];
            positions[vi*3+2] = z + quad[i][2];
            normals[vi*3] = 0; normals[vi*3+1] = 1; normals[vi*3+2] = 0;
            uvs[vi*2] = CROSS_UVS[i][0]; uvs[vi*2+1] = CROSS_UVS[i][1];
            colors[vi*3] = 0.8; colors[vi*3+1] = 0.8; colors[vi*3+2] = 0.8;
            aoArr[vi] = 1.0;
            tileIndices[vi] = tile;
          }
          indices[ic]=vc; indices[ic+1]=vc+1; indices[ic+2]=vc+2;
          indices[ic+3]=vc; indices[ic+4]=vc+2; indices[ic+5]=vc+3;
          vc += 4; ic += 6;
        }
      }
    }
  }

  return {
    positions: positions.subarray(0, vc * 3),
    normals: normals.subarray(0, vc * 3),
    uvs: uvs.subarray(0, vc * 2),
    colors: colors.subarray(0, vc * 3),
    indices: indices.subarray(0, ic),
    ao: aoArr.subarray(0, vc),
    tileIndices: tileIndices.subarray(0, vc),
    vertCount: vc,
    indexCount: ic,
  };
}

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockFace, FACE_NORMALS, FACE_LIGHT } from '../block/blockFace';
import { BlockType } from '../block/blockType';
import { getFaceTextureIndex } from '../../render/textureAtlas';

export const FACE_UVS = [
  [0, 1],
  [1, 1],
  [1, 0],
  [0, 0],
];

export interface MeshBuffers {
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

export function createMeshBuffers(): MeshBuffers {
  const maxVerts = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT * 24;
  return {
    positions: new Float32Array(maxVerts * 3),
    normals: new Float32Array(maxVerts * 3),
    uvs: new Float32Array(maxVerts * 2),
    colors: new Float32Array(maxVerts * 3),
    aoArr: new Float32Array(maxVerts),
    lightArr: new Float32Array(maxVerts),
    animTypes: new Float32Array(maxVerts),
    tileIndices: new Float32Array(maxVerts),
    indices: new Uint32Array(maxVerts * 2),
    vc: 0,
    ic: 0,
  };
}

export function emitFaceVerts(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  ao: number[],
  verts: number[][],
  blockLight = 0,
  animType = 0,
): void {
  const n = FACE_NORMALS[face],
    light = FACE_LIGHT[face],
    nl = blockLight / 15;
  const { vc } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i,
      v = verts[i];
    buf.positions[vi * 3] = x + v[0];
    buf.positions[vi * 3 + 1] = y + v[1];
    buf.positions[vi * 3 + 2] = z + v[2];
    buf.normals[vi * 3] = n[0];
    buf.normals[vi * 3 + 1] = n[1];
    buf.normals[vi * 3 + 2] = n[2];
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = light;
    buf.colors[vi * 3 + 1] = light;
    buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = ao[i];
    buf.lightArr[vi] = nl;
    buf.animTypes[vi] = animType;
  }
}

export function emitFaceIndices(
  buf: MeshBuffers,
  ao: number[],
  block: BlockType,
  face: BlockFace,
): void {
  const tile = getFaceTextureIndex(block, face);
  const { vc, ic } = buf;
  for (let i = 0; i < 4; i++) buf.tileIndices[vc + i] = tile;
  const flip = ao[0] + ao[2] > ao[1] + ao[3];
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

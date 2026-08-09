/**
 * @file crossMesher.ts
 * @description Builds double-quad cross sprite geometry for grass, ferns and flowers in a chunk
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { isCrossSprite } from '../block/blockRegistry';
import { getFaceTextureIndex } from '../../render/textureAtlas';
import { Chunk } from '../chunk/chunk';
import {
  acquireMeshBuffers,
  ensureVertCapacity,
  extractGeometry,
  type MeshBuffers,
  type RawGeometry,
} from './meshBuffers';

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

function emitCrossVert(
  buf: MeshBuffers,
  vi: number,
  px: number,
  py: number,
  pz: number,
  u: number,
  v: number,
  light: number,
  tile: number,
): void {
  buf.positions[vi * 3] = px;
  buf.positions[vi * 3 + 1] = py;
  buf.positions[vi * 3 + 2] = pz;
  buf.normals[vi * 3] = 0;
  buf.normals[vi * 3 + 1] = 1;
  buf.normals[vi * 3 + 2] = 0;
  buf.uvs[vi * 2] = u;
  buf.uvs[vi * 2 + 1] = v;
  buf.colors[vi * 3] = 0.8;
  buf.colors[vi * 3 + 1] = 0.8;
  buf.colors[vi * 3 + 2] = 0.8;
  buf.aoArr[vi] = 1.0;
  buf.lightArr[vi] = light;
  buf.animTypes[vi] = 2;
  buf.tileIndices[vi] = tile;
}

function emitCrossBlock(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  tile: number,
  blockLight: number,
): void {
  const nl = blockLight / 15;
  for (const quad of CROSS_VERTS) {
    ensureVertCapacity(buf, 4);
    const { vc, ic } = buf;
    for (let i = 0; i < 4; i++)
      emitCrossVert(
        buf,
        vc + i,
        x + quad[i][0],
        y + quad[i][1],
        z + quad[i][2],
        CROSS_UVS[i][0],
        CROSS_UVS[i][1],
        nl,
        tile,
      );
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

export function buildCrossSprites(chunk: Chunk): RawGeometry {
  const buf = acquireMeshBuffers('cross');
  for (let y = 0; y < CHUNK_HEIGHT; y++)
    for (let z = 0; z < CHUNK_DEPTH; z++)
      for (let x = 0; x < CHUNK_WIDTH; x++) {
        const block = chunk.getBlock(x, y, z);
        if (block !== BlockType.AIR && isCrossSprite(block))
          emitCrossBlock(
            buf,
            x,
            y,
            z,
            getFaceTextureIndex(block as BlockType, 2),
            chunk.getBlockLight(x, y, z),
          );
      }
  return extractGeometry(buf);
}

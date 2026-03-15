import { BlockFace, FACE_LIGHT } from '../block/blockFace';
import { isDoor, isClosedDoor } from '../block/blockRegistry';
import { BlockType } from '../block/blockType';
import { type MeshBuffers, FACE_UVS, emitFaceIndices } from './meshBuffers';
import { getBlockRotation } from '../block/blockMeta';
import type { Chunk } from '../chunk/chunk';
import { type FaceDef, DOOR_CLOSED, DOOR_OPEN, CACTUS_FACES } from './customBlockGeometry';
import {
  LADDER_FACES,
  LANTERN_FACES,
  TORCH_FACES,
  FENCE_FACES,
  BED_FACES,
} from './customBlockGeometry2';
import { SLAB_FACES, STAIR_FACES } from './customBlockGeometry3';
import { isBed } from '../block/blockRegistry';

// ─── Public API ──────────────────────────────────────────────────────────────

/** Returns true if this block has custom (non-cube) geometry. */
export function hasCustomGeometry(block: BlockType): boolean {
  return (
    isDoor(block) ||
    isBed(block) ||
    isSlab(block) ||
    isStair(block) ||
    block === BlockType.CACTUS ||
    block === BlockType.LADDER ||
    block === BlockType.LANTERN ||
    block === BlockType.FENCE ||
    block === BlockType.TORCH
  );
}

export function isSlab(block: BlockType): boolean {
  return (
    block === BlockType.SLAB_OAK ||
    block === BlockType.SLAB_STONE ||
    block === BlockType.SLAB_COBBLE
  );
}

export function isStair(block: BlockType): boolean {
  return (
    block === BlockType.STAIRS_OAK ||
    block === BlockType.STAIRS_STONE ||
    block === BlockType.STAIRS_COBBLE
  );
}

/** Emit custom geometry faces for a non-cube block. */
export function emitCustomBlock(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  block: BlockType,
  chunk: Chunk,
): void {
  const faces = getCustomFaces(block);
  const needsRot = isDoor(block) || isBed(block) || isStair(block);
  const rot = needsRot ? getBlockRotation(chunk, x, y, z) : 0;
  for (const [face, baseVerts] of faces) {
    const verts = rot > 0 ? baseVerts.map((v) => rotateVert(v, rot)) : baseVerts;
    emitVerts(buf, x, y, z, face, verts);
    emitFaceIndices(buf, [1, 1, 1, 1], block, face);
  }
}

function getCustomFaces(block: BlockType): FaceDef[] {
  if (isDoor(block)) return isClosedDoor(block) ? DOOR_CLOSED : DOOR_OPEN;
  if (isBed(block)) return BED_FACES;
  if (isSlab(block)) return SLAB_FACES;
  if (isStair(block)) return STAIR_FACES;
  if (block === BlockType.CACTUS) return CACTUS_FACES;
  if (block === BlockType.LADDER) return LADDER_FACES;
  if (block === BlockType.LANTERN) return LANTERN_FACES;
  if (block === BlockType.TORCH) return TORCH_FACES;
  return FENCE_FACES;
}

function rotateVert(v: number[], rot: number): number[] {
  if (rot === 0) return v;
  let vx = v[0] - 0.5,
    vz = v[2] - 0.5;
  for (let i = 0; i < rot; i++) {
    const tmp = vx;
    vx = -vz;
    vz = tmp;
  }
  return [vx + 0.5, v[1], vz + 0.5];
}

function emitVerts(
  buf: MeshBuffers,
  x: number,
  y: number,
  z: number,
  face: BlockFace,
  verts: number[][],
): void {
  const light = FACE_LIGHT[face];
  const { vc } = buf;
  for (let i = 0; i < 4; i++) {
    const vi = vc + i;
    buf.positions[vi * 3] = x + verts[i][0];
    buf.positions[vi * 3 + 1] = y + verts[i][1];
    buf.positions[vi * 3 + 2] = z + verts[i][2];
    buf.normals[vi * 3] = buf.normals[vi * 3 + 1] = buf.normals[vi * 3 + 2] = 0;
    buf.uvs[vi * 2] = FACE_UVS[i][0];
    buf.uvs[vi * 2 + 1] = FACE_UVS[i][1];
    buf.colors[vi * 3] = buf.colors[vi * 3 + 1] = buf.colors[vi * 3 + 2] = light;
    buf.aoArr[vi] = 1;
  }
}

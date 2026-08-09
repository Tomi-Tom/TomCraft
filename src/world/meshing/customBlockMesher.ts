/**
 * @file customBlockMesher.ts
 * @description Detects non-cube blocks and emits their rotated custom face geometry into mesh buffers
 * @author Tomi-Tom
 */

import { BlockFace, FACE_LIGHT } from '../block/blockFace';
import { BlockType } from '../block/blockType';
import { type MeshBuffers, FACE_UVS, emitFaceIndices, ensureVertCapacity } from './meshBuffers';
import { getBlockRotation } from '../block/blockMeta';
import type { Chunk } from '../chunk/chunk';
import { type FaceDef, CACTUS_FACES } from './customBlockGeometry';
import {
  LADDER_FACES,
  LANTERN_FACES,
  TORCH_FACES,
  FENCE_FACES,
  BED_FACES,
} from './customBlockGeometry2';
import { SLAB_FACES, STAIR_FACES, SIGN_FACES } from './customBlockGeometry3';
import {
  REDSTONE_DUST_FACES,
  REDSTONE_TORCH_FACES,
  LEVER_FACES,
  BUTTON_FACES,
  PRESSURE_PLATE_FACES,
  REPEATER_FACES,
} from './redstoneGeometry';
import { RAIL_FACES } from './railDoorGeometry';
import { isBed } from '../block/blockRegistry';

// ─── Public API ──────────────────────────────────────────────────────────────

/** Returns true if this block has custom (non-cube) geometry. */
export function hasCustomGeometry(block: BlockType): boolean {
  return (
    isBed(block) ||
    isSlab(block) ||
    isStair(block) ||
    isButton(block) ||
    isPressurePlate(block) ||
    isRepeater(block) ||
    isRail(block) ||
    block === BlockType.CACTUS ||
    block === BlockType.LADDER ||
    block === BlockType.LANTERN ||
    block === BlockType.FENCE ||
    block === BlockType.TORCH ||
    block === BlockType.SIGN ||
    block === BlockType.REDSTONE_DUST ||
    block === BlockType.REDSTONE_TORCH ||
    block === BlockType.REDSTONE_TORCH_OFF ||
    block === BlockType.LEVER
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

export function isButton(block: BlockType): boolean {
  return block === BlockType.BUTTON_STONE || block === BlockType.BUTTON_WOOD;
}

export function isPressurePlate(block: BlockType): boolean {
  return block === BlockType.PRESSURE_PLATE_STONE || block === BlockType.PRESSURE_PLATE_WOOD;
}

export function isRepeater(block: BlockType): boolean {
  return (
    block === BlockType.REPEATER ||
    block === BlockType.REPEATER_ON ||
    block === BlockType.COMPARATOR ||
    block === BlockType.COMPARATOR_ON
  );
}

export function isRail(block: BlockType): boolean {
  return (
    block === BlockType.RAIL ||
    block === BlockType.POWERED_RAIL ||
    block === BlockType.POWERED_RAIL_ON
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
  const needsRot = isBed(block) || isStair(block) || block === BlockType.LADDER;
  const rot = needsRot ? getBlockRotation(chunk, x, y, z) : 0;
  // Same normalisation as emitFaceVerts: block light 0..15 mapped to 0..1.
  const nl = chunk.getBlockLight(x, y, z) / 15;
  for (const [face, baseVerts] of faces) {
    const verts = rot > 0 ? baseVerts.map((v) => rotateVert(v, rot)) : baseVerts;
    emitVerts(buf, x, y, z, face, verts, nl);
    emitFaceIndices(buf, [1, 1, 1, 1], block, face);
  }
}

function getCustomFaces(block: BlockType): FaceDef[] {
  if (isBed(block)) return BED_FACES;
  if (isSlab(block)) return SLAB_FACES;
  if (isStair(block)) return STAIR_FACES;
  if (isRail(block)) return RAIL_FACES;
  if (isRepeater(block)) return REPEATER_FACES;
  if (isButton(block)) return BUTTON_FACES;
  if (isPressurePlate(block)) return PRESSURE_PLATE_FACES;
  if (block === BlockType.CACTUS) return CACTUS_FACES;
  if (block === BlockType.LADDER) return LADDER_FACES;
  if (block === BlockType.LANTERN) return LANTERN_FACES;
  if (block === BlockType.TORCH) return TORCH_FACES;
  if (block === BlockType.SIGN) return SIGN_FACES;
  if (block === BlockType.REDSTONE_DUST) return REDSTONE_DUST_FACES;
  if (block === BlockType.REDSTONE_TORCH || block === BlockType.REDSTONE_TORCH_OFF)
    return REDSTONE_TORCH_FACES;
  if (block === BlockType.LEVER) return LEVER_FACES;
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
  nl: number,
): void {
  ensureVertCapacity(buf, 4);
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
    // Both are mandatory: buffers are pooled and never zeroed, so skipping them
    // leaks the previous chunk's light and animation type onto this block.
    buf.lightArr[vi] = nl;
    buf.animTypes[vi] = 0;
  }
}

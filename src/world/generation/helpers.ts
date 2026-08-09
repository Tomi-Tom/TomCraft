/**
 * @file helpers.ts
 * @description Deterministic column hashing and bounds-checked voxel writes shared by generation passes
 * @author Tomi-Tom
 */

import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';

/** Deterministic hash for a world-space column. */
export function columnHash(wx: number, wz: number, seed: number): number {
  let h = (wx * 1619 + wz * 31337 + seed * 1013904223) | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Safe voxel write — silently skips out-of-bounds coords. */
export function setV(
  voxels: Uint8Array,
  lx: number,
  ly: number,
  lz: number,
  type: BlockType,
): void {
  if (lx >>> 0 >= CHUNK_WIDTH || ly >>> 0 >= CHUNK_HEIGHT || lz >>> 0 >= CHUNK_DEPTH) return;
  voxels[lx + lz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH] = type;
}

/** Safe voxel write — only overwrites AIR blocks. */
export function setVIfAir(
  voxels: Uint8Array,
  lx: number,
  ly: number,
  lz: number,
  type: BlockType,
): void {
  if (lx >>> 0 >= CHUNK_WIDTH || ly >>> 0 >= CHUNK_HEIGHT || lz >>> 0 >= CHUNK_DEPTH) return;
  const i = lx + lz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH;
  if (voxels[i] === BlockType.AIR) voxels[i] = type;
}

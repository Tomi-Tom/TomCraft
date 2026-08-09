/**
 * @file blockMeta.ts
 * @description Packs block rotation and redstone signal into per-voxel chunk metadata bytes
 * @author Tomi-Tom
 */

import { Chunk } from '../chunk/chunk';
import { localToIndex, isInBounds } from '../chunk/chunkCoord';

/** Get the rotation (0-3) for a block in a chunk. */
export function getBlockRotation(chunk: Chunk, x: number, y: number, z: number): number {
  if (!isInBounds(x, y, z)) return 0;
  return chunk.meta[localToIndex(x, y, z)] & 0x03;
}

/** Set the rotation (0-3) for a block in a chunk. */
export function setBlockRotation(chunk: Chunk, x: number, y: number, z: number, rot: number): void {
  if (!isInBounds(x, y, z)) return;
  const idx = localToIndex(x, y, z);
  chunk.meta[idx] = (chunk.meta[idx] & 0xfc) | (rot & 0x03);
  chunk.markDirty();
}

/** Get redstone signal strength (0-15) stored in bits 2-5 of metadata. */
export function getRedstoneSignal(chunk: Chunk, x: number, y: number, z: number): number {
  if (!isInBounds(x, y, z)) return 0;
  return (chunk.meta[localToIndex(x, y, z)] >> 2) & 0xf;
}

/** Set redstone signal strength (0-15) in bits 2-5 of metadata. */
export function setRedstoneSignal(
  chunk: Chunk,
  x: number,
  y: number,
  z: number,
  signal: number,
): void {
  if (!isInBounds(x, y, z)) return;
  const idx = localToIndex(x, y, z);
  chunk.meta[idx] = (chunk.meta[idx] & 0b11) | ((signal & 0xf) << 2);
  chunk.markDirty();
}

/**
 * @file chunk.ts
 * @description Chunk voxel storage (blocks, fluid, meta, light) with serialization and size checks
 * @author Tomi-Tom
 */

import { CHUNK_VOLUME } from '../../core/utils/constants';
import { BlockType } from '../block/blockType';
import { localToIndex, isInBounds } from './chunkCoord';

export const FLUID_LEVEL_MAX = 8;

/** Thrown by Chunk.deserialize when a saved buffer has an unexpected size,
 *  signalling save corruption (truncated write, wrong-version load, etc.).
 *  Callers should regenerate the chunk rather than silently load garbage. */
export class ChunkCorruptedError extends Error {
  constructor(
    public readonly cx: number,
    public readonly cz: number,
    public readonly which: 'blocks' | 'light' | 'meta',
    public readonly expected: number,
    public readonly got: number,
  ) {
    super(`Chunk(${cx},${cz}) ${which} buffer size mismatch: expected ${expected}, got ${got}`);
    this.name = 'ChunkCorruptedError';
  }
}

export class Chunk {
  readonly cx: number;
  readonly cz: number;
  readonly blocks: Uint8Array;
  readonly light: Uint8Array; // repurposed: stores fluid levels (0-8)
  readonly meta: Uint8Array; // per-block metadata (rotation etc.)
  readonly blockLight: Uint8Array; // BFS block light levels (0-15)
  private dirty = true;

  constructor(cx: number, cz: number) {
    this.cx = cx;
    this.cz = cz;
    this.blocks = new Uint8Array(CHUNK_VOLUME);
    this.light = new Uint8Array(CHUNK_VOLUME);
    this.meta = new Uint8Array(CHUNK_VOLUME);
    this.blockLight = new Uint8Array(CHUNK_VOLUME);
  }

  getBlock(x: number, y: number, z: number): BlockType {
    if (!isInBounds(x, y, z)) return BlockType.AIR;
    return this.blocks[localToIndex(x, y, z)] as BlockType;
  }

  setBlock(x: number, y: number, z: number, type: BlockType): void {
    if (!isInBounds(x, y, z)) return;
    this.blocks[localToIndex(x, y, z)] = type;
    this.dirty = true;
  }

  getFluidLevel(x: number, y: number, z: number): number {
    if (!isInBounds(x, y, z)) return 0;
    return this.light[localToIndex(x, y, z)];
  }

  setFluidLevel(x: number, y: number, z: number, level: number): void {
    if (!isInBounds(x, y, z)) return;
    this.light[localToIndex(x, y, z)] = level;
    this.dirty = true;
  }

  getBlockLight(x: number, y: number, z: number): number {
    if (!isInBounds(x, y, z)) return 0;
    return this.blockLight[localToIndex(x, y, z)];
  }

  setBlockLight(x: number, y: number, z: number, level: number): void {
    if (!isInBounds(x, y, z)) return;
    this.blockLight[localToIndex(x, y, z)] = level;
  }

  get isDirty(): boolean {
    return this.dirty;
  }
  markDirty(): void {
    this.dirty = true;
  }
  clearDirty(): void {
    this.dirty = false;
  }

  serialize(): ArrayBuffer {
    return this.blocks.buffer.slice(0) as ArrayBuffer;
  }
  serializeLight(): ArrayBuffer {
    return this.light.buffer.slice(0) as ArrayBuffer;
  }
  serializeMeta(): ArrayBuffer {
    return this.meta.buffer.slice(0) as ArrayBuffer;
  }

  static deserialize(
    cx: number,
    cz: number,
    buffer: ArrayBuffer,
    lightBuf?: ArrayBuffer,
    metaBuf?: ArrayBuffer,
  ): Chunk {
    if (buffer.byteLength !== CHUNK_VOLUME) {
      throw new ChunkCorruptedError(cx, cz, 'blocks', CHUNK_VOLUME, buffer.byteLength);
    }
    if (lightBuf && lightBuf.byteLength !== CHUNK_VOLUME) {
      throw new ChunkCorruptedError(cx, cz, 'light', CHUNK_VOLUME, lightBuf.byteLength);
    }
    if (metaBuf && metaBuf.byteLength !== CHUNK_VOLUME) {
      throw new ChunkCorruptedError(cx, cz, 'meta', CHUNK_VOLUME, metaBuf.byteLength);
    }
    const chunk = new Chunk(cx, cz);
    chunk.blocks.set(new Uint8Array(buffer));
    if (lightBuf) chunk.light.set(new Uint8Array(lightBuf));
    if (metaBuf) chunk.meta.set(new Uint8Array(metaBuf));
    return chunk;
  }
}

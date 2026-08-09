/**
 * @file chunk.test.ts
 * @description Tests chunk get/set, dirty flag, serialize round-trip, corruption errors and worldToChunk
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk, ChunkCorruptedError } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk } from '../../world/chunk/chunkCoord';
import { CHUNK_VOLUME } from '../../core/utils/constants';

describe('Chunk', () => {
  it('starts with AIR', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.getBlock(0, 0, 0)).toBe(BlockType.AIR);
    expect(chunk.getBlock(8, 32, 8)).toBe(BlockType.AIR);
  });

  it('sets and gets blocks', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(5, 10, 3, BlockType.STONE);
    expect(chunk.getBlock(5, 10, 3)).toBe(BlockType.STONE);
    chunk.setBlock(5, 10, 3, BlockType.DIRT);
    expect(chunk.getBlock(5, 10, 3)).toBe(BlockType.DIRT);
  });

  it('returns AIR for out-of-bounds', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.getBlock(-1, 0, 0)).toBe(BlockType.AIR);
    expect(chunk.getBlock(0, -1, 0)).toBe(BlockType.AIR);
    expect(chunk.getBlock(16, 0, 0)).toBe(BlockType.AIR);
    expect(chunk.getBlock(0, 64, 0)).toBe(BlockType.AIR);
  });

  it('tracks dirty state', () => {
    const chunk = new Chunk(0, 0);
    expect(chunk.isDirty).toBe(true);
    chunk.clearDirty();
    expect(chunk.isDirty).toBe(false);
    chunk.setBlock(0, 0, 0, BlockType.STONE);
    expect(chunk.isDirty).toBe(true);
  });

  it('serialize → deserialize round-trip preserves blocks', () => {
    const original = new Chunk(2, 3);
    original.setBlock(0, 0, 0, BlockType.STONE);
    original.setBlock(15, 5, 7, BlockType.DIRT);
    const restored = Chunk.deserialize(2, 3, original.serialize());
    expect(restored.getBlock(0, 0, 0)).toBe(BlockType.STONE);
    expect(restored.getBlock(15, 5, 7)).toBe(BlockType.DIRT);
  });

  it('deserialize throws ChunkCorruptedError on truncated blocks buffer', () => {
    const tiny = new ArrayBuffer(100);
    expect(() => Chunk.deserialize(0, 0, tiny)).toThrow(ChunkCorruptedError);
  });

  it('deserialize throws on oversized blocks buffer', () => {
    const huge = new ArrayBuffer(CHUNK_VOLUME * 2);
    expect(() => Chunk.deserialize(0, 0, huge)).toThrow(ChunkCorruptedError);
  });

  it('deserialize throws on light/meta size mismatch', () => {
    const blocks = new ArrayBuffer(CHUNK_VOLUME);
    const wrongLight = new ArrayBuffer(50);
    expect(() => Chunk.deserialize(0, 0, blocks, wrongLight)).toThrow(ChunkCorruptedError);
    const wrongMeta = new ArrayBuffer(50);
    expect(() => Chunk.deserialize(0, 0, blocks, undefined, wrongMeta)).toThrow(
      ChunkCorruptedError,
    );
  });
});

describe('worldToChunk', () => {
  it('converts positive coords', () => {
    expect(worldToChunk(0)).toBe(0);
    expect(worldToChunk(15)).toBe(0);
    expect(worldToChunk(16)).toBe(1);
    expect(worldToChunk(31)).toBe(1);
  });

  it('converts negative coords', () => {
    expect(worldToChunk(-1)).toBe(-1);
    expect(worldToChunk(-16)).toBe(-1);
    expect(worldToChunk(-17)).toBe(-2);
  });
});

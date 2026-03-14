import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { worldToChunk } from '../../world/chunk/chunkCoord';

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

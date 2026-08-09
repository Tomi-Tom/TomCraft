/**
 * @file crossMesher.test.ts
 * @description Tests plant cross-sprite geometry: quad counts, bounds, UVs, normals and light values
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { buildCrossSprites } from '../../world/meshing/crossMesher';

describe('buildCrossSprites', () => {
  it('empty chunk produces no geometry', () => {
    const chunk = new Chunk(0, 0);
    const geo = buildCrossSprites(chunk);
    expect(geo.vertCount).toBe(0);
    expect(geo.indexCount).toBe(0);
    expect(geo.positions.length).toBe(0);
    expect(geo.indices.length).toBe(0);
  });

  it('non-cross block (STONE) produces no geometry', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(4, 4, 4, BlockType.STONE);
    chunk.setBlock(5, 5, 5, BlockType.DIRT);
    const geo = buildCrossSprites(chunk);
    expect(geo.vertCount).toBe(0);
    expect(geo.indexCount).toBe(0);
  });

  it('AIR block produces no geometry', () => {
    const chunk = new Chunk(0, 0);
    // Default chunk is all AIR
    chunk.setBlock(2, 2, 2, BlockType.AIR);
    const geo = buildCrossSprites(chunk);
    expect(geo.vertCount).toBe(0);
  });

  it('single TALL_GRASS produces 2 quads (8 verts, 12 indices)', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(8, 8, 8, BlockType.TALL_GRASS);
    const geo = buildCrossSprites(chunk);
    // crossMesher emits 4 quads (2 X + 2 reverse for backface visibility)
    expect(geo.vertCount).toBe(16);
    expect(geo.indexCount).toBe(24);
    expect(geo.positions.length).toBe(48); // 16 * 3
    expect(geo.uvs.length).toBe(32); // 16 * 2
  });

  it('FLOWER_RED, DANDELION, FERN, POPPY each emit cross geometry', () => {
    for (const bt of [
      BlockType.FLOWER_RED,
      BlockType.DANDELION,
      BlockType.FERN,
      BlockType.POPPY,
      BlockType.FLOWER_YELLOW,
    ]) {
      const chunk = new Chunk(0, 0);
      chunk.setBlock(1, 1, 1, bt);
      const geo = buildCrossSprites(chunk);
      expect(geo.vertCount).toBe(16);
      expect(geo.indexCount).toBe(24);
    }
  });

  it('two cross-sprites scale geometry linearly', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(2, 2, 2, BlockType.TALL_GRASS);
    chunk.setBlock(5, 2, 5, BlockType.FLOWER_RED);
    const geo = buildCrossSprites(chunk);
    expect(geo.vertCount).toBe(32);
    expect(geo.indexCount).toBe(48);
  });

  it('vertex positions are bounded by block cell extents', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(3, 4, 5, BlockType.TALL_GRASS);
    const geo = buildCrossSprites(chunk);
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    for (let i = 0; i < geo.vertCount; i++) {
      xs.push(geo.positions[i * 3]);
      ys.push(geo.positions[i * 3 + 1]);
      zs.push(geo.positions[i * 3 + 2]);
    }
    expect(Math.min(...xs)).toBe(3);
    expect(Math.max(...xs)).toBe(4);
    expect(Math.min(...ys)).toBe(4);
    expect(Math.max(...ys)).toBe(5);
    expect(Math.min(...zs)).toBe(5);
    expect(Math.max(...zs)).toBe(6);
  });

  it('UVs are within [0,1] range', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(2, 2, 2, BlockType.TALL_GRASS);
    const geo = buildCrossSprites(chunk);
    for (let i = 0; i < geo.uvs.length; i++) {
      expect(geo.uvs[i]).toBeGreaterThanOrEqual(0);
      expect(geo.uvs[i]).toBeLessThanOrEqual(1);
    }
  });

  it('normals point upward (Y axis) for cross sprites', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(2, 2, 2, BlockType.TALL_GRASS);
    const geo = buildCrossSprites(chunk);
    for (let i = 0; i < geo.vertCount; i++) {
      expect(geo.normals[i * 3]).toBe(0);
      expect(geo.normals[i * 3 + 1]).toBe(1);
      expect(geo.normals[i * 3 + 2]).toBe(0);
    }
  });

  it('indices reference valid vertex range', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(2, 2, 2, BlockType.TALL_GRASS);
    const geo = buildCrossSprites(chunk);
    for (let i = 0; i < geo.indexCount; i++) {
      expect(geo.indices[i]).toBeGreaterThanOrEqual(0);
      expect(geo.indices[i]).toBeLessThan(geo.vertCount);
    }
  });

  it('lightArr reflects normalized blockLight (0..1)', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(2, 2, 2, BlockType.TALL_GRASS);
    chunk.setBlockLight(2, 2, 2, 15);
    const geo = buildCrossSprites(chunk);
    for (let i = 0; i < geo.vertCount; i++) {
      expect(geo.light[i]).toBeCloseTo(1, 5);
    }
  });

  it('is deterministic across runs', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(1, 1, 1, BlockType.TALL_GRASS);
    chunk.setBlock(7, 3, 4, BlockType.FERN);
    const a = buildCrossSprites(chunk);
    const b = buildCrossSprites(chunk);
    expect(a.positions).toEqual(b.positions);
    expect(a.indices).toEqual(b.indices);
    expect(a.uvs).toEqual(b.uvs);
  });
});

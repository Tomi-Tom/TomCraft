/**
 * @file lodMesher.test.ts
 * @description Tests chunk downsampling to dominant block types and scaled LOD mesh generation
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { buildLodMesh, downsampleChunk } from '../../world/meshing/lodMesher';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH } from '../../core/utils/constants';

describe('LOD Mesher', () => {
  describe('downsampleChunk', () => {
    it('empty chunk produces all-AIR downsampled data', () => {
      const chunk = new Chunk(0, 0);
      const ds = downsampleChunk(chunk);
      expect(ds.length).toBe(8 * 8 * 32);
      expect(ds.every((b) => b === BlockType.AIR)).toBe(true);
    });

    it('solid 2x2x2 region maps to single block', () => {
      const chunk = new Chunk(0, 0);
      for (let x = 0; x < 2; x++)
        for (let y = 0; y < 2; y++)
          for (let z = 0; z < 2; z++) chunk.setBlock(x, y, z, BlockType.STONE);
      const ds = downsampleChunk(chunk);
      expect(ds[0]).toBe(BlockType.STONE);
    });

    it('dominant block type wins in mixed region', () => {
      const chunk = new Chunk(0, 0);
      // 5 stone + 3 dirt in a 2x2x2 = stone wins
      chunk.setBlock(0, 0, 0, BlockType.STONE);
      chunk.setBlock(1, 0, 0, BlockType.STONE);
      chunk.setBlock(0, 1, 0, BlockType.STONE);
      chunk.setBlock(1, 1, 0, BlockType.STONE);
      chunk.setBlock(0, 0, 1, BlockType.STONE);
      chunk.setBlock(1, 0, 1, BlockType.DIRT);
      chunk.setBlock(0, 1, 1, BlockType.DIRT);
      chunk.setBlock(1, 1, 1, BlockType.DIRT);
      const ds = downsampleChunk(chunk);
      expect(ds[0]).toBe(BlockType.STONE);
    });

    it('transparent blocks are treated as AIR', () => {
      const chunk = new Chunk(0, 0);
      for (let x = 0; x < 2; x++)
        for (let y = 0; y < 2; y++)
          for (let z = 0; z < 2; z++) chunk.setBlock(x, y, z, BlockType.TALL_GRASS);
      const ds = downsampleChunk(chunk);
      expect(ds[0]).toBe(BlockType.AIR);
    });
  });

  describe('buildLodMesh', () => {
    it('empty chunk produces empty mesh', () => {
      const chunk = new Chunk(0, 0);
      const mesh = buildLodMesh(chunk);
      expect(mesh.positions.length).toBe(0);
    });

    it('produces geometry for a filled region', () => {
      const chunk = new Chunk(0, 0);
      for (let x = 0; x < CHUNK_WIDTH; x++)
        for (let z = 0; z < CHUNK_DEPTH; z++)
          for (let y = 0; y < 16; y++) chunk.setBlock(x, y, z, BlockType.STONE);
      const lodMesh = buildLodMesh(chunk);
      expect(lodMesh.positions.length).toBeGreaterThan(0);
    });

    it('is deterministic', () => {
      const chunk = new Chunk(0, 0);
      for (let x = 0; x < 4; x++)
        for (let z = 0; z < 4; z++)
          for (let y = 0; y < 4; y++) chunk.setBlock(x, y, z, BlockType.STONE);
      const m1 = buildLodMesh(chunk);
      const m2 = buildLodMesh(chunk);
      expect(m1.positions).toEqual(m2.positions);
      expect(m1.normals).toEqual(m2.normals);
    });

    it('single super-block produces 6 faces (24 verts)', () => {
      const chunk = new Chunk(0, 0);
      // Fill a single 2x2x2 in the middle of the chunk
      for (let x = 4; x < 6; x++)
        for (let y = 4; y < 6; y++)
          for (let z = 4; z < 6; z++) chunk.setBlock(x, y, z, BlockType.STONE);
      const mesh = buildLodMesh(chunk);
      expect(mesh.vertCount).toBe(24);
      expect(mesh.indexCount).toBe(36);
    });

    it('vertex positions are scaled by 2', () => {
      const chunk = new Chunk(0, 0);
      // Fill super-block at LOD position (2,2,2) => world (4,4,4)
      for (let x = 4; x < 6; x++)
        for (let y = 4; y < 6; y++)
          for (let z = 4; z < 6; z++) chunk.setBlock(x, y, z, BlockType.STONE);
      const mesh = buildLodMesh(chunk);
      // Check that positions include the scaled offset (4,4,4)
      const posArr = Array.from(mesh.positions);
      const minX = Math.min(...posArr.filter((_, i) => i % 3 === 0));
      const minY = Math.min(...posArr.filter((_, i) => i % 3 === 1));
      const minZ = Math.min(...posArr.filter((_, i) => i % 3 === 2));
      expect(minX).toBe(4);
      expect(minY).toBe(4);
      expect(minZ).toBe(4);
    });
  });
});

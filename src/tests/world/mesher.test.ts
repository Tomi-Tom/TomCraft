/**
 * @file mesher.test.ts
 * @description Tests greedy mesher face counts for empty, single-block and adjacent-block chunks
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { greedyMesh } from '../../world/meshing/greedyMesher';

describe('greedyMesh', () => {
  it('empty chunk produces no geometry', () => {
    const chunk = new Chunk(0, 0);
    const geo = greedyMesh(chunk);
    expect(geo.vertCount).toBe(0);
    expect(geo.indexCount).toBe(0);
    expect(geo.positions.length).toBe(0);
  });

  it('single block produces 6 faces (24 verts, 72 pos values)', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(8, 8, 8, BlockType.STONE);
    const geo = greedyMesh(chunk);
    expect(geo.vertCount).toBe(24);
    expect(geo.positions.length).toBe(72);
    expect(geo.indexCount).toBe(36);
  });

  it('two adjacent blocks cull shared faces (10 faces)', () => {
    const chunk = new Chunk(0, 0);
    chunk.setBlock(8, 8, 8, BlockType.STONE);
    chunk.setBlock(9, 8, 8, BlockType.STONE);
    const geo = greedyMesh(chunk);
    // 2 blocks * 6 faces - 2 shared = 10 faces
    expect(geo.vertCount).toBe(40);
    expect(geo.positions.length).toBe(120);
  });
});

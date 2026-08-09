/**
 * @file customBlockMesher.test.ts
 * @description Pins the two invariants custom-block emission shares with the pooled mesh buffers:
 * it must grow the buffers before writing, and it must write every per-vertex attribute
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import { BlockType } from '../../world/block/blockType';
import { emitCustomBlock, hasCustomGeometry } from '../../world/meshing/customBlockMesher';
import {
  createMeshBuffers,
  extractGeometry,
  vertCapacity,
  type MeshBuffers,
} from '../../world/meshing/meshBuffers';

/** Block position used by every case; all coordinates are non-zero on purpose. */
const BX = 3,
  BY = 5,
  BZ = 7;

function chunkWith(block: BlockType, light = 0): Chunk {
  const chunk = new Chunk(0, 0);
  chunk.setBlock(BX, BY, BZ, block);
  chunk.setBlockLight(BX, BY, BZ, light);
  return chunk;
}

/** True when every vertex in [from, to) sits inside the block's unit cell. */
function positionsInsideCell(buf: MeshBuffers, from: number, to: number): boolean {
  for (let vi = from; vi < to; vi++) {
    const px = buf.positions[vi * 3],
      py = buf.positions[vi * 3 + 1],
      pz = buf.positions[vi * 3 + 2];
    if (px < BX || px > BX + 1) return false;
    if (py < BY || py > BY + 1) return false;
    if (pz < BZ || pz > BZ + 1) return false;
  }
  return true;
}

describe('emitCustomBlock capacity', () => {
  it('grows the buffers instead of silently dropping vertices past capacity', () => {
    const chunk = chunkWith(BlockType.STAIRS_OAK);
    const buf = createMeshBuffers();
    const capBefore = vertCapacity(buf);
    // Leave room for exactly one face: every following face overflows.
    buf.vc = capBefore - 4;
    const vcBefore = buf.vc;

    emitCustomBlock(buf, BX, BY, BZ, BlockType.STAIRS_OAK, chunk);

    expect(buf.vc).toBeGreaterThan(capBefore);
    expect(vertCapacity(buf)).toBeGreaterThanOrEqual(buf.vc);
    expect(vertCapacity(buf)).toBe(capBefore * 2);
    expect(buf.positions.length).toBe(vertCapacity(buf) * 3);
    // Without the growth, the writes past capBefore would be no-ops on the
    // typed array and these vertices would all read back as the origin.
    expect(positionsInsideCell(buf, vcBefore, buf.vc)).toBe(true);
  });

  it('leaves extractGeometry self-consistent: no index points past vertCount', () => {
    const chunk = chunkWith(BlockType.STAIRS_OAK);
    const buf = createMeshBuffers();
    buf.vc = vertCapacity(buf) - 4;
    const vcBefore = buf.vc;

    emitCustomBlock(buf, BX, BY, BZ, BlockType.STAIRS_OAK, chunk);
    const geo = extractGeometry(buf);

    expect(geo.positions.length).toBe(geo.vertCount * 3);
    for (let i = 0; i < geo.indexCount; i++) {
      expect(geo.indices[i]).toBeGreaterThanOrEqual(vcBefore);
      expect(geo.indices[i]).toBeLessThan(geo.vertCount);
    }
  });
});

describe('emitCustomBlock per-vertex attributes', () => {
  it('overwrites the light and animation left over by the previous mesh', () => {
    const chunk = chunkWith(BlockType.SLAB_OAK, 9);
    const buf = createMeshBuffers(64);
    // The pool never zeroes its buffers, so emission must not rely on it.
    buf.lightArr.fill(1);
    buf.animTypes.fill(1);
    const vcBefore = buf.vc;

    emitCustomBlock(buf, BX, BY, BZ, BlockType.SLAB_OAK, chunk);

    expect(buf.vc).toBeGreaterThan(vcBefore);
    for (let vi = vcBefore; vi < buf.vc; vi++) {
      expect(buf.animTypes[vi]).toBe(0);
      expect(buf.lightArr[vi]).toBeCloseTo(9 / 15, 5);
    }
    // Slots the block did not reach keep their stale content: the fix is scoped
    // to what was actually emitted, no blanket fill().
    expect(buf.animTypes[buf.vc]).toBe(1);
  });

  it('reads the block light at the emitted block, not a fixed value', () => {
    const dark = chunkWith(BlockType.TORCH, 0);
    const lit = chunkWith(BlockType.TORCH, 15);
    const bufDark = createMeshBuffers(256);
    const bufLit = createMeshBuffers(256);
    // A fresh Float32Array is already all zeros, so `toBe(0)` below would pass
    // whether or not emitVerts writes lightArr. Dirty it first.
    bufDark.lightArr.fill(0.5);

    emitCustomBlock(bufDark, BX, BY, BZ, BlockType.TORCH, dark);
    emitCustomBlock(bufLit, BX, BY, BZ, BlockType.TORCH, lit);

    expect(bufDark.lightArr[0]).toBe(0);
    expect(bufLit.lightArr[0]).toBe(1);
  });

  it('applies to every custom shape, not just the one under test', () => {
    const shapes = [
      BlockType.SLAB_STONE,
      BlockType.STAIRS_COBBLE,
      BlockType.LADDER,
      BlockType.TORCH,
      BlockType.RAIL,
      BlockType.FENCE,
      BlockType.LANTERN,
      BlockType.LEVER,
    ];
    for (const block of shapes) {
      expect(hasCustomGeometry(block)).toBe(true);
      const chunk = chunkWith(block, 15);
      const buf = createMeshBuffers(512);
      buf.lightArr.fill(0.5);
      buf.animTypes.fill(2);

      emitCustomBlock(buf, BX, BY, BZ, block, chunk);

      expect(buf.vc).toBeGreaterThan(0);
      for (let vi = 0; vi < buf.vc; vi++) {
        expect(buf.animTypes[vi]).toBe(0);
        expect(buf.lightArr[vi]).toBe(1);
      }
    }
  });
});

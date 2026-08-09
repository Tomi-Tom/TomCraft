/**
 * Phase 7.A — coverage for src/world/generation/pendingDecorations.ts.
 *
 * pendingDecorations holds a module-level Map<chunkKey, PendingBlock[]>
 * for blocks that overflow the source chunk during decoration (trees,
 * structures, etc.). The invariants pinned here:
 *
 *   - in-bounds writes via setVGlobal land directly in voxels (no
 *     pending entry created)
 *   - out-of-bounds writes (negative or >= CHUNK_WIDTH/DEPTH local
 *     coords) are queued for the correct neighbor chunk, with their
 *     local coord wrapped into [0, CHUNK_WIDTH/DEPTH)
 *   - applyPendingDecorations flushes the queue for (cx, cz) into the
 *     supplied voxels and DELETES the entry afterwards (no leak)
 *   - onlyAir respects the existing voxel — both for in-bounds and
 *     pending paths
 *   - ly out of [0, CHUNK_HEIGHT) is silently dropped (no pending, no
 *     write)
 *   - collectPatches yields only chunks that have been markGenerated
 *     and removes them from the pending map
 *   - resetPendingState wipes both pending + generated sets
 *
 * The module owns module-level state, so each test calls
 * resetPendingState in beforeEach to start clean.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
import {
  setVGlobal,
  applyPendingDecorations,
  collectPatches,
  markGenerated,
  resetPendingState,
} from '../../world/generation/pendingDecorations';
import { BlockType } from '../../world/block/blockType';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

const COLUMNS = CHUNK_WIDTH * CHUNK_DEPTH;
const VOXEL_COUNT = COLUMNS * CHUNK_HEIGHT;

function makeVoxels(): Uint8Array {
  return new Uint8Array(VOXEL_COUNT);
}

function idx(lx: number, ly: number, lz: number): number {
  return lx + lz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH;
}

beforeEach(() => {
  resetPendingState();
});

describe('setVGlobal — in-bounds writes', () => {
  it('writes directly to voxels when local coords are inside the chunk', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, 5, 10, 7, BlockType.WOOD_OAK);
    expect(voxels[idx(5, 10, 7)]).toBe(BlockType.WOOD_OAK);
  });

  it('produces NO pending patch when the write lands in-bounds', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, 5, 10, 7, BlockType.WOOD_OAK);
    // Even after marking the source chunk, no foreign-chunk patches exist.
    markGenerated(0, 0);
    expect(collectPatches()).toEqual([]);
  });

  it('onlyAir=true skips overwriting a non-air voxel in-bounds', () => {
    const voxels = makeVoxels();
    voxels[idx(5, 10, 7)] = BlockType.STONE;
    setVGlobal(voxels, 0, 0, 5, 10, 7, BlockType.WOOD_OAK, true);
    expect(voxels[idx(5, 10, 7)]).toBe(BlockType.STONE);
  });

  it('silently drops writes with ly outside [0, CHUNK_HEIGHT)', () => {
    const voxels = makeVoxels();
    // ly >= CHUNK_HEIGHT
    setVGlobal(voxels, 0, 0, 5, CHUNK_HEIGHT, 7, BlockType.WOOD_OAK);
    // ly < 0 (becomes huge via >>> 0)
    setVGlobal(voxels, 0, 0, 5, -1, 7, BlockType.WOOD_OAK);
    // No voxel changed.
    for (let i = 0; i < voxels.length; i++) expect(voxels[i]).toBe(BlockType.AIR);
    // And no pending patch leaked out.
    markGenerated(0, 0);
    markGenerated(1, 0);
    markGenerated(0, 1);
    expect(collectPatches()).toEqual([]);
  });
});

describe('setVGlobal — cross-chunk overflow', () => {
  it('lx >= CHUNK_WIDTH queues into the +X neighbor with wrapped lx', () => {
    const srcVoxels = makeVoxels();
    setVGlobal(srcVoxels, 0, 0, CHUNK_WIDTH + 3, 10, 4, BlockType.LEAVES_OAK);
    // Source chunk untouched.
    for (let i = 0; i < srcVoxels.length; i++) expect(srcVoxels[i]).toBe(BlockType.AIR);
    // Mark the +X neighbor and collect.
    markGenerated(1, 0);
    const patches = collectPatches();
    expect(patches).toHaveLength(1);
    expect(patches[0].cx).toBe(1);
    expect(patches[0].cz).toBe(0);
    expect(patches[0].blocks).toHaveLength(1);
    expect(patches[0].blocks[0]).toMatchObject({
      lx: 3,
      ly: 10,
      lz: 4,
      type: BlockType.LEAVES_OAK,
    });
  });

  it('lx < 0 queues into the -X neighbor with positively-wrapped lx', () => {
    const voxels = makeVoxels();
    // lx = -1 → tcx = -1, wx = CHUNK_WIDTH - 1
    setVGlobal(voxels, 0, 0, -1, 5, 8, BlockType.WOOD_OAK);
    markGenerated(-1, 0);
    const patches = collectPatches();
    expect(patches).toHaveLength(1);
    expect(patches[0].cx).toBe(-1);
    expect(patches[0].blocks[0].lx).toBe(CHUNK_WIDTH - 1);
    expect(patches[0].blocks[0].lz).toBe(8);
  });

  it('lz overflow on both axes routes into the diagonal neighbor', () => {
    const voxels = makeVoxels();
    // (lx, lz) = (CHUNK_WIDTH + 2, CHUNK_DEPTH + 5) from (cx,cz)=(0,0)
    // → tcx=1, tcz=1, wx=2, wz=5
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH + 2, 12, CHUNK_DEPTH + 5, BlockType.LEAVES_BIRCH);
    markGenerated(1, 1);
    const patches = collectPatches();
    expect(patches).toHaveLength(1);
    expect(patches[0].cx).toBe(1);
    expect(patches[0].cz).toBe(1);
    expect(patches[0].blocks[0]).toMatchObject({
      lx: 2,
      ly: 12,
      lz: 5,
      type: BlockType.LEAVES_BIRCH,
    });
  });

  it('multiple overflow writes to the same neighbor accumulate in order', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH + 0, 5, 0, BlockType.WOOD_OAK);
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH + 1, 6, 0, BlockType.WOOD_BIRCH);
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH + 2, 7, 0, BlockType.WOOD_SPRUCE);
    markGenerated(1, 0);
    const patches = collectPatches();
    expect(patches).toHaveLength(1);
    expect(patches[0].blocks).toHaveLength(3);
    expect(patches[0].blocks[0].type).toBe(BlockType.WOOD_OAK);
    expect(patches[0].blocks[1].type).toBe(BlockType.WOOD_BIRCH);
    expect(patches[0].blocks[2].type).toBe(BlockType.WOOD_SPRUCE);
  });
});

describe('applyPendingDecorations', () => {
  it('flushes a queued block into voxels and removes the entry from the map', () => {
    const srcVoxels = makeVoxels();
    setVGlobal(srcVoxels, 0, 0, CHUNK_WIDTH + 3, 10, 4, BlockType.LEAVES_OAK);

    const neighborVoxels = makeVoxels();
    applyPendingDecorations(1, 0, neighborVoxels);
    expect(neighborVoxels[idx(3, 10, 4)]).toBe(BlockType.LEAVES_OAK);

    // After applying, calling again is a no-op (entry deleted).
    const neighborVoxels2 = makeVoxels();
    applyPendingDecorations(1, 0, neighborVoxels2);
    for (let i = 0; i < neighborVoxels2.length; i++) {
      expect(neighborVoxels2[i]).toBe(BlockType.AIR);
    }
  });

  it('is a safe no-op when no pending entry exists for (cx, cz)', () => {
    const voxels = makeVoxels();
    expect(() => applyPendingDecorations(42, 42, voxels)).not.toThrow();
    for (let i = 0; i < voxels.length; i++) expect(voxels[i]).toBe(BlockType.AIR);
  });

  it('respects onlyAir when flushing — does not overwrite non-air voxels', () => {
    const srcVoxels = makeVoxels();
    setVGlobal(srcVoxels, 0, 0, CHUNK_WIDTH + 1, 8, 2, BlockType.LEAVES_OAK, true);

    const neighborVoxels = makeVoxels();
    neighborVoxels[idx(1, 8, 2)] = BlockType.STONE;
    applyPendingDecorations(1, 0, neighborVoxels);
    // STONE preserved because onlyAir=true.
    expect(neighborVoxels[idx(1, 8, 2)]).toBe(BlockType.STONE);
  });
});

describe('collectPatches + markGenerated', () => {
  it('returns nothing for chunks that have NOT been markGenerated', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH + 0, 5, 0, BlockType.WOOD_OAK);
    // No markGenerated call.
    expect(collectPatches()).toEqual([]);
  });

  it('only returns patches for generated chunks; ungenerated stay queued', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH, 5, 0, BlockType.WOOD_OAK); // → (1, 0)
    setVGlobal(voxels, 0, 0, 0, 5, CHUNK_DEPTH, BlockType.WOOD_BIRCH); // → (0, 1)

    markGenerated(1, 0); // only (1, 0) is "generated"
    const patches = collectPatches();
    expect(patches).toHaveLength(1);
    expect(patches[0].cx).toBe(1);
    expect(patches[0].cz).toBe(0);

    // (0, 1) still queued — flush it via applyPendingDecorations.
    const target = makeVoxels();
    applyPendingDecorations(0, 1, target);
    expect(target[idx(0, 5, 0)]).toBe(BlockType.WOOD_BIRCH);
  });

  it('a second collectPatches call after the first returns nothing (drained)', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH, 5, 0, BlockType.WOOD_OAK);
    markGenerated(1, 0);
    expect(collectPatches()).toHaveLength(1);
    expect(collectPatches()).toEqual([]);
  });
});

describe('resetPendingState', () => {
  it('clears both pendingMap and generatedChunks', () => {
    const voxels = makeVoxels();
    setVGlobal(voxels, 0, 0, CHUNK_WIDTH, 5, 0, BlockType.WOOD_OAK);
    markGenerated(1, 0);

    resetPendingState();

    // After reset: collectPatches returns nothing (pending cleared)
    expect(collectPatches()).toEqual([]);
    // And applying to (1, 0) does nothing (pending cleared)
    const target = makeVoxels();
    applyPendingDecorations(1, 0, target);
    for (let i = 0; i < target.length; i++) expect(target[i]).toBe(BlockType.AIR);

    // Re-queue after reset, but DON'T markGenerated — should NOT collect
    // (proves generatedChunks was cleared too).
    setVGlobal(target, 0, 0, CHUNK_WIDTH, 5, 0, BlockType.WOOD_BIRCH);
    expect(collectPatches()).toEqual([]);
  });
});

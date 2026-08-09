/**
 * Phase 7.A — coverage for src/world/chunk/chunkCoord.ts.
 *
 * The 5 helpers here are foundational: every block read/write,
 * mesher pass, and physics raycast goes through worldToChunk +
 * worldToLocal + localToIndex. Negative-coord rounding is the
 * historical pitfall (a naive `coord % CHUNK_WIDTH` returns
 * negative numbers in JS, which would break Uint8Array indexing).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  worldToChunk,
  worldToLocal,
  localToIndex,
  chunkKey,
  isInBounds,
} from '../../world/chunk/chunkCoord';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';

describe('worldToChunk', () => {
  it('positive coords inside chunk 0', () => {
    expect(worldToChunk(0)).toBe(0);
    expect(worldToChunk(CHUNK_WIDTH - 1)).toBe(0);
  });

  it('positive coord at chunk boundary moves to chunk 1', () => {
    expect(worldToChunk(CHUNK_WIDTH)).toBe(1);
    expect(worldToChunk(CHUNK_WIDTH * 3 + 5)).toBe(3);
  });

  it('negative coords go to negative chunks (floor toward -∞)', () => {
    expect(worldToChunk(-1)).toBe(-1);
    expect(worldToChunk(-CHUNK_WIDTH)).toBe(-1);
    expect(worldToChunk(-CHUNK_WIDTH - 1)).toBe(-2);
  });
});

describe('worldToLocal', () => {
  it('positive coords map directly', () => {
    expect(worldToLocal(0)).toBe(0);
    expect(worldToLocal(7)).toBe(7);
    expect(worldToLocal(CHUNK_WIDTH - 1)).toBe(CHUNK_WIDTH - 1);
  });

  it('crosses positive chunk boundary', () => {
    expect(worldToLocal(CHUNK_WIDTH)).toBe(0);
    expect(worldToLocal(CHUNK_WIDTH + 5)).toBe(5);
  });

  it('handles negative coords without going negative (the historical bug)', () => {
    // -1 should be the LAST cell of chunk -1, not -1
    expect(worldToLocal(-1)).toBe(CHUNK_WIDTH - 1);
    expect(worldToLocal(-CHUNK_WIDTH)).toBe(0);
    expect(worldToLocal(-CHUNK_WIDTH - 1)).toBe(CHUNK_WIDTH - 1);
  });

  it('always returns a value in [0, CHUNK_WIDTH)', () => {
    for (let c = -100; c <= 100; c++) {
      const local = worldToLocal(c);
      expect(local).toBeGreaterThanOrEqual(0);
      expect(local).toBeLessThan(CHUNK_WIDTH);
    }
  });
});

describe('localToIndex', () => {
  it('origin is index 0', () => {
    expect(localToIndex(0, 0, 0)).toBe(0);
  });

  it('x increases by 1 per step', () => {
    expect(localToIndex(1, 0, 0)).toBe(1);
    expect(localToIndex(CHUNK_WIDTH - 1, 0, 0)).toBe(CHUNK_WIDTH - 1);
  });

  it('z increases by CHUNK_WIDTH per step', () => {
    expect(localToIndex(0, 0, 1)).toBe(CHUNK_WIDTH);
  });

  it('y increases by CHUNK_WIDTH * CHUNK_DEPTH per step', () => {
    expect(localToIndex(0, 1, 0)).toBe(CHUNK_WIDTH * CHUNK_DEPTH);
  });

  it('max valid index = CHUNK_WIDTH*CHUNK_DEPTH*CHUNK_HEIGHT - 1', () => {
    const max = localToIndex(CHUNK_WIDTH - 1, CHUNK_HEIGHT - 1, CHUNK_DEPTH - 1);
    expect(max).toBe(CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT - 1);
  });
});

describe('chunkKey', () => {
  it('formats as "cx,cz"', () => {
    expect(chunkKey(0, 0)).toBe('0,0');
    expect(chunkKey(-3, 5)).toBe('-3,5');
  });

  it('different coords produce different keys', () => {
    expect(chunkKey(1, 2)).not.toBe(chunkKey(2, 1));
  });
});

describe('isInBounds', () => {
  it('origin is in bounds', () => {
    expect(isInBounds(0, 0, 0)).toBe(true);
  });

  it('every-axis upper-corner is in bounds', () => {
    expect(isInBounds(CHUNK_WIDTH - 1, CHUNK_HEIGHT - 1, CHUNK_DEPTH - 1)).toBe(true);
  });

  it('rejects out-of-bounds on each axis', () => {
    expect(isInBounds(-1, 0, 0)).toBe(false);
    expect(isInBounds(0, -1, 0)).toBe(false);
    expect(isInBounds(0, 0, -1)).toBe(false);
    expect(isInBounds(CHUNK_WIDTH, 0, 0)).toBe(false);
    expect(isInBounds(0, CHUNK_HEIGHT, 0)).toBe(false);
    expect(isInBounds(0, 0, CHUNK_DEPTH)).toBe(false);
  });
});

describe('worldToChunk + worldToLocal cohérence', () => {
  it('round-trip: chunk*WIDTH + local reconstructs the world coord', () => {
    for (let world = -50; world <= 50; world++) {
      const c = worldToChunk(world);
      const l = worldToLocal(world);
      expect(c * CHUNK_WIDTH + l).toBe(world);
    }
  });
});

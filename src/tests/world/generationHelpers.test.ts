/**
 * Phase 7.A — coverage for src/world/generation/helpers.ts.
 *
 * Tiny shared toolkit used by every generator: a deterministic column
 * hash + two safe voxel writers that silently drop out-of-bounds
 * coords. The generators rely on the OOB drop so they can iterate
 * over neighbour radii without bounds-checking every coord themselves.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { columnHash, setV, setVIfAir } from '../../world/generation/helpers';
import { CHUNK_WIDTH, CHUNK_DEPTH, CHUNK_HEIGHT } from '../../core/utils/constants';
import { BlockType } from '../../world/block/blockType';

const SIZE = CHUNK_WIDTH * CHUNK_DEPTH * CHUNK_HEIGHT;
const idx = (lx: number, ly: number, lz: number) =>
  lx + lz * CHUNK_WIDTH + ly * CHUNK_WIDTH * CHUNK_DEPTH;

describe('columnHash', () => {
  it('is deterministic for the same (wx, wz, seed)', () => {
    expect(columnHash(10, 20, 42)).toBe(columnHash(10, 20, 42));
  });

  it('always returns an unsigned 32-bit integer', () => {
    for (const [x, z, s] of [
      [0, 0, 0],
      [-1, -1, 1],
      [1000, -2000, 12345],
    ]) {
      const h = columnHash(x, z, s);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThanOrEqual(0xffffffff);
      expect(Number.isInteger(h)).toBe(true);
    }
  });

  it('different seeds yield different hashes for the same coord', () => {
    expect(columnHash(0, 0, 1)).not.toBe(columnHash(0, 0, 2));
  });

  it('spatially adjacent coords map to different hashes', () => {
    expect(columnHash(0, 0, 7)).not.toBe(columnHash(1, 0, 7));
    expect(columnHash(0, 0, 7)).not.toBe(columnHash(0, 1, 7));
  });
});

describe('setV (unconditional safe write)', () => {
  it('writes the type at the linearised index', () => {
    const v = new Uint8Array(SIZE);
    setV(v, 1, 2, 3, BlockType.STONE);
    expect(v[idx(1, 2, 3)]).toBe(BlockType.STONE);
  });

  it('overwrites whatever was there before', () => {
    const v = new Uint8Array(SIZE);
    setV(v, 0, 0, 0, BlockType.DIRT);
    setV(v, 0, 0, 0, BlockType.STONE);
    expect(v[0]).toBe(BlockType.STONE);
  });

  it('silently drops negative coords (no throw, no write)', () => {
    const v = new Uint8Array(SIZE);
    expect(() => setV(v, -1, 0, 0, BlockType.STONE)).not.toThrow();
    expect(() => setV(v, 0, -1, 0, BlockType.STONE)).not.toThrow();
    expect(() => setV(v, 0, 0, -1, BlockType.STONE)).not.toThrow();
    // confirm no write happened anywhere
    expect(v.every((b) => b === 0)).toBe(true);
  });

  it('silently drops coords past chunk bounds', () => {
    const v = new Uint8Array(SIZE);
    setV(v, CHUNK_WIDTH, 0, 0, BlockType.STONE);
    setV(v, 0, CHUNK_HEIGHT, 0, BlockType.STONE);
    setV(v, 0, 0, CHUNK_DEPTH, BlockType.STONE);
    expect(v.every((b) => b === 0)).toBe(true);
  });

  it('writes at the maximum in-range coord', () => {
    const v = new Uint8Array(SIZE);
    const maxLx = CHUNK_WIDTH - 1;
    const maxLy = CHUNK_HEIGHT - 1;
    const maxLz = CHUNK_DEPTH - 1;
    setV(v, maxLx, maxLy, maxLz, BlockType.STONE);
    expect(v[idx(maxLx, maxLy, maxLz)]).toBe(BlockType.STONE);
  });
});

describe('setVIfAir (conditional write — only over AIR)', () => {
  it('writes when the cell is AIR', () => {
    const v = new Uint8Array(SIZE);
    setVIfAir(v, 5, 5, 5, BlockType.STONE);
    expect(v[idx(5, 5, 5)]).toBe(BlockType.STONE);
  });

  it('refuses to overwrite a non-AIR cell', () => {
    const v = new Uint8Array(SIZE);
    setV(v, 5, 5, 5, BlockType.DIRT);
    setVIfAir(v, 5, 5, 5, BlockType.STONE);
    expect(v[idx(5, 5, 5)]).toBe(BlockType.DIRT);
  });

  it('also drops out-of-bounds coords', () => {
    const v = new Uint8Array(SIZE);
    expect(() => setVIfAir(v, -1, 0, 0, BlockType.STONE)).not.toThrow();
    expect(() => setVIfAir(v, CHUNK_WIDTH, 0, 0, BlockType.STONE)).not.toThrow();
    expect(v.every((b) => b === 0)).toBe(true);
  });
});

/**
 * Phase 7.A — coverage for src/world/block/blockMeta.ts.
 *
 * Bit-packing layout: rotation lives in bits 0-1, redstone signal
 * lives in bits 2-5. Tests verify each accessor only touches its
 * own bit range and the dirty-flag is set on every write.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { Chunk } from '../../world/chunk/chunk';
import {
  getBlockRotation,
  setBlockRotation,
  getRedstoneSignal,
  setRedstoneSignal,
} from '../../world/block/blockMeta';

describe('block rotation (bits 0-1)', () => {
  it('defaults to 0', () => {
    const c = new Chunk(0, 0);
    expect(getBlockRotation(c, 5, 10, 5)).toBe(0);
  });

  it('round-trips 0..3', () => {
    const c = new Chunk(0, 0);
    for (let r = 0; r < 4; r++) {
      setBlockRotation(c, 1, 1, 1, r);
      expect(getBlockRotation(c, 1, 1, 1)).toBe(r);
    }
  });

  it('truncates rotation to 2 bits (clamps invalid input)', () => {
    const c = new Chunk(0, 0);
    setBlockRotation(c, 0, 0, 0, 7); // 0b111 -> only low 2 bits kept = 0b11
    expect(getBlockRotation(c, 0, 0, 0)).toBe(3);
  });

  it('sets dirty on write', () => {
    const c = new Chunk(0, 0);
    c.clearDirty();
    setBlockRotation(c, 0, 0, 0, 1);
    expect(c.isDirty).toBe(true);
  });

  it('returns 0 for out-of-bounds reads (no throw)', () => {
    const c = new Chunk(0, 0);
    expect(getBlockRotation(c, -1, 0, 0)).toBe(0);
    expect(getBlockRotation(c, 100, 0, 0)).toBe(0);
  });

  it('out-of-bounds writes are silently dropped', () => {
    const c = new Chunk(0, 0);
    expect(() => setBlockRotation(c, -1, 0, 0, 2)).not.toThrow();
  });
});

describe('redstone signal (bits 2-5)', () => {
  it('defaults to 0', () => {
    const c = new Chunk(0, 0);
    expect(getRedstoneSignal(c, 5, 10, 5)).toBe(0);
  });

  it('round-trips 0..15', () => {
    const c = new Chunk(0, 0);
    for (let s = 0; s <= 15; s++) {
      setRedstoneSignal(c, 1, 1, 1, s);
      expect(getRedstoneSignal(c, 1, 1, 1)).toBe(s);
    }
  });

  it('truncates signal to 4 bits', () => {
    const c = new Chunk(0, 0);
    setRedstoneSignal(c, 0, 0, 0, 999); // > 15 → only low 4 bits
    expect(getRedstoneSignal(c, 0, 0, 0)).toBe(999 & 0xf);
  });

  it('returns 0 for out-of-bounds reads', () => {
    const c = new Chunk(0, 0);
    expect(getRedstoneSignal(c, -1, 0, 0)).toBe(0);
  });
});

describe('rotation + signal coexist on the same byte', () => {
  it('setting one does not clobber the other', () => {
    const c = new Chunk(0, 0);
    setBlockRotation(c, 2, 2, 2, 3);
    setRedstoneSignal(c, 2, 2, 2, 11);
    expect(getBlockRotation(c, 2, 2, 2)).toBe(3);
    expect(getRedstoneSignal(c, 2, 2, 2)).toBe(11);
  });

  it('order does not matter', () => {
    const c = new Chunk(0, 0);
    setRedstoneSignal(c, 0, 0, 0, 5);
    setBlockRotation(c, 0, 0, 0, 2);
    expect(getRedstoneSignal(c, 0, 0, 0)).toBe(5);
    expect(getBlockRotation(c, 0, 0, 0)).toBe(2);
  });
});

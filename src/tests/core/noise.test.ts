/**
 * @file noise.test.ts
 * @description Tests NoiseGenerator determinism, seed sensitivity and [-1,1] range for 2D/3D/fBm
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { NoiseGenerator } from '../../core/math/noise';

describe('NoiseGenerator', () => {
  it('produces deterministic 2D output', () => {
    const a = new NoiseGenerator(42);
    const b = new NoiseGenerator(42);
    expect(a.raw2D(1, 2)).toBe(b.raw2D(1, 2));
  });

  it('produces deterministic 3D output', () => {
    const a = new NoiseGenerator(42);
    const b = new NoiseGenerator(42);
    expect(a.raw3D(1, 2, 3)).toBe(b.raw3D(1, 2, 3));
  });

  it('returns values in [-1, 1] range', () => {
    const gen = new NoiseGenerator(123);
    for (let i = 0; i < 100; i++) {
      const v = gen.raw2D(i * 0.1, i * 0.2);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('fbm2D returns values in [-1, 1] range', () => {
    const gen = new NoiseGenerator(99);
    for (let i = 0; i < 50; i++) {
      const v = gen.fbm2D(i * 0.05, i * 0.1, 4, 0.5);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('different seeds produce different output', () => {
    const a = new NoiseGenerator(1);
    const b = new NoiseGenerator(2);
    expect(a.raw2D(5, 5)).not.toBe(b.raw2D(5, 5));
  });

  it('fbm3D is deterministic', () => {
    const a = new NoiseGenerator(77);
    const b = new NoiseGenerator(77);
    const va = a.fbm3D(1, 2, 3, 3, 0.5);
    const vb = b.fbm3D(1, 2, 3, 3, 0.5);
    expect(va).toBe(vb);
  });
});

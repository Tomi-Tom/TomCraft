/**
 * Phase 7.A — coverage for src/world/generation/riverGenerator.ts.
 *
 * Pin the contract sampleRiver promises:
 *   - returns the same RiverData for the same (wx, wz, surfaceY) +
 *     same noise seeds (deterministic generation)
 *   - isRiver and isBank are mutually exclusive (a column is one or
 *     the other, never both)
 *   - rivers fade out below SEA_LEVEL+3 and above Y=38 (carveFactor
 *     reaches 0 at the extremes)
 *   - riverDepth stays in [4, 8] (the doc'd range)
 *   - edgeFactor is 0 outside the river and ≥ 0 inside
 *   - getRiverBedY clamps to SEA_LEVEL - 6 as a hard floor
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { sampleRiver, getRiverBedY } from '../../world/generation/riverGenerator';
import { NoiseGenerator } from '../../core/math/noise';
import { SEA_LEVEL } from '../../core/utils/constants';

const noise = new NoiseGenerator(42);
const widthNoise = new NoiseGenerator(99);

describe('sampleRiver — determinism + return shape', () => {
  it('is deterministic — same inputs yield the same RiverData', () => {
    const a = sampleRiver(100, 200, SEA_LEVEL + 5, noise, widthNoise);
    const b = sampleRiver(100, 200, SEA_LEVEL + 5, noise, widthNoise);
    expect(a).toEqual(b);
  });

  it('returns finite numeric values for every field', () => {
    for (let x = 0; x < 200; x += 50) {
      for (let z = 0; z < 200; z += 50) {
        const r = sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise);
        expect(Number.isFinite(r.carveFactor)).toBe(true);
        expect(Number.isFinite(r.riverDepth)).toBe(true);
        expect(Number.isFinite(r.edgeFactor)).toBe(true);
      }
    }
  });
});

describe('elevation fade — rivers only carve in the [SEA_LEVEL+3, 38] band', () => {
  it('carveFactor is 0 below SEA_LEVEL+3', () => {
    for (let y = 0; y <= SEA_LEVEL + 3; y++) {
      const r = sampleRiver(100, 100, y, noise, widthNoise);
      expect(r.carveFactor).toBe(0);
    }
  });

  it('carveFactor is 0 at or above Y=38', () => {
    for (let y = 38; y <= 50; y++) {
      const r = sampleRiver(100, 100, y, noise, widthNoise);
      expect(r.carveFactor).toBe(0);
    }
  });

  it('isRiver and isBank are both false when carveFactor is 0', () => {
    const r = sampleRiver(100, 100, 5, noise, widthNoise);
    expect(r.isRiver).toBe(false);
    expect(r.isBank).toBe(false);
  });
});

describe('isRiver / isBank are mutually exclusive', () => {
  it('a column is at most one of: isRiver, isBank, neither', () => {
    for (let x = 0; x < 200; x += 7) {
      for (let z = 0; z < 200; z += 7) {
        const r = sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise);
        expect(r.isRiver && r.isBank).toBe(false);
      }
    }
  });
});

describe('riverDepth + edgeFactor invariants', () => {
  it('riverDepth always falls in [4, 8] (the documented range)', () => {
    for (let x = 0; x < 500; x += 13) {
      for (let z = 0; z < 500; z += 13) {
        const r = sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise);
        expect(r.riverDepth).toBeGreaterThanOrEqual(4);
        expect(r.riverDepth).toBeLessThanOrEqual(8);
      }
    }
  });

  it('edgeFactor is exactly 0 when isRiver is false', () => {
    for (let x = 0; x < 200; x += 7) {
      for (let z = 0; z < 200; z += 7) {
        const r = sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise);
        if (!r.isRiver) expect(r.edgeFactor).toBe(0);
      }
    }
  });

  it('edgeFactor is in [0, 1] inside a river column', () => {
    for (let x = 0; x < 200; x += 5) {
      for (let z = 0; z < 200; z += 5) {
        const r = sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise);
        if (!r.isRiver) continue;
        expect(r.edgeFactor).toBeGreaterThanOrEqual(0);
        expect(r.edgeFactor).toBeLessThanOrEqual(1);
      }
    }
  });

  it('finds at least one river column over a 200×200 sample', () => {
    let found = 0;
    for (let x = 0; x < 200; x += 3) {
      for (let z = 0; z < 200; z += 3) {
        if (sampleRiver(x, z, SEA_LEVEL + 5, noise, widthNoise).isRiver) found++;
      }
    }
    expect(found).toBeGreaterThan(0);
  });
});

describe('getRiverBedY', () => {
  it('subtracts depth from the surface when the result stays above the floor', () => {
    expect(getRiverBedY(30, 5)).toBe(25);
    expect(getRiverBedY(30, 10)).toBe(20);
    // SEA_LEVEL=18, floor=12. surf=14, depth=10 → max(4, 12) = 12 (clamped)
    expect(getRiverBedY(14, 10)).toBe(SEA_LEVEL - 6);
  });

  it('never digs below SEA_LEVEL - 6 (the hard floor)', () => {
    for (const surf of [10, 20, 30, 40]) {
      for (const depth of [1, 5, 10, 50]) {
        expect(getRiverBedY(surf, depth)).toBeGreaterThanOrEqual(SEA_LEVEL - 6);
      }
    }
  });

  it('returns surface - depth when above the clamp', () => {
    // surf=30, depth=5 → 25 (well above SEA_LEVEL-6 = 12)
    expect(getRiverBedY(30, 5)).toBe(25);
  });
});

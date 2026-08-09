/**
 * Phase 7 axis A — coverage for src/core/math/aabb.ts (was 0%).
 * Plain unit tests; the underlying math is too simple for property
 * tests to be worth the dependency.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import { aabbFromCenter, aabbIntersects, aabbContainsPoint, type AABB } from '../../core/math/aabb';

describe('aabbFromCenter', () => {
  it('builds a box centred horizontally on (x,z) with feet at y', () => {
    const box = aabbFromCenter({ x: 10, y: 64, z: -5 }, 1, 2, 1);
    expect(box.minX).toBe(9.5);
    expect(box.maxX).toBe(10.5);
    expect(box.minY).toBe(64);
    expect(box.maxY).toBe(66);
    expect(box.minZ).toBe(-5.5);
    expect(box.maxZ).toBe(-4.5);
  });

  it('handles zero dimensions (degenerate box)', () => {
    const box = aabbFromCenter({ x: 0, y: 0, z: 0 }, 0, 0, 0);
    expect(box.minX).toBe(0);
    expect(box.maxX).toBe(0);
  });
});

describe('aabbIntersects', () => {
  const a: AABB = { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 };

  it('overlapping boxes intersect', () => {
    const b: AABB = { minX: 0.5, minY: 0.5, minZ: 0.5, maxX: 2, maxY: 2, maxZ: 2 };
    expect(aabbIntersects(a, b)).toBe(true);
  });

  it('boxes that exactly touch on a face do NOT intersect (open-interval)', () => {
    const touching: AABB = { minX: 1, minY: 0, minZ: 0, maxX: 2, maxY: 1, maxZ: 1 };
    expect(aabbIntersects(a, touching)).toBe(false);
  });

  it('disjoint along X', () => {
    const b: AABB = { minX: 5, minY: 0, minZ: 0, maxX: 6, maxY: 1, maxZ: 1 };
    expect(aabbIntersects(a, b)).toBe(false);
  });

  it('disjoint along Y', () => {
    const b: AABB = { minX: 0, minY: 5, minZ: 0, maxX: 1, maxY: 6, maxZ: 1 };
    expect(aabbIntersects(a, b)).toBe(false);
  });

  it('disjoint along Z', () => {
    const b: AABB = { minX: 0, minY: 0, minZ: 5, maxX: 1, maxY: 1, maxZ: 6 };
    expect(aabbIntersects(a, b)).toBe(false);
  });

  it('one box fully inside another', () => {
    const inner: AABB = { minX: 0.2, minY: 0.2, minZ: 0.2, maxX: 0.8, maxY: 0.8, maxZ: 0.8 };
    expect(aabbIntersects(a, inner)).toBe(true);
  });
});

describe('aabbContainsPoint', () => {
  const box: AABB = { minX: 0, minY: 0, minZ: 0, maxX: 1, maxY: 1, maxZ: 1 };

  it('point inside is contained', () => {
    expect(aabbContainsPoint(box, { x: 0.5, y: 0.5, z: 0.5 })).toBe(true);
  });

  it('point on the corner is contained (closed-interval)', () => {
    expect(aabbContainsPoint(box, { x: 0, y: 0, z: 0 })).toBe(true);
    expect(aabbContainsPoint(box, { x: 1, y: 1, z: 1 })).toBe(true);
  });

  it('point outside on each axis is rejected', () => {
    expect(aabbContainsPoint(box, { x: -0.1, y: 0.5, z: 0.5 })).toBe(false);
    expect(aabbContainsPoint(box, { x: 0.5, y: 1.1, z: 0.5 })).toBe(false);
    expect(aabbContainsPoint(box, { x: 0.5, y: 0.5, z: -0.1 })).toBe(false);
  });
});

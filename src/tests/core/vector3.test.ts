/**
 * Phase 7 axis A — coverage for src/core/math/vector3.ts (was 0%).
 *
 * @author Tomi-Tom
 */

import { describe, it, expect } from 'vitest';
import {
  vec3,
  vec3Add,
  vec3Sub,
  vec3Scale,
  vec3Length,
  vec3DistSq,
  vec3Normalize,
} from '../../core/math/vector3';

describe('vec3 constructor', () => {
  it('defaults to (0,0,0)', () => {
    expect(vec3()).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('accepts explicit components', () => {
    expect(vec3(1, 2, 3)).toEqual({ x: 1, y: 2, z: 3 });
  });
});

describe('vec3Add / vec3Sub', () => {
  it('adds component-wise', () => {
    expect(vec3Add(vec3(1, 2, 3), vec3(4, 5, 6))).toEqual({ x: 5, y: 7, z: 9 });
  });

  it('subtracts component-wise', () => {
    expect(vec3Sub(vec3(4, 5, 6), vec3(1, 2, 3))).toEqual({ x: 3, y: 3, z: 3 });
  });

  it('handles negative components', () => {
    expect(vec3Add(vec3(-1, -2, -3), vec3(1, 2, 3))).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('does not mutate the inputs', () => {
    const a = vec3(1, 2, 3);
    const b = vec3(4, 5, 6);
    vec3Add(a, b);
    expect(a).toEqual({ x: 1, y: 2, z: 3 });
    expect(b).toEqual({ x: 4, y: 5, z: 6 });
  });
});

describe('vec3Scale', () => {
  it('scales each component', () => {
    expect(vec3Scale(vec3(1, 2, 3), 2)).toEqual({ x: 2, y: 4, z: 6 });
  });

  it('zero vector stays zero', () => {
    expect(vec3Scale(vec3(0, 0, 0), 100)).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('negative scale flips direction', () => {
    expect(vec3Scale(vec3(1, 2, 3), -1)).toEqual({ x: -1, y: -2, z: -3 });
  });
});

describe('vec3Length', () => {
  it('zero vector has length 0', () => {
    expect(vec3Length(vec3(0, 0, 0))).toBe(0);
  });

  it('unit axis has length 1', () => {
    expect(vec3Length(vec3(1, 0, 0))).toBe(1);
    expect(vec3Length(vec3(0, 1, 0))).toBe(1);
    expect(vec3Length(vec3(0, 0, 1))).toBe(1);
  });

  it('3-4-5 triangle in XY plane', () => {
    expect(vec3Length(vec3(3, 4, 0))).toBe(5);
  });

  it('3D Pythagorean (1,2,2)', () => {
    expect(vec3Length(vec3(1, 2, 2))).toBe(3);
  });
});

describe('vec3DistSq', () => {
  it('same point is 0', () => {
    expect(vec3DistSq(vec3(1, 2, 3), vec3(1, 2, 3))).toBe(0);
  });

  it('returns squared distance (no sqrt)', () => {
    // Distance is 5, so DistSq must be 25
    expect(vec3DistSq(vec3(0, 0, 0), vec3(3, 4, 0))).toBe(25);
  });

  it('symmetric in arguments', () => {
    const a = vec3(1, 2, 3);
    const b = vec3(7, 5, -2);
    expect(vec3DistSq(a, b)).toBe(vec3DistSq(b, a));
  });
});

describe('vec3Normalize', () => {
  it('zero vector stays zero (no NaN division)', () => {
    expect(vec3Normalize(vec3(0, 0, 0))).toEqual({ x: 0, y: 0, z: 0 });
  });

  it('returns a unit-length vector', () => {
    const n = vec3Normalize(vec3(3, 4, 0));
    expect(vec3Length(n)).toBeCloseTo(1);
    expect(n.x).toBeCloseTo(0.6);
    expect(n.y).toBeCloseTo(0.8);
  });

  it('preserves direction', () => {
    const n = vec3Normalize(vec3(2, 0, 0));
    expect(n.x).toBe(1);
  });
});

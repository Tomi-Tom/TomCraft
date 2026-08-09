/**
 * Phase 3.2.1 — coverage for the Three.js math pools. Per-test reset
 * brings the module-level cursors back to 0 to avoid cross-test
 * contamination.
 *
 * @author Tomi-Tom
 */

import { describe, it, expect, beforeEach } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- test for a render/ module needs the type
import * as THREE from 'three';
import {
  getPooledVec3,
  resetVec3Pool,
  vec3PoolStats,
  getPooledMatrix4,
  resetMatrix4Pool,
  mat4PoolStats,
  getPooledQuaternion,
  resetQuaternionPool,
  quaternionPoolStats,
  resetAllPools,
} from '../../render/vec3Pool';

beforeEach(() => {
  resetAllPools();
});

describe('Vec3 pool', () => {
  it('first acquire allocates, then resets give the same instance back', () => {
    const a = getPooledVec3(1, 2, 3);
    expect(a).toBeInstanceOf(THREE.Vector3);
    expect(a.x).toBe(1);
    resetVec3Pool();
    const b = getPooledVec3(4, 5, 6);
    expect(b).toBe(a); // pooled
    expect(b.x).toBe(4); // reset values applied
  });

  it('inflight tracks the high-water mark within a frame', () => {
    expect(vec3PoolStats().inflight).toBe(0);
    getPooledVec3();
    getPooledVec3();
    getPooledVec3();
    expect(vec3PoolStats().inflight).toBe(3);
  });

  it('reset rewinds inflight to 0 but leaves capacity', () => {
    for (let i = 0; i < 5; i++) getPooledVec3();
    expect(vec3PoolStats().capacity).toBeGreaterThanOrEqual(5);
    resetVec3Pool();
    expect(vec3PoolStats().inflight).toBe(0);
    expect(vec3PoolStats().capacity).toBeGreaterThanOrEqual(5); // pool grew
  });

  it('default args produce (0, 0, 0)', () => {
    const v = getPooledVec3();
    expect(v).toEqual(expect.objectContaining({ x: 0, y: 0, z: 0 }));
  });
});

describe('Matrix4 pool', () => {
  it('returns an identity matrix on first + reused acquire', () => {
    const m = getPooledMatrix4();
    expect(m).toBeInstanceOf(THREE.Matrix4);
    // identity matrix top-left is 1
    expect(m.elements[0]).toBe(1);
    // mutate and reset; next acquire should be identity again
    m.makeTranslation(5, 5, 5);
    resetMatrix4Pool();
    const m2 = getPooledMatrix4();
    expect(m2).toBe(m); // pooled
    expect(m2.elements[12]).toBe(0); // translation cleared
  });

  it('inflight counter reflects calls', () => {
    getPooledMatrix4();
    getPooledMatrix4();
    expect(mat4PoolStats().inflight).toBe(2);
  });
});

describe('Quaternion pool', () => {
  it('returns an identity quaternion on first + reused acquire', () => {
    const q = getPooledQuaternion();
    expect(q).toBeInstanceOf(THREE.Quaternion);
    expect(q.x).toBe(0);
    expect(q.w).toBe(1);
    q.set(0.5, 0.5, 0.5, 0.5);
    resetQuaternionPool();
    const q2 = getPooledQuaternion();
    expect(q2).toBe(q);
    expect(q2.x).toBe(0);
    expect(q2.w).toBe(1);
  });

  it('inflight counter reflects calls', () => {
    getPooledQuaternion();
    getPooledQuaternion();
    getPooledQuaternion();
    expect(quaternionPoolStats().inflight).toBe(3);
  });
});

describe('resetAllPools', () => {
  it('rewinds every pool in one call', () => {
    getPooledVec3();
    getPooledMatrix4();
    getPooledQuaternion();
    resetAllPools();
    expect(vec3PoolStats().inflight).toBe(0);
    expect(mat4PoolStats().inflight).toBe(0);
    expect(quaternionPoolStats().inflight).toBe(0);
  });
});

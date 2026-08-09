/**
 * @file vec3Pool.ts
 * @description Frame-scoped pools of THREE Vector3/Matrix4/Quaternion instances, rewound each frame
 * @author Tomi-Tom
 */

import * as THREE from 'three';

/**
 * Frame-scoped Three.js math pools — Phase 3.2.1.
 *
 * Pattern: a pool keeps a flat array of pre-allocated instances and a
 * cursor. Acquire bumps the cursor; resetXxxPool() rewinds it to 0 at
 * frame start. No release() needed because acquire-many-then-reset is
 * the expected lifecycle.
 *
 * Use these in any per-frame hotpath (rendering, animations, sky math)
 * to stop the GC from collecting hundreds of THREE.Vector3 instances
 * per frame.
 */

// ── Vector3 pool ─────────────────────────────────────────────────

const vec3Pool: THREE.Vector3[] = [];
let vec3Index = 0;

export function getPooledVec3(x = 0, y = 0, z = 0): THREE.Vector3 {
  if (vec3Index < vec3Pool.length) {
    return vec3Pool[vec3Index++].set(x, y, z);
  }
  const v = new THREE.Vector3(x, y, z);
  vec3Pool.push(v);
  vec3Index++;
  return v;
}

export function resetVec3Pool(): void {
  vec3Index = 0;
}

export function vec3PoolStats(): { capacity: number; inflight: number } {
  return { capacity: vec3Pool.length, inflight: vec3Index };
}

// ── Matrix4 pool ─────────────────────────────────────────────────

const mat4Pool: THREE.Matrix4[] = [];
let mat4Index = 0;

export function getPooledMatrix4(): THREE.Matrix4 {
  if (mat4Index < mat4Pool.length) {
    return mat4Pool[mat4Index++].identity();
  }
  const m = new THREE.Matrix4();
  mat4Pool.push(m);
  mat4Index++;
  return m;
}

export function resetMatrix4Pool(): void {
  mat4Index = 0;
}

export function mat4PoolStats(): { capacity: number; inflight: number } {
  return { capacity: mat4Pool.length, inflight: mat4Index };
}

// ── Quaternion pool ──────────────────────────────────────────────

const quatPool: THREE.Quaternion[] = [];
let quatIndex = 0;

export function getPooledQuaternion(): THREE.Quaternion {
  if (quatIndex < quatPool.length) {
    return quatPool[quatIndex++].identity();
  }
  const q = new THREE.Quaternion();
  quatPool.push(q);
  quatIndex++;
  return q;
}

export function resetQuaternionPool(): void {
  quatIndex = 0;
}

export function quaternionPoolStats(): { capacity: number; inflight: number } {
  return { capacity: quatPool.length, inflight: quatIndex };
}

/** Convenience: rewind every pool. Call once per frame from the
 *  game-loop tick (after render). */
export function resetAllPools(): void {
  resetVec3Pool();
  resetMatrix4Pool();
  resetQuaternionPool();
}

/**
 * @file mobPrimitives.test.ts
 * @description Pins the sharing contract for mob geometries and materials
 * @author Tomi-Tom
 *
 * Mob primitives are cached and shared across every mob, which is what keeps
 * GPU resource counts flat as the world fills up. The sharing is only safe
 * while two rules hold, and both are easy to break by accident:
 *
 *  1. Shared resources are tagged, so disposeGroup can skip them. Freeing one
 *     would blank out every other mob still drawing with it.
 *  2. Anything mutating a material (hurt flash, death fade) must copy first,
 *     or hurting one zombie would flash every zombie red.
 */

import { describe, it, expect, afterEach } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- test for a render/ module needs the type
import * as THREE from 'three';
import {
  mat,
  geo,
  isShared,
  disposeSharedMobPrimitives,
} from '../../render/systems/mobMeshBuilders/shared';

afterEach(() => {
  disposeSharedMobPrimitives();
});

describe('mob geometry cache', () => {
  it('returns the same instance for identical dimensions', () => {
    expect(geo(1, 2, 3)).toBe(geo(1, 2, 3));
  });

  it('returns distinct instances for different dimensions', () => {
    expect(geo(1, 2, 3)).not.toBe(geo(1, 2, 4));
  });

  it('tags what it hands out as shared', () => {
    expect(isShared(geo(0.5, 0.5, 0.5))).toBe(true);
  });

  it('hands out fresh instances after the cache is dropped', () => {
    const before = geo(1, 1, 1);
    disposeSharedMobPrimitives();
    expect(geo(1, 1, 1)).not.toBe(before);
  });
});

describe('mob material cache', () => {
  it('returns the same instance for the same color', () => {
    expect(mat(0x00ff00)).toBe(mat(0x00ff00));
  });

  it('keys on transparency and opacity, not just color', () => {
    expect(mat(0x00ff00)).not.toBe(mat(0x00ff00, true));
    expect(mat(0x00ff00, true, 0.5)).not.toBe(mat(0x00ff00, true, 0.9));
  });

  it('applies the requested transparency', () => {
    const m = mat(0x123456, true, 0.25);
    expect(m.transparent).toBe(true);
    expect(m.opacity).toBe(0.25);
  });

  it('tags what it hands out as shared', () => {
    expect(isShared(mat(0xff0000))).toBe(true);
  });
});

describe('copy-on-write before mutation', () => {
  it('a clone is no longer shared, so one mob cannot tint another', () => {
    const shared = mat(0xabcdef);
    const other = new THREE.Mesh(geo(1, 1, 1), shared);

    // What ownMaterial does before a hurt flash.
    const copy = shared.clone();
    copy.userData.shared = false;
    const hurt = new THREE.Mesh(geo(1, 1, 1), copy);
    (hurt.material as THREE.MeshLambertMaterial).color.setHex(0xff3333);

    expect(isShared(copy)).toBe(false);
    expect((hurt.material as THREE.MeshLambertMaterial).color.getHex()).toBe(0xff3333);
    expect((other.material as THREE.MeshLambertMaterial).color.getHex()).toBe(0xabcdef);
  });

  it('mutating a shared material in place would leak across mobs', () => {
    // Guards the reason copy-on-write exists: same instance, so a direct write
    // is visible from every mob holding it.
    const a = mat(0x334455);
    const b = mat(0x334455);
    expect(a).toBe(b);
    a.opacity = 0.3;
    expect(b.opacity).toBe(0.3);
  });
});

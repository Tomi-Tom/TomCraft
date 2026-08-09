/**
 * @file mobRenderSystem.test.ts
 * @description Pins the hurt flash lifecycle, the shared-primitive guards and the per-entity mesh part cache
 * @author Tomi-Tom
 *
 * Three invariants, all easy to break by accident and none of them covered
 * before:
 *
 *  1. A hurt flash must end. The restoration branch of setGroupFlash is the
 *     only code that ever rewrites origColor/origEmissive/origOpacity, so a
 *     flash that never reaches `false` leaves the mob red until it dies.
 *  2. Mob geometries and materials come from a cache shared by every mob:
 *     disposeGroup must skip them, and any mutation must copy first.
 *  3. Mesh part lookups are memoized per entity. Memoizing them under a
 *     hard-coded id — or on the module rather than the state — silently kills
 *     wing animation for every flyer but the first.
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- test for a render/ module needs the type
import * as THREE from 'three';
import {
  createMobRenderSystem,
  updateMobRenderSystem,
  disposeMobRenderSystem,
  type MobRenderState,
} from '../../render/systems/mobRenderSystem';
import { isShared, disposeSharedMobPrimitives } from '../../render/systems/mobMeshBuilders/shared';
import { buildHat } from '../../render/systems/hatBuilder';
import { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { clearAllComponentStores } from '../../core/ecs/component';
import { transforms } from '../../gameplay/components/transform';
import { healths } from '../../gameplay/components/health';
import { mobTags, type MobType } from '../../gameplay/components/mobTag';

/**
 * updateHealthBar draws into a 2D canvas as soon as a mob takes damage. The
 * suite runs on the `node` environment, so hand it a canvas that only knows
 * the four calls the health bar makes.
 */
function stubCanvas(): void {
  const ctx = {
    fillStyle: '',
    clearRect: () => undefined,
    fillRect: () => undefined,
  };
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => ctx }),
  });
}

function spawnMob(ecs: EcsWorld, mobType: MobType, hp = 20): Entity {
  const e = ecs.spawn();
  transforms.set(e, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });
  healths.set(e, { current: hp, max: hp });
  mobTags.set(e, {
    mobType,
    attackCooldown: 0,
    detectionRange: 8,
    attackDamage: 0,
    moveSpeed: 1,
    personality: 'curious',
    retaliating: false,
    isFlying: false,
    variant: 0,
    hunger: 0,
    fatigue: 0,
    homeX: 0,
    homeZ: 0,
    territoryRadius: 8,
    packId: 0,
  });
  return e;
}

/** Drop an entity's hit points, which is what updateHurtFlash watches. */
function hurt(e: Entity, current: number, max = 20): void {
  healths.set(e, { current, max });
}

function lambertMeshes(group: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshLambertMaterial) out.push(o);
  });
  return out;
}

function colorsOf(group: THREE.Object3D): number[] {
  return lambertMeshes(group).map((m) => (m.material as THREE.MeshLambertMaterial).color.getHex());
}

let scene: THREE.Scene;
let ecs: EcsWorld;
let state: MobRenderState;

beforeEach(() => {
  stubCanvas();
  scene = new THREE.Scene();
  ecs = new EcsWorld();
  state = createMobRenderSystem(scene);
});

afterEach(() => {
  clearAllComponentStores();
  disposeSharedMobPrimitives();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('hurt flash', () => {
  it('restores the original colors once the flash has run out', () => {
    const e = spawnMob(ecs, 'zombie');
    updateMobRenderSystem(state, ecs, 0.016);
    const group = state.groups.get(e) as THREE.Group;
    const original = colorsOf(group);

    hurt(e, 10);
    updateMobRenderSystem(state, ecs, 0.016);
    expect(colorsOf(group).every((c) => c === 0xff3333)).toBe(true);

    // Longer than FLASH_DURATION (0.3): the flash must be over.
    updateMobRenderSystem(state, ecs, 0.5);
    expect(colorsOf(group)).toEqual(original);
    for (const mesh of lambertMeshes(group)) {
      expect(mesh.userData.origColor).toBeUndefined();
    }
  });

  it('restarts the timer when a second hit lands mid-flash', () => {
    const e = spawnMob(ecs, 'zombie');
    updateMobRenderSystem(state, ecs, 0.016);
    const group = state.groups.get(e) as THREE.Group;

    hurt(e, 10);
    updateMobRenderSystem(state, ecs, 0.25);
    hurt(e, 5);
    updateMobRenderSystem(state, ecs, 0.2);

    // Without the refresh, 0.45s of flash time would have elapsed.
    expect(colorsOf(group).every((c) => c === 0xff3333)).toBe(true);
  });

  it('only tints the mob that was hit, even though materials are shared', () => {
    const hit = spawnMob(ecs, 'zombie');
    const other = spawnMob(ecs, 'zombie');
    updateMobRenderSystem(state, ecs, 0.016);
    const hitGroup = state.groups.get(hit) as THREE.Group;
    const otherGroup = state.groups.get(other) as THREE.Group;
    const otherColors = colorsOf(otherGroup);

    const hitMats = new Set(lambertMeshes(hitGroup).map((m) => m.material));
    expect(lambertMeshes(otherGroup).some((m) => hitMats.has(m.material))).toBe(true);

    hurt(hit, 10);
    updateMobRenderSystem(state, ecs, 0.016);

    expect(colorsOf(otherGroup)).toEqual(otherColors);
    const flashedMats = new Set(lambertMeshes(hitGroup).map((m) => m.material));
    expect(lambertMeshes(otherGroup).some((m) => flashedMats.has(m.material))).toBe(false);
    for (const mesh of lambertMeshes(hitGroup)) {
      expect(isShared(mesh.material as THREE.Material)).toBe(false);
    }
  });
});

describe('dispose', () => {
  it('frees private resources and leaves shared ones to the cache purge', () => {
    const e = spawnMob(ecs, 'zombie');
    updateMobRenderSystem(state, ecs, 0.016);
    const group = state.groups.get(e) as THREE.Group;

    const sharedMesh = lambertMeshes(group).find((m) => isShared(m.geometry));
    if (!sharedMesh) throw new Error('the zombie mesh should be built from shared primitives');
    const sharedGeoSpy = vi.spyOn(sharedMesh.geometry, 'dispose');
    const sharedMatSpy = vi.spyOn(sharedMesh.material as THREE.Material, 'dispose');

    const ownGeo = new THREE.BoxGeometry(0.5, 0.5, 0.5);
    const ownMat = new THREE.MeshLambertMaterial({ color: 0x123456 });
    group.add(new THREE.Mesh(ownGeo, ownMat));
    const ownGeoSpy = vi.spyOn(ownGeo, 'dispose');
    const ownMatSpy = vi.spyOn(ownMat, 'dispose');

    disposeMobRenderSystem(state);

    expect(ownGeoSpy).toHaveBeenCalledTimes(1);
    expect(ownMatSpy).toHaveBeenCalledTimes(1);
    // Exactly one call each, from disposeSharedMobPrimitives — disposeGroup
    // must not have freed them once per mesh holding them.
    expect(sharedGeoSpy).toHaveBeenCalledTimes(1);
    expect(sharedMatSpy).toHaveBeenCalledTimes(1);
  });
});

describe('wing animation', () => {
  function wingRotations(group: THREE.Group): number[] {
    const l = group.getObjectByName('wingL');
    const r = group.getObjectByName('wingR');
    if (!l || !r) throw new Error('a bat mesh should carry named wingL/wingR pivots');
    return [l.rotation.z, r.rotation.z];
  }

  it('animates every flyer, not just the first one built', () => {
    const a = spawnMob(ecs, 'bat');
    const b = spawnMob(ecs, 'bat');
    updateMobRenderSystem(state, ecs, 0.05);
    updateMobRenderSystem(state, ecs, 0.05);

    for (const e of [a, b]) {
      const [l, r] = wingRotations(state.groups.get(e) as THREE.Group);
      expect(l).not.toBe(0);
      expect(r).toBe(-l);
    }
  });

  it('animates a flyer built after the system was disposed', () => {
    spawnMob(ecs, 'bat');
    updateMobRenderSystem(state, ecs, 0.05);
    disposeMobRenderSystem(state);
    expect(state.meshParts.size).toBe(0);

    ecs = new EcsWorld();
    clearAllComponentStores();
    const fresh = spawnMob(ecs, 'bat');
    updateMobRenderSystem(state, ecs, 0.05);
    const [l] = wingRotations(state.groups.get(fresh) as THREE.Group);
    expect(l).not.toBe(0);
  });
});

describe('hat primitives', () => {
  it('shares geometries and materials between two hats of the same type', () => {
    const first = lambertMeshes(buildHat('top_hat'));
    const second = lambertMeshes(buildHat('top_hat'));
    expect(first.length).toBeGreaterThan(0);
    expect(second.length).toBe(first.length);
    for (let i = 0; i < first.length; i++) {
      expect(second[i].geometry).toBe(first[i].geometry);
      expect(second[i].material).toBe(first[i].material);
      expect(isShared(first[i].geometry)).toBe(true);
      expect(isShared(first[i].material as THREE.Material)).toBe(true);
    }
  });
});

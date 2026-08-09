/**
 * @file mobHeights.test.ts
 * @description Pins MOB_HEIGHT against the bounding box of the mesh each mob really builds
 * @author Tomi-Tom
 *
 * MOB_HEIGHT is where the health bar (`MOB_HEIGHT + 0.25`) and the hat are
 * hung. It is easy to fill it from spawnSystem's PRESETS table instead, which
 * is the physics collider and can be several times taller than the model —
 * that is how the ghast ended up with its bar 2.7 blocks above its head. So
 * measure the mesh and compare, rather than trusting either table.
 */

import { describe, it, expect, afterEach } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- measuring a render/ mesh needs the type
import * as THREE from 'three';
import { MOB_HEIGHT, BUILDERS } from '../../render/systems/mobMeshBuilders/index';
import { disposeSharedMobPrimitives } from '../../render/systems/mobMeshBuilders/shared';
import type { MobType } from '../../gameplay/components/mobTag';

afterEach(() => {
  disposeSharedMobPrimitives();
});

const ALL_TYPES = Object.keys(MOB_HEIGHT) as MobType[];

/**
 * Types whose declared height is knowingly wrong, with the value measured at
 * the time. Listed rather than silently tolerated so the list can only shrink:
 * the ratchet test below fails if one of them gets fixed and stays here.
 */
const KNOWN_DIVERGENT: Partial<Record<MobType, string>> = {
  // Collider height 8, model tops out at ~2.5. Making the dragon fill its
  // hitbox is a modelling decision (P3-4 follow-up), not a table edit.
  ender_dragon: 'model is ~2.5 tall against a declared 8',
};

/** Height of the built model above the mob origin, which is where its feet are. */
function measureModelTop(type: MobType): number {
  const group = BUILDERS[type](0);
  group.updateMatrixWorld(true);
  return new THREE.Box3().setFromObject(group).max.y;
}

/**
 * How far MOB_HEIGHT may sit from the top of the model.
 *
 * The table deliberately keeps a little headroom so bars and hats clear the
 * head, and across the mobs with a model of their own that headroom peaks at
 * 20% (golem). 25% leaves room for that without letting a collider-sized value
 * through. The 0.2 floor covers the small mobs, where a percentage of a 0.1
 * tall snake is meaningless and a fifth of a block is still visually attached.
 */
function tolerance(modelTop: number): number {
  return Math.max(0.2, modelTop * 0.25);
}

describe('MOB_HEIGHT matches the mesh actually built', () => {
  const measured = ALL_TYPES.filter((t) => !(t in KNOWN_DIVERGENT));

  it.each(measured)('%s is declared within tolerance of its model', (type) => {
    const modelTop = measureModelTop(type);
    expect(Math.abs(MOB_HEIGHT[type] - modelTop)).toBeLessThanOrEqual(tolerance(modelTop));
  });

  it.each(Object.keys(KNOWN_DIVERGENT) as MobType[])(
    '%s still diverges, so its exemption is still earned',
    (type) => {
      const modelTop = measureModelTop(type);
      expect(Math.abs(MOB_HEIGHT[type] - modelTop)).toBeGreaterThan(tolerance(modelTop));
    },
  );
});

describe('MOB_HEIGHT agrees with itself across shared builders', () => {
  // Several types have no model yet and borrow another type's builder. Sharing
  // a builder means sharing the geometry, so it must mean sharing the height.
  const byBuilder = new Map<(variant?: number) => THREE.Group, MobType[]>();
  for (const type of ALL_TYPES) {
    const builder = BUILDERS[type];
    const group = byBuilder.get(builder) ?? [];
    group.push(type);
    byBuilder.set(builder, group);
  }
  const sharedGroups = [...byBuilder.values()].filter((types) => types.length > 1);

  /**
   * Deliberately not a list of names. Spelling out today's borrowers (horse,
   * donkey, mule, llama, cat) would make this red the day one of them finally
   * gets a mesh of its own — it would pin the gap those fallbacks are there to
   * close, instead of the invariant below. The six Nether types were on that
   * list until they got models; the remaining borrowers are buildCow's four
   * equines and buildFox's cat.
   *
   * The day the last borrower gets a mesh this guard has nothing left to find,
   * and the honest move then is to delete it along with the invariant it
   * protects — not to keep a fallback alive so a test stays green.
   */
  it('finds borrowed builders to guard at all', () => {
    expect(sharedGroups.length).toBeGreaterThan(0);
  });

  const labelled = sharedGroups.map((types) => [types.join(' / '), types] as const);

  it.each(labelled)('%s declare one height between them', (_label, types) => {
    const heights = types.map((t) => MOB_HEIGHT[t]);
    expect(new Set(heights).size).toBe(1);
  });
});

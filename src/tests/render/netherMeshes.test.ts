/**
 * @file netherMeshes.test.ts
 * @description Pins that the six Nether mobs render as themselves and not as the Overworld mobs they used to borrow
 * @author Tomi-Tom
 *
 * mobHeights.test.ts already checks that every declared height matches the mesh
 * that gets built, but it is perfectly happy with a blaze that IS a ghost — the
 * numbers agree, the mob is just wrong. So this file pins the distinction
 * itself: separate builders, and for each mob the one or two properties that
 * made the borrowed model unacceptable (a translucent white blaze, a ghast
 * rattling around inside a 4x4 hitbox, a wither skeleton the size of a
 * skeleton, a magma cube shaped like a slime).
 */

import { describe, it, expect, afterEach } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- measuring a render/ mesh needs the type
import * as THREE from 'three';
import { BUILDERS, isFlyer, isHumanoid } from '../../render/systems/mobMeshBuilders/index';
import { disposeSharedMobPrimitives, isShared } from '../../render/systems/mobMeshBuilders/shared';
import type { MobType } from '../../gameplay/components/mobTag';

afterEach(() => {
  disposeSharedMobPrimitives();
});

const NETHER: MobType[] = [
  'blaze',
  'ghast',
  'magma_cube',
  'piglin',
  'zombified_piglin',
  'wither_skeleton',
];

function build(type: MobType): THREE.Group {
  const group = BUILDERS[type](0);
  group.updateMatrixWorld(true);
  return group;
}

function bounds(type: MobType): THREE.Box3 {
  return new THREE.Box3().setFromObject(build(type));
}

function meshesOf(group: THREE.Object3D): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  group.traverse((o) => {
    if (o instanceof THREE.Mesh) out.push(o);
  });
  return out;
}

/** Every distinct material color in a model, which is its palette. */
function colorsOf(type: MobType): Set<number> {
  const out = new Set<number>();
  for (const m of meshesOf(build(type))) {
    const mat = m.material as THREE.MeshLambertMaterial;
    out.add(mat.color.getHex());
  }
  return out;
}

function anyTransparent(type: MobType): boolean {
  return meshesOf(build(type)).some((m) => (m.material as THREE.Material).transparent);
}

describe('the Nether mobs stopped borrowing a model', () => {
  // The borrowing was invisible in the type system: BUILDERS just pointed two
  // keys at one function. Comparing function identity is what catches a
  // regression back to `blaze: buildGhost`.
  const donors: [MobType, MobType][] = [
    ['blaze', 'ghost'],
    ['ghast', 'ghost'],
    ['magma_cube', 'slime'],
    ['piglin', 'zombie'],
    ['zombified_piglin', 'zombie'],
    ['wither_skeleton', 'skeleton'],
  ];

  it.each(donors)('%s no longer builds with the %s builder', (nether, donor) => {
    expect(BUILDERS[nether]).not.toBe(BUILDERS[donor]);
  });

  it('gives each of the six a builder of its own', () => {
    const distinct = new Set(NETHER.map((t) => BUILDERS[t]));
    expect(distinct.size).toBe(NETHER.length);
  });

  it.each(NETHER)('%s builds a model with some substance to it', (type) => {
    // The folder's own density guideline is 8-25 meshes per mob; the ghast is
    // the one deliberate exception, being nine tentacles wide.
    expect(meshesOf(build(type)).length).toBeGreaterThanOrEqual(8);
  });

  it.each(NETHER)('%s builds only from the shared primitive caches', (type) => {
    // A stray `new THREE.BoxGeometry` would build fine and quietly allocate one
    // more GPU resource per mob, and disposeGroup would then free it under the
    // other mobs' feet.
    for (const mesh of meshesOf(build(type))) {
      expect(isShared(mesh.geometry)).toBe(true);
      expect(isShared(mesh.material as THREE.Material)).toBe(true);
    }
  });
});

describe('blaze', () => {
  it('is opaque, unlike the ghost it used to borrow', () => {
    expect(anyTransparent('blaze')).toBe(false);
    // Contrast, so the assertion above is known to be able to fail.
    expect(anyTransparent('ghost')).toBe(true);
  });

  it('burns yellow and orange rather than ghost white', () => {
    const colors = colorsOf('blaze');
    expect(colors.has(0xffcc22)).toBe(true);
    expect(colors.has(0xff9a1e)).toBe(true);
    expect(colors.has(0xf0f0ff)).toBe(false);
  });

  it('keeps its rod rings off the wing nodes', () => {
    const group = build('blaze');
    // isFlyer('blaze') is true, so a ring named wingL/wingR would be rolled
    // through ±34° fifteen times a second — a shiver, not a spin. The rings
    // carry their own names and animateBlazeRods turns them about Y instead.
    expect(isFlyer('blaze')).toBe(true);
    expect(group.getObjectByName('wingL')).toBeUndefined();
    expect(group.getObjectByName('wingR')).toBeUndefined();

    const lower = group.getObjectByName('rodRingL');
    const upper = group.getObjectByName('rodRingR');
    // Six rods a ring, plus the embers that orbit with them rather than hanging
    // detached in mid-air.
    expect(lower?.children.length).toBe(8);
    expect(upper?.children.length).toBe(8);
  });

  it('has no legs, because it floats', () => {
    const group = build('blaze');
    expect(group.getObjectByName('legL')).toBeUndefined();
    expect(group.getObjectByName('legR')).toBeUndefined();
  });
});

describe('ghast', () => {
  it('fills the 4x4 hitbox it spawns with', () => {
    const box = bounds('ghast');
    expect(box.max.y).toBeCloseTo(4, 2);
    expect(box.min.y).toBeCloseTo(0, 2);
    expect(box.max.x - box.min.x).toBeGreaterThan(3);
  });

  it('is far bigger than the ghost model it used to borrow', () => {
    const ghost = bounds('ghost');
    expect(bounds('ghast').max.y).toBeGreaterThan(ghost.max.y * 2);
  });

  it('keeps its face out of the head node, which would swallow it', () => {
    /**
     * The body is one opaque 3×3×3 block that does not rotate with 'head'. A
     * face parented to that node sat 1.51 out from the centre against a
     * half-width of 1.50, so the first frame of animateHead pulled the eyes and
     * mouth inside the mob. The node stays as an anchor for the hat; nothing
     * may hang off it.
     */
    const group = build('ghast');
    const head = group.getObjectByName('head');
    expect(head).toBeDefined();
    expect(meshesOf(head as THREE.Object3D).length).toBe(0);

    // The face is still there, flat on the front of the cube.
    const front = meshesOf(group).filter((m) => m.position.z < -1.5);
    expect(front.length).toBeGreaterThanOrEqual(5);
  });

  it('keeps its tentacles off the wing nodes', () => {
    // isFlyer('ghast') is true, so anything named wingL/wingR gets flapped at
    // 15 Hz — on a three-block cube that reads as a seizure, not as flight.
    const group = build('ghast');
    expect(isFlyer('ghast')).toBe(true);
    expect(group.getObjectByName('wingL')).toBeUndefined();
    expect(group.getObjectByName('wingR')).toBeUndefined();
  });
});

describe('magma cube', () => {
  it('is opaque basalt, not translucent slime', () => {
    expect(anyTransparent('magma_cube')).toBe(false);
    expect(anyTransparent('slime')).toBe(true);
  });

  it('stacks dark crust over lava seams instead of being one green cube', () => {
    const colors = colorsOf('magma_cube');
    expect(colors.has(0x2b1a16)).toBe(true);
    expect(colors.has(0xff5a00)).toBe(true);
    expect(colors.has(0x5cbf2a)).toBe(false);
    // Four slabs and three seams read as strata; one box does not.
    expect(meshesOf(build('magma_cube')).length).toBeGreaterThanOrEqual(10);
  });

  it('still offers a head anchor for hats and head tracking', () => {
    expect(build('magma_cube').getObjectByName('head')).toBeDefined();
  });
});

describe('piglins', () => {
  it('are two different models, not one shared with the zombie', () => {
    expect(BUILDERS.piglin).not.toBe(BUILDERS.zombified_piglin);
  });

  it('give the living piglin its gold and no rot', () => {
    const colors = colorsOf('piglin');
    expect(colors.has(0xf0c02a)).toBe(true);
    // Zombie green would mean the flesh palette came back from buildZombie.
    expect(colors.has(0x6fbf5e)).toBe(false);
  });

  it('rot the zombified one while keeping the pink snout that identifies it', () => {
    const colors = colorsOf('zombified_piglin');
    expect(colors.has(0x8fae72)).toBe(true);
    expect(colors.has(0xc09090)).toBe(true);
    expect(colors.has(0xdcd0b0)).toBe(true);
    // Its gold is tarnished, so the bright piglin gold must be gone.
    expect(colors.has(0xf0c02a)).toBe(false);
  });

  it('tear one ear off the zombified one', () => {
    /**
     * Counting meshes on both variants would not do: the two differ by the rot
     * plates as well, so the totals stay unequal with both ears in place. Look
     * at the ear slots themselves — a pair at x = ±0.28, y = 1.55.
     */
    const earsAt = (type: MobType): number[] =>
      meshesOf(build(type))
        .filter((m) => Math.abs(m.position.y - 1.55) < 0.01 && Math.abs(m.position.x) > 0.2)
        .map((m) => Math.sign(m.position.x));

    expect(earsAt('piglin').sort()).toEqual([-1, 1]);
    expect(earsAt('zombified_piglin')).toEqual([1]);
  });

  it.each(['piglin', 'zombified_piglin'] as MobType[])(
    '%s exposes the limbs the render system animates',
    (type) => {
      const group = build(type);
      expect(isHumanoid(type)).toBe(true);
      for (const name of ['head', 'body', 'legL', 'legR', 'armL', 'armR']) {
        expect(group.getObjectByName(name)).toBeDefined();
      }
    },
  );
});

describe('wither skeleton', () => {
  it('towers over the skeleton it used to borrow', () => {
    const top = bounds('wither_skeleton').max.y;
    expect(top).toBeGreaterThan(2.2);
    expect(top).toBeGreaterThan(bounds('skeleton').max.y + 0.5);
  });

  it('is charcoal with ember sockets, not ivory bone', () => {
    const colors = colorsOf('wither_skeleton');
    expect(colors.has(0x2e2e2e)).toBe(true);
    expect(colors.has(0xff5522)).toBe(true);
    expect(colors.has(0xe0d8c0)).toBe(false);
  });

  it('carries its sword on the animated arm', () => {
    const armR = build('wither_skeleton').getObjectByName('armR');
    expect(armR).toBeDefined();
    expect(armR?.getObjectByName('sword')).toBeDefined();
  });

  it('is treated as a humanoid so its arms swing', () => {
    expect(isHumanoid('wither_skeleton')).toBe(true);
  });
});

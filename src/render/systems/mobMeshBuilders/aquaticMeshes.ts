/**
 * @file aquaticMeshes.ts
 * @description Box-model mesh builders for the turtle and fish mobs
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  TURTLE                                                            */
/* ------------------------------------------------------------------ */
export function buildTurtle(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x4a7a3a;
  const lh = 0.12;

  // Shell dome (2-3 stacked boxes)
  const shell1 = new THREE.Mesh(geo(0.7, 0.15, 0.6), mat(c));
  shell1.position.y = lh + 0.08;
  shell1.name = 'body';
  g.add(shell1);
  const shell2 = new THREE.Mesh(geo(0.55, 0.1, 0.45), mat(darken(c, 0.9)));
  shell2.position.y = lh + 0.2;
  g.add(shell2);
  const shell3 = new THREE.Mesh(geo(0.35, 0.06, 0.3), mat(darken(c, 0.85)));
  shell3.position.y = lh + 0.27;
  g.add(shell3);

  // Brown pattern patches on shell
  const patMat = mat(0x6b4226);
  const shellPatches = [
    { x: 0.1, z: 0.08 },
    { x: -0.12, z: -0.06 },
    { x: 0.05, z: -0.1 },
  ];
  for (const sp of shellPatches) {
    const patch = new THREE.Mesh(geo(0.12, 0.01, 0.1), patMat);
    patch.position.set(sp.x, lh + 0.16, sp.z);
    g.add(patch);
  }

  // Head (retractable, named 'head')
  const head = new THREE.Mesh(geo(0.15, 0.12, 0.15), mat(darken(c, 1.1)));
  head.position.set(0, lh + 0.1, -0.4);
  head.name = 'head';
  g.add(head);

  // Eyes
  addEyes(g, 0.15, lh + 0.12, -0.48, { big: true });

  // Very stubby short legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.28, -0.2, 0.1);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.28, 0.2, 0.1);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FISH                                                              */
/* ------------------------------------------------------------------ */
export function buildFish(variant?: number): THREE.Group {
  const g = new THREE.Group();
  const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa06cd5, 0xff9f43, 0x6bcaff];
  const c = palette[(variant ?? 0) % palette.length];

  // Small body
  const body = new THREE.Mesh(geo(0.2, 0.12, 0.08), mat(c));
  body.position.y = 0.1;
  body.name = 'body';
  g.add(body);

  // Belly (lighter)
  const bellyColor = darken(c, 1.3);
  const belly = new THREE.Mesh(geo(0.16, 0.04, 0.07), mat(bellyColor));
  belly.position.set(0, 0.06, 0);
  g.add(belly);

  // Tail fin
  const tail = new THREE.Mesh(geo(0.02, 0.08, 0.06), mat(darken(c, 0.8)));
  tail.position.set(0, 0.1, 0.12);
  g.add(tail);

  // Side fins
  for (const side of [-1, 1]) {
    const sideFin = new THREE.Mesh(geo(0.06, 0.04, 0.03), mat(darken(c, 0.85)));
    sideFin.position.set(side * 0.1, 0.08, -0.01);
    sideFin.rotation.z = side * -0.4;
    g.add(sideFin);
  }

  // Eyes (one on each side)
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(geo(0.02, 0.02, 0.02), mat(0xffffff));
    eye.position.set(side * 0.08, 0.12, -0.02);
    g.add(eye);
    const pupil = new THREE.Mesh(geo(0.01, 0.01, 0.01), mat(0x111111));
    pupil.position.set(side * 0.09, 0.12, -0.03);
    g.add(pupil);
  }

  // Head group (for consistency)
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.1, -0.05);
  g.add(head);

  return fin(g);
}

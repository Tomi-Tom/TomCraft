/**
 * @file miscPassiveMeshes.ts
 * @description Box-model mesh builders for the bat, bird and mushroom mobs
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  BAT                                                               */
/* ------------------------------------------------------------------ */
export function buildBat(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x3d2d4d;

  // Small body
  const body = new THREE.Mesh(geo(0.15, 0.12, 0.12), mat(c));
  body.position.y = 0.15;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(0.12, 0.1, 0.1), mat(c));
  head.position.set(0, 0.26, -0.02);
  head.name = 'head';
  g.add(head);

  // Pointed ears
  for (const x of [-0.04, 0.04]) {
    const ear = new THREE.Mesh(geo(0.03, 0.06, 0.03), mat(c));
    ear.position.set(x, 0.34, -0.02);
    g.add(ear);
  }

  // Small red eyes
  for (const x of [-0.025, 0.025]) {
    const eye = new THREE.Mesh(geo(0.02, 0.015, 0.01), mat(0xcc0000));
    eye.position.set(x, 0.27, -0.08);
    g.add(eye);
  }

  // Large membrane wings
  const wingMat = mat(0x5a4a6a, true, 0.4);
  const wingL = new THREE.Group();
  wingL.name = 'wingL';
  wingL.position.set(-0.2, 0.18, 0);
  const wingLMesh = new THREE.Mesh(geo(0.25, 0.15, 0.02), wingMat);
  wingL.add(wingLMesh);
  g.add(wingL);

  const wingR = new THREE.Group();
  wingR.name = 'wingR';
  wingR.position.set(0.2, 0.18, 0);
  const wingRMesh = new THREE.Mesh(geo(0.25, 0.15, 0.02), wingMat);
  wingR.add(wingRMesh);
  g.add(wingR);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  BIRD                                                              */
/* ------------------------------------------------------------------ */
export function buildBird(variant?: number): THREE.Group {
  const g = new THREE.Group();
  const palette = [0xff6b6b, 0x4ecdc4, 0xffe66d, 0xa06cd5, 0xff9f43, 0x6bcaff];
  const c = palette[(variant ?? 0) % palette.length];

  // Small round body
  const body = new THREE.Mesh(geo(0.15, 0.15, 0.15), mat(c));
  body.position.y = 0.18;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(0.1, 0.1, 0.1), mat(c));
  head.position.set(0, 0.3, -0.04);
  head.name = 'head';
  g.add(head);

  // Wings
  const wingMat = mat(darken(c, 0.85));
  const wingLG = new THREE.Group();
  wingLG.name = 'wingL';
  wingLG.position.set(-0.1, 0.2, 0);
  wingLG.add(new THREE.Mesh(geo(0.12, 0.08, 0.02), wingMat));
  g.add(wingLG);

  const wingRG = new THREE.Group();
  wingRG.name = 'wingR';
  wingRG.position.set(0.1, 0.2, 0);
  wingRG.add(new THREE.Mesh(geo(0.12, 0.08, 0.02), wingMat));
  g.add(wingRG);

  // Dark beak
  const beak = new THREE.Mesh(geo(0.03, 0.02, 0.05), mat(0x444444));
  beak.position.set(0, 0.29, -0.11);
  g.add(beak);

  // Tail feathers
  const tail = new THREE.Mesh(geo(0.06, 0.04, 0.06), mat(darken(c, 0.8)));
  tail.position.set(0, 0.2, 0.1);
  tail.rotation.x = -0.3;
  g.add(tail);

  // Small dark eyes
  for (const x of [-0.03, 0.03]) {
    const eye = new THREE.Mesh(geo(0.015, 0.015, 0.01), mat(0x111111));
    eye.position.set(x, 0.31, -0.1);
    g.add(eye);
  }

  // Tiny legs
  legs(g, 0x444444, 0.06, 0.1, 'legL', 'legR', 0.04, 0, 0.02);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  MUSHROOM                                                          */
/* ------------------------------------------------------------------ */
export function buildMushroom(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const capColor = 0xcc3333;
  const bodyColor = 0xf5f0e0;
  const h = 0.4;
  const lh = h * 0.15;

  // Red cap
  const cap = new THREE.Mesh(geo(0.3, 0.12, 0.3), mat(capColor));
  cap.position.y = h - 0.06;
  cap.name = 'body';
  g.add(cap);

  // White spots on cap
  const spotMat = mat(0xf5f0e0);
  const spots = [
    { x: 0.06, z: -0.1 },
    { x: -0.08, z: 0.05 },
    { x: 0.04, z: 0.08 },
    { x: -0.03, z: -0.06 },
  ];
  for (const sp of spots) {
    const spot = new THREE.Mesh(geo(0.05, 0.01, 0.05), spotMat);
    spot.position.set(sp.x, h + 0.005, sp.z);
    g.add(spot);
  }

  // Cream body/stem
  const stem = new THREE.Mesh(geo(0.15, 0.2, 0.15), mat(bodyColor));
  stem.position.y = lh + 0.1;
  g.add(stem);

  // Head (for animation, represents the cap area)
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, h - 0.06, 0);
  g.add(head);

  // Small dark eyes peeking under cap
  for (const x of [-0.05, 0.05]) {
    const eye = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x222222));
    eye.position.set(x, h - 0.14, -0.08);
    g.add(eye);
  }

  // Very stubby legs
  legs(g, bodyColor, lh, lh, 'legL', 'legR', 0.05, 0, 0.05);

  return fin(g);
}

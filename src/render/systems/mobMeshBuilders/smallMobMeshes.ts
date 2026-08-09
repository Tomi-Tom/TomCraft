/**
 * @file smallMobMeshes.ts
 * @description Box-model mesh builders for the chicken, rabbit and frog
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  CHICKEN                                                           */
/* ------------------------------------------------------------------ */
export function buildChicken(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xf5f5f5;
  const h = 0.6;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const hy = lh + bh + hs / 2;

  // Body
  const body = new THREE.Mesh(geo(0.3, bh, 0.3), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, -0.08);
  head.name = 'head';
  g.add(head);

  // Red comb on head
  const comb = new THREE.Mesh(geo(0.04, 0.06, 0.06), mat(0xcc0000));
  comb.position.set(0, hy + hs / 2 + 0.02, -0.08);
  g.add(comb);

  // Red wattle below beak
  const wattle = new THREE.Mesh(geo(0.03, 0.04, 0.03), mat(0xcc0000));
  wattle.position.set(0, hy - hs * 0.4, -0.08 - hs * 0.55);
  g.add(wattle);

  // Orange beak
  const beak = new THREE.Mesh(geo(0.06, 0.04, 0.06), mat(0xf5a623));
  beak.position.set(0, hy - hs * 0.15, -0.08 - hs * 0.65);
  g.add(beak);

  // Small wings (angled boxes on body sides)
  for (const [x, rz] of [
    [-0.18, 0.3],
    [0.18, -0.3],
  ] as const) {
    const wing = new THREE.Mesh(geo(0.04, bh * 0.6, 0.15), mat(darken(c, 0.9)));
    wing.position.set(x, lh + bh * 0.55, 0.02);
    wing.rotation.z = rz;
    g.add(wing);
  }

  // Tail feathers
  const tail = new THREE.Mesh(geo(0.08, 0.1, 0.06), mat(darken(c, 0.85)));
  tail.position.set(0, lh + bh * 0.8, 0.18);
  tail.rotation.x = -0.4;
  g.add(tail);

  // Eyes
  addEyes(g, hs, hy, -0.08 - hs / 2, { big: true });

  // Orange legs (biped)
  legs(g, 0xf5a623, lh, lh, 'legL', 'legR', 0.08, 0);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  RABBIT                                                            */
/* ------------------------------------------------------------------ */
export function buildRabbit(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xc9a96e;
  const h = 0.35;
  const lh = h * 0.25;
  const bh = h * 0.35;
  const hs = h * 0.3;
  const hy = lh + bh + hs / 2;

  // Body
  const body = new THREE.Mesh(geo(0.2, bh, 0.2), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Tall ears
  const earMat = mat(c);
  for (const x of [-0.04, 0.04]) {
    const ear = new THREE.Mesh(geo(0.03, 0.12, 0.03), earMat);
    ear.position.set(x, hy + hs / 2 + 0.05, 0);
    g.add(ear);
  }

  // Fluffy tail pompom
  const tail = new THREE.Mesh(geo(0.05, 0.05, 0.05), mat(0xf5f0e0));
  tail.position.set(0, lh + bh * 0.5, 0.12);
  g.add(tail);

  // Whiskers (thin boxes from face sides)
  const whiskerMat = mat(0x888888);
  for (const x of [-1, 1]) {
    for (const yOff of [-0.005, 0.005]) {
      const whisker = new THREE.Mesh(geo(0.06, 0.005, 0.005), whiskerMat);
      whisker.position.set(x * 0.06, hy - hs * 0.1 + yOff, -hs / 2);
      g.add(whisker);
    }
  }

  // Big cute eyes
  addEyes(g, hs, hy, -hs / 2, { big: true });

  // Legs (biped)
  legs(g, c, lh, lh, 'legL', 'legR', 0.06, 0);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FROG                                                              */
/* ------------------------------------------------------------------ */
export function buildFrog(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x44bb44;
  const h = 0.35;
  const lh = h * 0.2;
  const bh = 0.2;
  const hs = h * 0.35;

  // Round body
  const body = new THREE.Mesh(geo(0.25, bh, 0.25), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Yellow belly
  const belly = new THREE.Mesh(geo(0.2, bh * 0.5, 0.2), mat(0xffdd44));
  belly.position.set(0, lh + bh * 0.25, 0);
  g.add(belly);

  // Head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs * 1.2, hs, hs), mat(c));
  head.position.set(0, hy, -0.04);
  head.name = 'head';
  g.add(head);

  // Big bulging eyes (placed higher)
  addEyes(g, hs, hy + hs * 0.25, -0.04 - hs / 2, { big: true });

  // Wide smile
  const smile = new THREE.Mesh(geo(hs * 0.8, 0.015, 0.01), mat(0x225522));
  smile.position.set(0, hy - hs * 0.3, -0.04 - hs / 2 - 0.01);
  g.add(smile);

  // Webbed feet (flat wide boxes as legs)
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -0.08, 0.1);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, 0.08, 0.1);
  // Add webbed foot pads
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const foot = new THREE.Mesh(geo(0.12, 0.02, 0.1), mat(darken(c, 0.8)));
      foot.position.y = -lh;
      leg.add(foot);
    }
  }

  return fin(g);
}

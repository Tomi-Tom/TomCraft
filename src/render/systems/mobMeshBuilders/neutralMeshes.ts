/**
 * @file neutralMeshes.ts
 * @description Box-model mesh builders for wolf, bear, bee, golem and snake
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  WOLF                                                              */
/* ------------------------------------------------------------------ */
export function buildWolf(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x8e8e8e;
  const h = 0.8;
  const lh = h * 0.3;
  const bh = h * 0.3;
  const hs = h * 0.22;
  const bd = 0.55;

  // Body
  const body = new THREE.Mesh(geo(0.35, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Neck mane (wider box around neck)
  const mane = new THREE.Mesh(geo(0.4, bh * 0.5, 0.2), mat(darken(c, 0.85)));
  mane.position.set(0, lh + bh * 0.7, -bd * 0.3);
  g.add(mane);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.3);
  const head = new THREE.Mesh(geo(hs, hs, hs * 1.3), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Elongated snout (lighter gray)
  const snout = new THREE.Mesh(geo(hs * 0.4, hs * 0.3, hs * 0.5), mat(darken(c, 1.15)));
  snout.position.set(0, hy - hs * 0.1, hz - hs * 0.7);
  g.add(snout);

  // Nose
  const nose = new THREE.Mesh(geo(0.03, 0.025, 0.02), mat(0x111111));
  nose.position.set(0, hy - hs * 0.02, hz - hs * 0.96);
  g.add(nose);

  // Pointed ears
  for (const x of [-hs * 0.3, hs * 0.3]) {
    const ear = new THREE.Mesh(geo(0.04, 0.08, 0.04), mat(c));
    ear.position.set(x, hy + hs / 2 + 0.03, hz + hs * 0.1);
    g.add(ear);
  }

  // Collar detail
  const collar = new THREE.Mesh(geo(0.38, 0.04, 0.22), mat(0xcc3333));
  collar.position.set(0, lh + bh * 0.85, -bd * 0.25);
  g.add(collar);

  // Bushy tail (2-3 overlapping boxes)
  const t1 = new THREE.Mesh(geo(0.08, 0.06, 0.1), mat(c));
  t1.position.set(0, lh + bh * 0.7, bd / 2 + 0.04);
  t1.rotation.x = 0.5;
  g.add(t1);
  const t2 = new THREE.Mesh(geo(0.1, 0.08, 0.12), mat(c));
  t2.position.set(0, lh + bh * 0.6, bd / 2 + 0.12);
  t2.rotation.x = 0.7;
  g.add(t2);
  const t3 = new THREE.Mesh(geo(0.08, 0.06, 0.08), mat(darken(c, 0.9)));
  t3.position.set(0, lh + bh * 0.45, bd / 2 + 0.18);
  t3.rotation.x = 0.9;
  g.add(t3);

  // Eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.14, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.14, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  BEAR                                                              */
/* ------------------------------------------------------------------ */
export function buildBear(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x6b4226;
  const h = 1.4;
  const lh = h * 0.25;
  const bh = h * 0.35;
  const hs = h * 0.22;
  const bd = 0.8;

  // Massive body
  const body = new THREE.Mesh(geo(0.7, 0.5, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.2);
  const head = new THREE.Mesh(geo(hs * 1.3, hs, hs), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Light muzzle
  const muzzle = new THREE.Mesh(geo(hs * 0.5, hs * 0.35, hs * 0.3), mat(0xd4a574));
  muzzle.position.set(0, hy - hs * 0.15, hz - hs / 2 - 0.02);
  g.add(muzzle);

  // Nose
  const nose = new THREE.Mesh(geo(0.04, 0.03, 0.02), mat(0x111111));
  nose.position.set(0, hy - hs * 0.05, hz - hs / 2 - 0.1);
  g.add(nose);

  // Round ears
  for (const x of [-hs * 0.45, hs * 0.45]) {
    const ear = new THREE.Mesh(geo(0.08, 0.08, 0.06), mat(c));
    ear.position.set(x, hy + hs / 2 + 0.02, hz + 0.02);
    g.add(ear);
  }

  // Big cute eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Thick legs with dark claws
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.25, -bd * 0.35, 0.2);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.25, bd * 0.35, 0.2);
  // Claws
  const clawMat = mat(0x222222);
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const claw = new THREE.Mesh(geo(0.18, 0.03, 0.06), clawMat);
      claw.position.set(0, -lh + 0.01, -0.08);
      leg.add(claw);
    }
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  BEE                                                               */
/* ------------------------------------------------------------------ */
export function buildBee(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const yellow = 0xf5c542;
  const black = 0x222222;

  // Body with yellow/black stripes (3 alternating boxes)
  const stripes: Array<{ c: number; z: number }> = [
    { c: yellow, z: -0.06 },
    { c: black, z: 0 },
    { c: yellow, z: 0.06 },
  ];
  for (const stripe of stripes) {
    const s = new THREE.Mesh(geo(0.12, 0.1, 0.06), mat(stripe.c));
    s.position.set(0, 0.15, stripe.z);
    g.add(s);
  }

  // Name body group for reference
  const body = new THREE.Group();
  body.name = 'body';
  body.position.set(0, 0.15, 0);
  g.add(body);

  // Head
  const head = new THREE.Mesh(geo(0.1, 0.08, 0.08), mat(yellow));
  head.position.set(0, 0.17, -0.1);
  head.name = 'head';
  g.add(head);

  // Antennae (2 thin boxes from head top)
  for (const x of [-0.03, 0.03]) {
    const ant = new THREE.Mesh(geo(0.01, 0.06, 0.01), mat(0x111111));
    ant.position.set(x, 0.24, -0.1);
    ant.rotation.z = x < 0 ? 0.3 : -0.3;
    g.add(ant);
  }

  // Eyes
  for (const x of [-0.025, 0.025]) {
    const eye = new THREE.Mesh(geo(0.02, 0.02, 0.01), mat(0x111111));
    eye.position.set(x, 0.18, -0.15);
    g.add(eye);
  }

  // Transparent wings
  const wingMat = mat(0xccddff, true, 0.4);

  const wingL = new THREE.Group();
  wingL.name = 'wingL';
  wingL.position.set(-0.1, 0.22, 0);
  const wlm = new THREE.Mesh(geo(0.12, 0.02, 0.08), wingMat);
  wingL.add(wlm);
  g.add(wingL);

  const wingR = new THREE.Group();
  wingR.name = 'wingR';
  wingR.position.set(0.1, 0.22, 0);
  const wrm = new THREE.Mesh(geo(0.12, 0.02, 0.08), wingMat);
  wingR.add(wrm);
  g.add(wingR);

  // Stinger
  const stinger = new THREE.Mesh(geo(0.02, 0.02, 0.04), mat(0x111111));
  stinger.position.set(0, 0.13, 0.11);
  g.add(stinger);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  GOLEM                                                             */
/* ------------------------------------------------------------------ */
export function buildGolem(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x888888;
  const h = 2.2;
  const lh = h * 0.3;
  const bh = h * 0.32;
  const hs = 0.5;

  // Massive body
  const body = new THREE.Mesh(geo(0.8, 0.7, 0.5), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Moss patches on body
  const mossMat = mat(0x5a8a4a);
  const mossPatches = [
    { x: 0.2, y: lh + bh * 0.3, z: -0.26, w: 0.15, mh: 0.1, d: 0.01 },
    { x: -0.15, y: lh + bh * 0.6, z: 0.26, w: 0.12, mh: 0.08, d: 0.01 },
    { x: 0.3, y: lh + bh * 0.5, z: 0.1, w: 0.01, mh: 0.12, d: 0.1 },
    { x: -0.1, y: lh * 0.8, z: -0.05, w: 0.1, mh: 0.06, d: 0.01 },
  ];
  for (const mp of mossPatches) {
    const moss = new THREE.Mesh(geo(mp.w, mp.mh, mp.d), mossMat);
    moss.position.set(mp.x, mp.y, mp.z);
    g.add(moss);
  }

  // Stone texture patches (darker/lighter)
  const lightPatch = new THREE.Mesh(geo(0.2, 0.15, 0.01), mat(darken(c, 1.1)));
  lightPatch.position.set(-0.2, lh + bh * 0.4, -0.26);
  g.add(lightPatch);
  const darkPatch = new THREE.Mesh(geo(0.15, 0.1, 0.01), mat(darken(c, 0.8)));
  darkPatch.position.set(0.15, lh + bh * 0.7, 0.26);
  g.add(darkPatch);

  // Large head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, 0.45, 0.45), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Orange glowing eyes
  addEyes(g, hs, hy, -0.45 / 2, { glowColor: 0xff8800 });

  // Thick legs
  legs(g, c, lh, lh, 'legL', 'legR', 0.2, 0, 0.22);

  // Very thick long arms
  const ah = 0.8;
  const armMat = mat(darken(c, 0.8));
  const ag = geo(0.2, ah, 0.2);
  for (const [n, xo] of [
    ['armL', -0.55],
    ['armR', 0.55],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, lh + bh, 0);
    const ms = new THREE.Mesh(ag, armMat);
    ms.position.y = -ah / 2;
    pv.add(ms);
    g.add(pv);
  }

  // Moss on legs
  for (const name of ['legL', 'legR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const legMoss = new THREE.Mesh(geo(0.08, 0.06, 0.01), mossMat);
      legMoss.position.set(0.05, -lh * 0.3, -0.12);
      leg.add(legMoss);
    }
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SNAKE                                                             */
/* ------------------------------------------------------------------ */
export function buildSnake(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x4a8844;

  // Triangular-ish head (wider front)
  const head = new THREE.Mesh(geo(0.15, 0.1, 0.18), mat(c));
  head.position.set(0, 0.05, 0);
  head.name = 'head';
  g.add(head);

  // Yellow eyes
  addEyes(g, 0.15, 0.07, -0.1, { glowColor: 0xffcc44 });

  // Forked tongue: 2 thin red boxes protruding from front, angled apart
  const tongueMat = mat(0xcc0000);
  const tongueL = new THREE.Mesh(geo(0.01, 0.01, 0.06), tongueMat);
  tongueL.position.set(-0.015, 0.03, -0.12);
  tongueL.rotation.y = 0.15;
  g.add(tongueL);
  const tongueR = new THREE.Mesh(geo(0.01, 0.01, 0.06), tongueMat);
  tongueR.position.set(0.015, 0.03, -0.12);
  tongueR.rotation.y = -0.15;
  g.add(tongueR);

  // Store segment template in userData
  const segColor = darken(c, 0.9);
  const segGroup = new THREE.Group();
  const segBody = new THREE.Mesh(geo(0.12, 0.08, 0.12), mat(segColor));
  segGroup.add(segBody);
  // Yellow belly stripe on segment
  const bellyStripe = new THREE.Mesh(geo(0.06, 0.01, 0.1), mat(darken(0xffcc44, 0.9)));
  bellyStripe.position.y = -0.04;
  segGroup.add(bellyStripe);

  g.userData.segmentTemplate = segGroup;

  return fin(g);
}

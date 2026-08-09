/**
 * @file quadrupedMeshes.ts
 * @description Box-model mesh builders for the cow, pig, sheep and fox quadrupeds
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs } from './shared';

/* ------------------------------------------------------------------ */
/*  COW                                                               */
/* ------------------------------------------------------------------ */
export function buildCow(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x8b5e3c;
  const h = 1.2;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const bd = 0.7;

  // Body
  const body = new THREE.Mesh(geo(0.5, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // White patches
  const patchMat = mat(0xf5f0e0);
  const p1 = new THREE.Mesh(geo(0.25, 0.15, 0.01), patchMat);
  p1.position.set(0.1, lh + bh * 0.5, -bd / 2 - 0.005);
  g.add(p1);
  const p2 = new THREE.Mesh(geo(0.2, 0.12, 0.01), patchMat);
  p2.position.set(-0.08, lh + bh * 0.7, bd / 2 + 0.005);
  g.add(p2);
  const p3 = new THREE.Mesh(geo(0.01, 0.18, 0.2), patchMat);
  p3.position.set(0.255, lh + bh * 0.4, 0.1);
  g.add(p3);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.3);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Pink snout with nostrils
  const snout = new THREE.Mesh(geo(hs * 0.6, hs * 0.35, 0.06), mat(0xffb6c1));
  snout.position.set(0, hy - hs * 0.15, hz - hs / 2 - 0.02);
  g.add(snout);
  for (const x of [-0.03, 0.03]) {
    const nostril = new THREE.Mesh(geo(0.03, 0.02, 0.02), mat(0x222222));
    nostril.position.set(x, hy - hs * 0.15, hz - hs / 2 - 0.04);
    g.add(nostril);
  }

  // Horns
  const hornMat = mat(0xe8dcc8);
  for (const x of [-hs * 0.35, hs * 0.35]) {
    const horn = new THREE.Mesh(geo(0.04, 0.1, 0.04), hornMat);
    horn.position.set(x, hy + hs / 2 + 0.04, hz);
    horn.rotation.z = x < 0 ? 0.3 : -0.3;
    g.add(horn);
  }

  // Udder
  const udder = new THREE.Mesh(geo(0.15, 0.08, 0.12), mat(0xf0b0b0));
  udder.position.set(0, lh - 0.02, 0.1);
  g.add(udder);

  // Bell on neck
  const bell = new THREE.Mesh(geo(0.06, 0.06, 0.06), mat(0xffd700));
  bell.position.set(0, lh + bh * 0.1, hz + hs * 0.3);
  g.add(bell);

  // Tail with dark tuft
  const tail = new THREE.Mesh(geo(0.03, 0.15, 0.03), mat(c));
  tail.position.set(0, lh + bh * 0.7, bd / 2 + 0.02);
  tail.rotation.x = 0.4;
  g.add(tail);
  const tuft = new THREE.Mesh(geo(0.05, 0.05, 0.05), mat(darken(c, 0.5)));
  tuft.position.set(0, lh + bh * 0.55, bd / 2 + 0.08);
  g.add(tuft);

  // Big cute eyes with shine
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.18, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.18, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  PIG                                                               */
/* ------------------------------------------------------------------ */
export function buildPig(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xf0a0a0;
  const h = 0.8;
  const lh = h * 0.25;
  const bh = h * 0.35;
  const hs = h * 0.3;
  const bd = 0.5;

  // Rounder body
  const body = new THREE.Mesh(geo(0.5, 0.3, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.2);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Large pink snout
  const snout = new THREE.Mesh(geo(hs * 0.55, hs * 0.4, 0.06), mat(0xff9090));
  snout.position.set(0, hy - hs * 0.1, hz - hs / 2 - 0.02);
  g.add(snout);
  for (const x of [-0.025, 0.025]) {
    const nostril = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x884444));
    nostril.position.set(x, hy - hs * 0.1, hz - hs / 2 - 0.04);
    g.add(nostril);
  }

  // Small floppy ears
  for (const x of [-hs * 0.35, hs * 0.35]) {
    const ear = new THREE.Mesh(geo(0.06, 0.06, 0.03), mat(darken(c, 0.85)));
    ear.position.set(x, hy + hs * 0.35, hz + 0.02);
    ear.rotation.z = x < 0 ? 0.5 : -0.5;
    ear.rotation.x = 0.4;
    g.add(ear);
  }

  // Curly tail
  const tail = new THREE.Mesh(geo(0.04, 0.04, 0.04), mat(darken(c, 0.85)));
  tail.position.set(0, lh + bh * 0.7, bd / 2 + 0.03);
  tail.rotation.z = 0.7;
  g.add(tail);

  // Big cute eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.15, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.15, bd * 0.35);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SHEEP                                                             */
/* ------------------------------------------------------------------ */
export function buildSheep(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xfff5ee;
  const h = 1.0;
  const lh = h * 0.3;
  const bh = h * 0.35;
  const hs = h * 0.25;
  const bd = 0.6;

  // Main body
  const body = new THREE.Mesh(geo(0.5, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Volumetric wool (6 overlapping cubes)
  const woolOffsets = [
    { x: 0.15, y: 0.04, z: 0.1 },
    { x: -0.12, y: 0.06, z: -0.08 },
    { x: 0.08, y: -0.02, z: -0.15 },
    { x: -0.1, y: 0.05, z: 0.12 },
    { x: 0.0, y: 0.07, z: 0.0 },
    { x: -0.05, y: -0.03, z: 0.05 },
  ];
  for (const wo of woolOffsets) {
    const f = 0.93 + Math.abs(wo.x + wo.z) * 0.3;
    const wool = new THREE.Mesh(geo(0.18, 0.14, 0.18), mat(darken(c, Math.min(f, 1.0))));
    wool.position.set(wo.x, lh + bh / 2 + wo.y, wo.z);
    g.add(wool);
  }

  // Darker face
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.3);
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(0x8b7d6b));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // Small ears poking out
  for (const x of [-hs * 0.45, hs * 0.45]) {
    const ear = new THREE.Mesh(geo(0.06, 0.04, 0.04), mat(0x8b7d6b));
    ear.position.set(x, hy + hs * 0.2, hz);
    g.add(ear);
  }

  // Eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs with darker hoof tips
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.18, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.18, bd * 0.35);
  // Add hoof tips
  const hoofMat = mat(0x444444);
  for (const name of ['legFL', 'legFR', 'legBL', 'legBR']) {
    const leg = g.getObjectByName(name);
    if (leg) {
      const hoof = new THREE.Mesh(geo(0.16, 0.04, 0.16), hoofMat);
      hoof.position.y = -lh + 0.02;
      leg.add(hoof);
    }
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  FOX                                                               */
/* ------------------------------------------------------------------ */
export function buildFox(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xd4712a;
  const h = 0.6;
  const lh = h * 0.25;
  const bh = h * 0.3;
  const hs = h * 0.25;
  const bd = 0.5;

  // Slender body
  const body = new THREE.Mesh(geo(0.3, bh, bd), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // White belly
  const belly = new THREE.Mesh(geo(0.25, bh * 0.5, bd * 0.8), mat(0xfff5ee));
  belly.position.set(0, lh + bh * 0.3, 0);
  g.add(belly);

  // Head
  const hy = lh + bh + hs / 2;
  const hz = -(bd / 2 + hs * 0.2);
  const head = new THREE.Mesh(geo(hs, hs, hs * 1.2), mat(c));
  head.position.set(0, hy, hz);
  head.name = 'head';
  g.add(head);

  // White snout
  const snout = new THREE.Mesh(geo(hs * 0.4, hs * 0.3, hs * 0.4), mat(0xfff5ee));
  snout.position.set(0, hy - hs * 0.15, hz - hs * 0.6);
  g.add(snout);

  // Small nose
  const nose = new THREE.Mesh(geo(0.025, 0.02, 0.02), mat(0x111111));
  nose.position.set(0, hy - hs * 0.05, hz - hs * 0.82);
  g.add(nose);

  // Large pointed ears with white inner
  for (const x of [-hs * 0.3, hs * 0.3]) {
    const ear = new THREE.Mesh(geo(0.05, 0.08, 0.04), mat(c));
    ear.position.set(x, hy + hs / 2 + 0.03, hz + 0.02);
    g.add(ear);
    const earInner = new THREE.Mesh(geo(0.03, 0.05, 0.02), mat(0xfff5ee));
    earInner.position.set(x, hy + hs / 2 + 0.03, hz - 0.01);
    g.add(earInner);
  }

  // Bushy tail: 3 overlapping boxes getting larger, white tip
  const tailBase = new THREE.Mesh(geo(0.08, 0.08, 0.1), mat(c));
  tailBase.position.set(0, lh + bh * 0.6, bd / 2 + 0.05);
  tailBase.rotation.x = 0.3;
  g.add(tailBase);
  const tailMid = new THREE.Mesh(geo(0.1, 0.1, 0.12), mat(c));
  tailMid.position.set(0, lh + bh * 0.5, bd / 2 + 0.14);
  tailMid.rotation.x = 0.5;
  g.add(tailMid);
  const tailTip = new THREE.Mesh(geo(0.12, 0.12, 0.1), mat(0xfff5ee));
  tailTip.position.set(0, lh + bh * 0.35, bd / 2 + 0.22);
  tailTip.rotation.x = 0.6;
  g.add(tailTip);

  // Eyes
  addEyes(g, hs, hy, hz - hs / 2, { big: true });

  // Legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, bd * 0.35);

  return fin(g);
}

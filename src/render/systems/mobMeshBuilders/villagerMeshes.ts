/**
 * @file villagerMeshes.ts
 * @description Villager mesh with per-profession apron colors, plus the iron golem model
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs, arms } from './shared';

const SKIN = 0xc8956c;
const ROBE = 0x7a5230;
const APRON_COLORS: Record<number, number> = {
  0: 0x7a5230, // none – same as robe
  1: 0x4a8c3c, // farmer – green
  2: 0x6e6e6e, // blacksmith – gray
  3: 0xb03030, // butcher – red
  4: 0xe0e0e0, // librarian – white
  5: 0x4488cc, // fisherman – blue
  6: 0x884cc8, // cleric – purple
};

export function buildVillager(variant: number = 0): THREE.Group {
  const g = new THREE.Group();
  const h = 1.9;
  const lh = h * 0.35;
  const bh = h * 0.35;
  const hs = 0.5;

  // Body – brown robe
  const body = new THREE.Mesh(geo(0.45, bh, 0.25), mat(ROBE));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Apron overlay
  const apronColor = APRON_COLORS[variant] ?? ROBE;
  if (variant > 0) {
    const apron = new THREE.Mesh(geo(0.35, bh * 0.6, 0.01), mat(apronColor));
    apron.position.set(0, lh + bh * 0.35, -0.13);
    g.add(apron);
  }

  // Head – skin-colored
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, 0.48, 0.48), mat(SKIN));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Protruding nose
  const nose = new THREE.Mesh(geo(0.1, 0.18, 0.12), mat(darken(SKIN, 0.9)));
  nose.position.set(0, hy - 0.05, -0.3);
  g.add(nose);

  // Eyes
  addEyes(g, hs, hy + 0.04, -0.48 / 2);

  // Legs – darker robe
  legs(g, ROBE, lh, lh, 'legL', 'legR', 0.12, 0);

  // Arms – robe-colored
  const ah = bh * 0.85;
  arms(g, ROBE, ah, lh + bh);

  return fin(g);
}

export function buildIronGolem(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const bodyC = 0xaaaaaa;
  const limbC = 0x777777;
  const h = 2.7;
  const lh = h * 0.3;
  const bh = h * 0.35;

  // Large body
  const body = new THREE.Mesh(geo(1.0, bh, 0.7), mat(bodyC));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Head – small relative to body
  const hs = 0.5;
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, 0.45, 0.45), mat(bodyC));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Nose
  const nose = new THREE.Mesh(geo(0.12, 0.12, 0.1), mat(darken(bodyC, 0.8)));
  nose.position.set(0, hy - 0.05, -0.27);
  g.add(nose);

  // Eyes – dark red
  addEyes(g, hs, hy + 0.05, -0.45 / 2, { glowColor: 0x883333 });

  // Thick legs
  legs(g, limbC, lh, lh, 'legL', 'legR', 0.25, 0, 0.3);

  // Long arms
  const ah = bh * 1.1;
  const am = mat(darken(limbC, 0.85));
  const ag = geo(0.25, ah, 0.25);
  for (const [n, xo] of [
    ['armL', -0.63],
    ['armR', 0.63],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, lh + bh, 0);
    const ms = new THREE.Mesh(ag, am);
    ms.position.y = -ah / 2;
    pv.add(ms);
    g.add(pv);
  }

  return fin(g);
}

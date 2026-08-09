/**
 * @file hostileMeshes.ts
 * @description Box-model mesh builders for zombie, skeleton, creeper, spider, enderman, slime and ghost
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { darken, mat, geo, fin, addEyes, legs, arms } from './shared';

/* ------------------------------------------------------------------ */
/*  ZOMBIE                                                            */
/* ------------------------------------------------------------------ */
export function buildZombie(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x6fbf5e;
  const h = 1.8;
  const lh = h * 0.35;
  const bh = h * 0.35;
  const hs = 0.5;

  // Body (torn shirt effect)
  const body = new THREE.Mesh(geo(0.45, bh, 0.25), mat(0x5a9a4a));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);
  // Skin peek-through
  const peek = new THREE.Mesh(geo(0.2, 0.1, 0.01), mat(c));
  peek.position.set(0.08, lh + bh * 0.4, -0.13);
  g.add(peek);

  // Big head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, 0.48, 0.48), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Asymmetric derpy eyes with green glow
  addEyes(g, hs, hy, -0.48 / 2, { asymmetric: true, glowColor: 0x44ff44 });

  // Legs (dark pants)
  legs(g, 0x3b5998, lh, lh, 'legL', 'legR', 0.12, 0);

  // Arms extended forward
  const ah = bh * 0.85;
  arms(g, c, ah, lh + bh);
  // Rotate arms forward
  const armL = g.getObjectByName('armL');
  const armR = g.getObjectByName('armR');
  if (armL) armL.rotation.x = -1.2;
  if (armR) armR.rotation.x = -1.2;

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SKELETON                                                          */
/* ------------------------------------------------------------------ */
export function buildSkeleton(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xe0d8c0;
  const h = 1.8;
  const lh = h * 0.35;
  const bh = h * 0.35;
  const hs = h * 0.22;

  // Thin body
  const body = new THREE.Mesh(geo(0.35, 0.45, 0.18), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Rib bars
  const ribMat = mat(darken(c, 0.85));
  for (let i = 0; i < 3; i++) {
    const rib = new THREE.Mesh(geo(0.3, 0.03, 0.01), ribMat);
    rib.position.set(0, lh + bh * 0.3 + i * 0.1, -0.1);
    g.add(rib);
  }

  // Head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Dark eye sockets
  for (const x of [-hs * 0.2, hs * 0.2]) {
    const socket = new THREE.Mesh(geo(0.08, 0.08, 0.05), mat(0x222222));
    socket.position.set(x, hy, -hs / 2);
    g.add(socket);
  }

  // Jaw detail
  const jaw = new THREE.Mesh(geo(hs * 0.8, 0.04, hs * 0.6), mat(darken(c, 0.9)));
  jaw.position.set(0, hy - hs / 2 - 0.02, 0);
  g.add(jaw);

  // Bony thin limbs
  legs(g, c, lh, lh, 'legL', 'legR', 0.1, 0, 0.08);
  arms(g, c, bh * 0.85, lh + bh, 0.08);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  CREEPER                                                           */
/* ------------------------------------------------------------------ */
export function buildCreeper(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x3cb043;
  const h = 1.6;
  const lh = h * 0.2;
  const bh = h * 0.45;
  const hs = h * 0.25;

  // Body with slight bulge (wider midsection)
  const body = new THREE.Mesh(geo(0.35, bh, 0.25), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Wider midsection bulge
  const bulge = new THREE.Mesh(geo(0.4, bh * 0.3, 0.28), mat(c));
  bulge.position.y = lh + bh * 0.45;
  g.add(bulge);

  // Darker green mottling patches
  const patchMat = mat(darken(c, 0.85));
  const patches = [
    { x: 0.1, y: lh + bh * 0.6, z: -0.13, w: 0.1, ph: 0.08, d: 0.01 },
    { x: -0.08, y: lh + bh * 0.3, z: 0.13, w: 0.12, ph: 0.1, d: 0.01 },
    { x: 0.05, y: lh + bh * 0.8, z: 0.13, w: 0.08, ph: 0.06, d: 0.01 },
  ];
  for (const p of patches) {
    const patch = new THREE.Mesh(geo(p.w, p.ph, p.d), patchMat);
    patch.position.set(p.x, p.y, p.z);
    g.add(patch);
  }

  // Head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Sad face: dark green patches as mouth
  const sadMat = mat(darken(c, 0.5));
  const sad1 = new THREE.Mesh(geo(0.06, 0.04, 0.01), sadMat);
  sad1.position.set(-0.04, hy - hs * 0.25, -hs / 2 - 0.01);
  g.add(sad1);
  const sad2 = new THREE.Mesh(geo(0.06, 0.04, 0.01), sadMat);
  sad2.position.set(0.04, hy - hs * 0.25, -hs / 2 - 0.01);
  g.add(sad2);
  const sad3 = new THREE.Mesh(geo(0.04, 0.04, 0.01), sadMat);
  sad3.position.set(0, hy - hs * 0.32, -hs / 2 - 0.01);
  g.add(sad3);

  // Eyes
  addEyes(g, hs, hy, -hs / 2);

  // 4 stumpy legs
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -0.08);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, 0.08);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SPIDER                                                            */
/* ------------------------------------------------------------------ */
export function buildSpider(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x3d3d3d;
  const hs = 0.22;

  // Body
  const body = new THREE.Mesh(geo(0.8, 0.25, 0.6), mat(c));
  body.position.y = 0.25;
  body.name = 'body';
  g.add(body);

  // Abdomen (rounded, separate from head)
  const abdomen = new THREE.Mesh(geo(0.5, 0.3, 0.4), mat(darken(c, 0.9)));
  abdomen.position.set(0, 0.28, 0.25);
  g.add(abdomen);

  // Head
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, 0.3, -0.35);
  head.name = 'head';
  g.add(head);

  // Mandibles
  const mandMat = mat(darken(c, 0.6));
  for (const x of [-0.06, 0.06]) {
    const mand = new THREE.Mesh(geo(0.04, 0.06, 0.08), mandMat);
    mand.position.set(x, 0.22, -0.48);
    mand.rotation.x = 0.3;
    g.add(mand);
  }

  // 8 red spider eyes
  addEyes(g, hs, 0.32, -0.47, { spider: true });

  // 4 pairs of legs (wider spread, larger)
  legs(g, c, 0.15, 0.15, 'legFL', 'legFR', 0.45, -0.2, 0.18);
  legs(g, c, 0.15, 0.15, 'legBL', 'legBR', 0.45, 0.2, 0.18);
  legs(g, c, 0.15, 0.15, 'legML', 'legMR', 0.45, -0.05, 0.18);
  legs(g, c, 0.15, 0.15, 'legM2L', 'legM2R', 0.45, 0.08, 0.18);

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  ENDERMAN                                                          */
/* ------------------------------------------------------------------ */
export function buildEnderman(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x161616;
  const h = 2.9;
  const lh = h * 0.45;
  const bh = 0.8;
  const hs = 0.35;

  // Thin body
  const body = new THREE.Mesh(geo(0.3, bh, 0.2), mat(c));
  body.position.y = lh + bh / 2;
  body.name = 'body';
  g.add(body);

  // Small head
  const hy = lh + bh + hs / 2;
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  head.position.set(0, hy, 0);
  head.name = 'head';
  g.add(head);

  // Purple glowing eyes
  addEyes(g, hs, hy, -hs / 2, { glowColor: 0xaa00ff });

  // Long thin legs
  legs(g, c, lh, lh, 'legL', 'legR', 0.1, 0, 0.08);

  // Very long thin arms (positioned lower)
  const ah = 0.9;
  const armMat = mat(darken(c, 0.8));
  const ag = geo(0.08, ah, 0.08);
  for (const [n, xo] of [
    ['armL', -0.25],
    ['armR', 0.25],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, lh + bh * 0.7, 0);
    const ms = new THREE.Mesh(ag, armMat);
    ms.position.y = -ah / 2;
    pv.add(ms);
    g.add(pv);
  }

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  SLIME                                                             */
/* ------------------------------------------------------------------ */
export function buildSlime(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x5cbf2a;

  // Main translucent body
  const body = new THREE.Mesh(geo(0.7, 0.7, 0.7), mat(c, true, 0.6));
  body.position.y = 0.35;
  body.name = 'body';
  body.renderOrder = 1;
  g.add(body);

  // Inner face
  const face = new THREE.Mesh(geo(0.5, 0.3, 0.1), mat(0x3a8f1a, true, 0.8));
  face.position.set(0, 0.3, -0.25);
  face.renderOrder = 1;
  g.add(face);

  // Eyes (dark squares)
  for (const x of [-0.1, 0.1]) {
    const eye = new THREE.Mesh(geo(0.08, 0.08, 0.05), mat(0x111111));
    eye.position.set(x, 0.38, -0.33);
    eye.renderOrder = 1;
    g.add(eye);
  }

  // Wide mouth
  const mouth = new THREE.Mesh(geo(0.2, 0.04, 0.05), mat(0x111111));
  mouth.position.set(0, 0.22, -0.33);
  mouth.renderOrder = 1;
  g.add(mouth);

  // Head group for animation
  const head = new THREE.Group();
  head.name = 'head';
  head.position.set(0, 0.35, 0);
  g.add(head);

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 1;
  });

  return fin(g);
}

/* ------------------------------------------------------------------ */
/*  GHOST                                                             */
/* ------------------------------------------------------------------ */
export function buildGhost(_variant?: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0xf0f0ff;
  const h = 1.5;
  const bh = h * 0.35;
  const hs = h * 0.25;

  // Translucent body (upper torso)
  const body = new THREE.Mesh(geo(0.4, bh, 0.25), mat(c, true, 0.5));
  body.position.y = h * 0.45;
  body.name = 'body';
  body.renderOrder = 1;
  g.add(body);

  // Head
  const hy = h * 0.45 + bh / 2 + hs / 2;
  const head = new THREE.Mesh(geo(hs, hs, hs), mat(c, true, 0.5));
  head.position.set(0, hy, 0);
  head.name = 'head';
  head.renderOrder = 1;
  g.add(head);

  // Blue glowing eyes
  addEyes(g, hs, hy, -hs / 2, { glowColor: 0x6688ff });

  // Veil trail (3-4 tapering boxes going down)
  const veilParts = [
    { w: 0.38, vh: 0.15, o: 0.6 },
    { w: 0.3, vh: 0.12, o: 0.5 },
    { w: 0.22, vh: 0.1, o: 0.35 },
    { w: 0.14, vh: 0.08, o: 0.2 },
  ];
  let veilY = h * 0.45 - bh / 2;
  for (const vp of veilParts) {
    const veil = new THREE.Mesh(geo(vp.w, vp.vh, 0.2), mat(c, true, vp.o));
    veil.position.set(0, veilY - vp.vh / 2, 0);
    veil.renderOrder = 1;
    g.add(veil);
    veilY -= vp.vh;
  }

  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.renderOrder = 1;
  });

  return fin(g);
}

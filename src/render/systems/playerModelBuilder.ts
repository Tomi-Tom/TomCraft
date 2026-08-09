/**
 * @file playerModelBuilder.ts
 * @description Box player model with named limb pivots and a sine-driven walk-cycle animator
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const SKIN = 0xc8a882,
  SHIRT = 0x3cb0c8,
  PANTS = 0x2b2b7f;

function mat(c: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: c });
}
function geo(w: number, h: number, d: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(w, h, d);
}
function fin(g: THREE.Group): THREE.Group {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

function addLimbs(
  g: THREE.Group,
  names: [string, number][],
  h: number,
  baseY: number,
  material: THREE.MeshLambertMaterial,
): void {
  const lg = geo(0.15, h, 0.15);
  for (const [n, xo] of names) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, baseY, 0);
    const ms = new THREE.Mesh(lg, material);
    ms.position.y = -h / 2;
    pv.add(ms);
    g.add(pv);
  }
}

function addFace(g: THREE.Group, headY: number, headS: number): void {
  const eyeM = mat(0x111111);
  for (const x of [-0.08, 0.08]) {
    const e = new THREE.Mesh(geo(0.06, 0.06, 0.02), eyeM);
    e.position.set(x, headY + 0.02, -headS / 2 - 0.01);
    g.add(e);
  }
  const mouth = new THREE.Mesh(geo(0.1, 0.02, 0.02), mat(0x553333));
  mouth.position.set(0, headY - 0.08, -headS / 2 - 0.01);
  g.add(mouth);
}

export function buildPlayerModel(): THREE.Group {
  const g = new THREE.Group();
  const legH = 0.55,
    bodyH = 0.55,
    headS = 0.4;
  const body = new THREE.Mesh(geo(0.4, bodyH, 0.25), mat(SHIRT));
  body.position.y = legH + bodyH / 2;
  body.name = 'body';
  g.add(body);
  const headY = legH + bodyH + headS / 2;
  const head = new THREE.Mesh(geo(headS, headS, headS), mat(SKIN));
  head.position.set(0, headY, 0);
  head.name = 'head';
  g.add(head);
  addFace(g, headY, headS);
  addLimbs(
    g,
    [
      ['armL', -0.275],
      ['armR', 0.275],
    ],
    0.55,
    legH + bodyH,
    mat(SHIRT),
  );
  addLimbs(
    g,
    [
      ['legL', -0.1],
      ['legR', 0.1],
    ],
    legH,
    legH,
    mat(PANTS),
  );
  return fin(g);
}

export function animatePlayerModel(group: THREE.Group, speed: number, dt: number): void {
  if (speed < 0.1) {
    group.userData.walkPhase = 0;
    for (const n of ['armL', 'armR', 'legL', 'legR']) {
      const p = group.getObjectByName(n);
      if (p) p.rotation.x = 0;
    }
    return;
  }
  const phase = ((group.userData.walkPhase ?? 0) + dt * speed * 8) % (Math.PI * 2);
  group.userData.walkPhase = phase;
  const s = Math.sin(phase) * 0.6;
  const set = (n: string, v: number): void => {
    const o = group.getObjectByName(n);
    if (o) o.rotation.x = v;
  };
  set('armL', s);
  set('armR', -s);
  set('legL', -s);
  set('legR', s);
}

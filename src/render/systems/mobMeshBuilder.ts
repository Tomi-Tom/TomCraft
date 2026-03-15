import * as THREE from 'three';
import type { MobType } from '../../gameplay/components/mobTag';

export const MOB_COLORS: Record<MobType, number> = {
  zombie: 0x7aad6b,
  creeper: 0x3cb043,
  skeleton: 0xe0d8c0,
  spider: 0x3d3d3d,
  cow: 0x6b4226,
  pig: 0xf0a0a0,
  sheep: 0xeeeedd,
  chicken: 0xf5f5f5,
  rabbit: 0xc9a96e,
  fox: 0xd4712a,
  wolf: 0x8e8e8e,
  bear: 0x6b4226,
};
export const MOB_HEIGHT: Record<MobType, number> = {
  zombie: 1.8,
  creeper: 1.6,
  skeleton: 1.8,
  spider: 0.5,
  cow: 1.2,
  pig: 0.8,
  sheep: 1.0,
  chicken: 0.6,
  rabbit: 0.35,
  fox: 0.6,
  wolf: 0.8,
  bear: 1.4,
};
const QUADRUPEDS = new Set<MobType>([
  'cow',
  'pig',
  'sheep',
  'wolf',
  'fox',
  'bear',
  'spider',
  'creeper',
]);
const HUMANOIDS = new Set<MobType>(['zombie', 'skeleton']);

export function isQuadruped(t: MobType): boolean {
  return QUADRUPEDS.has(t);
}
export function isHumanoid(t: MobType): boolean {
  return HUMANOIDS.has(t);
}

function darken(c: number, f: number): number {
  return (
    (Math.floor(((c >> 16) & 0xff) * f) << 16) |
    (Math.floor(((c >> 8) & 0xff) * f) << 8) |
    Math.floor((c & 0xff) * f)
  );
}
function mat(c: number): THREE.MeshLambertMaterial {
  return new THREE.MeshLambertMaterial({ color: c });
}
function geo(w: number, h: number, d: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(w, h, d);
}

function addEyes(g: THREE.Group, hs: number, y: number, z: number, spider = false): void {
  if (spider) {
    const eg = geo(0.04, 0.04, 0.02),
      rm = mat(0xff0000);
    for (const r of [0.04, -0.02])
      for (const c of [-0.06, -0.02, 0.02, 0.06]) {
        if (Math.abs(r) < 0.03 && Math.abs(c) > 0.05) continue;
        const e = new THREE.Mesh(eg, rm);
        e.position.set(c, y + r, z - 0.01);
        g.add(e);
      }
    return;
  }
  const s = hs * 0.2;
  const wm = mat(0xffffff),
    bm = mat(0x111111);
  for (const x of [-hs * 0.2, hs * 0.2]) {
    const e = new THREE.Mesh(geo(s, s, s * 0.5), wm);
    e.position.set(x, y, z);
    g.add(e);
    const p = new THREE.Mesh(geo(s * 0.5, s * 0.5, s * 0.2), bm);
    p.position.set(x, y, z - s * 0.2);
    g.add(p);
  }
}

function legs(
  g: THREE.Group,
  c: number,
  lh: number,
  by: number,
  nL: string,
  nR: string,
  xs: number,
  zo: number,
): void {
  const lm = mat(darken(c, 0.7)),
    lg = geo(0.15, lh, 0.15);
  for (const [n, xo] of [
    [nL, -xs],
    [nR, xs],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, by, zo);
    const ms = new THREE.Mesh(lg, lm);
    ms.position.y = -lh / 2;
    pv.add(ms);
    g.add(pv);
  }
}

function arms(g: THREE.Group, c: number, ah: number, by: number): void {
  const am = mat(darken(c, 0.8)),
    ag = geo(0.12, ah, 0.12);
  for (const [n, xo] of [
    ['armL', -0.36],
    ['armR', 0.36],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xo, by, 0);
    const ms = new THREE.Mesh(ag, am);
    ms.position.y = -ah / 2;
    pv.add(ms);
    g.add(pv);
  }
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

export function buildMobMesh(mt: MobType): THREE.Group {
  if (mt === 'spider') return buildSpider();
  if (mt === 'chicken') return buildChicken();
  if (mt === 'creeper') return buildCreeper();
  if (mt === 'rabbit') return buildRabbit();
  if (HUMANOIDS.has(mt)) return buildHumanoid(mt);
  return buildQuadruped(mt);
}

function buildQuadruped(mt: MobType): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS[mt],
    h = MOB_HEIGHT[mt];
  const lh = h * 0.3,
    bh = h * 0.35,
    hs = h * 0.25,
    bd = 0.7;
  const b = new THREE.Mesh(geo(0.5, bh, bd), mat(c));
  b.position.y = lh + bh / 2;
  b.name = 'body';
  g.add(b);
  const hy = lh + bh + hs / 2,
    hz = -(bd / 2 + hs * 0.3);
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, hy, hz);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, hy, hz - hs / 2);
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.18, -bd * 0.35);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.18, bd * 0.35);
  return fin(g);
}

function buildHumanoid(mt: MobType): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS[mt],
    h = MOB_HEIGHT[mt];
  const lh = h * 0.35,
    bh = h * 0.35,
    hs = h * 0.22;
  const b = new THREE.Mesh(geo(0.45, bh, 0.25), mat(c));
  b.position.y = lh + bh / 2;
  b.name = 'body';
  g.add(b);
  const hy = lh + bh + hs / 2;
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, hy, 0);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, hy, -hs / 2);
  legs(g, c, lh, lh, 'legL', 'legR', 0.12, 0);
  arms(g, c, bh * 0.85, lh + bh);
  return fin(g);
}

function buildCreeper(): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS.creeper,
    h = MOB_HEIGHT.creeper;
  const lh = h * 0.2,
    bh = h * 0.45,
    hs = h * 0.25;
  const b = new THREE.Mesh(geo(0.35, bh, 0.25), mat(c));
  b.position.y = lh + bh / 2;
  b.name = 'body';
  g.add(b);
  const hy = lh + bh + hs / 2;
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, hy, 0);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, hy, -hs / 2);
  legs(g, c, lh, lh, 'legFL', 'legFR', 0.12, -0.08);
  legs(g, c, lh, lh, 'legBL', 'legBR', 0.12, 0.08);
  return fin(g);
}

function buildSpider(): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS.spider,
    hs = 0.22;
  const b = new THREE.Mesh(geo(0.8, 0.25, 0.6), mat(c));
  b.position.y = 0.25;
  b.name = 'body';
  g.add(b);
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, 0.3, -0.35);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, 0.32, -0.47, true);
  legs(g, c, 0.15, 0.15, 'legFL', 'legFR', 0.4, -0.2);
  legs(g, c, 0.15, 0.15, 'legBL', 'legBR', 0.4, 0.2);
  return fin(g);
}

function buildChicken(): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS.chicken,
    h = MOB_HEIGHT.chicken;
  const lh = h * 0.3,
    bh = h * 0.35,
    hs = h * 0.25,
    hy = lh + bh + hs / 2;
  const b = new THREE.Mesh(geo(0.3, bh, 0.3), mat(c));
  b.position.y = lh + bh / 2;
  b.name = 'body';
  g.add(b);
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, hy, -0.08);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, hy, -0.08 - hs / 2);
  const bk = new THREE.Mesh(geo(0.06, 0.04, 0.06), mat(0xf5a623));
  bk.position.set(0, hy - hs * 0.15, -0.08 - hs * 0.65);
  g.add(bk);
  legs(g, 0xf5a623, lh, lh, 'legL', 'legR', 0.08, 0);
  return fin(g);
}

function buildRabbit(): THREE.Group {
  const g = new THREE.Group(),
    c = MOB_COLORS.rabbit,
    h = MOB_HEIGHT.rabbit;
  const lh = h * 0.25,
    bh = h * 0.35,
    hs = h * 0.3,
    hy = lh + bh + hs / 2;
  const b = new THREE.Mesh(geo(0.2, bh, 0.2), mat(c));
  b.position.y = lh + bh / 2;
  b.name = 'body';
  g.add(b);
  const hd = new THREE.Mesh(geo(hs, hs, hs), mat(c));
  hd.position.set(0, hy, 0);
  hd.name = 'head';
  g.add(hd);
  addEyes(g, hs, hy, -hs / 2);
  const eg = geo(0.03, 0.1, 0.03),
    em = mat(c);
  for (const x of [-0.04, 0.04]) {
    const e = new THREE.Mesh(eg, em);
    e.position.set(x, hy + hs / 2 + 0.05, 0);
    g.add(e);
  }
  legs(g, c, lh, lh, 'legL', 'legR', 0.06, 0);
  return fin(g);
}

/**
 * @file shared.ts
 * @description Shared mob mesh primitives: color shading, box and material factories, eyes, named limb pivots
 * @author Tomi-Tom
 */

import * as THREE from 'three';

/** Darken (or brighten if f>1) a hex color by factor */
export function darken(c: number, f: number): number {
  const r = Math.min(255, Math.floor(((c >> 16) & 0xff) * f));
  const g = Math.min(255, Math.floor(((c >> 8) & 0xff) * f));
  const b = Math.min(255, Math.floor((c & 0xff) * f));
  return (r << 16) | (g << 8) | b;
}

/**
 * Caches of mob primitives.
 *
 * Every mob model is built from a few dozen boxes, and a world holds up to
 * MAX_MOBS of them, so building one geometry and one material per part meant
 * thousands of GPU resources describing a handful of distinct shapes and
 * colors. Both are now shared across mobs.
 *
 * Anything handed out from here is tagged `userData.shared`, which is the
 * contract for two callers: `disposeGroup` must not free it, and any code
 * that wants to mutate a material (hurt flash, death fade) must take its own
 * copy first — see `ownMaterial` in mobRenderSystem.
 */
const geoCache = new Map<string, THREE.BoxGeometry>();
const matCache = new Map<string, THREE.MeshLambertMaterial>();

/** True when a geometry/material is owned by the shared caches. */
export function isShared(resource: THREE.Material | THREE.BufferGeometry): boolean {
  return resource.userData.shared === true;
}

/** Get the shared MeshLambertMaterial for these settings, optionally transparent. */
export function mat(c: number, transparent?: boolean, opacity?: number): THREE.MeshLambertMaterial {
  const key = `${c}|${transparent ? 1 : 0}|${opacity ?? ''}`;
  let m = matCache.get(key);
  if (m === undefined) {
    m = new THREE.MeshLambertMaterial({ color: c });
    if (transparent) {
      m.transparent = true;
      m.opacity = opacity ?? 0.5;
    }
    m.userData.shared = true;
    matCache.set(key, m);
  }
  return m;
}

/** Get the shared BoxGeometry for these dimensions. */
export function geo(w: number, h: number, d: number): THREE.BoxGeometry {
  const key = `${w},${h},${d}`;
  let g = geoCache.get(key);
  if (g === undefined) {
    g = new THREE.BoxGeometry(w, h, d);
    g.userData.shared = true;
    geoCache.set(key, g);
  }
  return g;
}

/** Free every cached primitive. Call when tearing a world down. */
export function disposeSharedMobPrimitives(): void {
  for (const g of geoCache.values()) g.dispose();
  for (const m of matCache.values()) m.dispose();
  geoCache.clear();
  matCache.clear();
}

/** Finalize group: set castShadow/receiveShadow on all meshes */
export function fin(g: THREE.Group): THREE.Group {
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return g;
}

interface EyeOptions {
  spider?: boolean;
  big?: boolean;
  asymmetric?: boolean;
  glowColor?: number;
  halfClosed?: boolean;
}

/**
 * Add eyes to a group.
 */
export function addEyes(
  g: THREE.Group,
  hs: number,
  y: number,
  z: number,
  opts: EyeOptions = {},
): void {
  if (opts.spider) {
    const eg = geo(0.04, 0.04, 0.02);
    const rm = mat(0xff0000);
    const rows = [0.04, -0.02];
    const cols = [-0.06, -0.02, 0.02, 0.06];
    for (const r of rows) {
      for (const c of cols) {
        if (Math.abs(r) < 0.03 && Math.abs(c) > 0.05) continue;
        const e = new THREE.Mesh(eg, rm);
        e.position.set(c, y + r, z - 0.01);
        g.add(e);
      }
    }
    return;
  }

  const scale = opts.big ? 1.4 : 1.0;
  const s = hs * 0.2 * scale;
  const eyeH = opts.halfClosed ? s * 0.5 : s;
  const pupilColor = opts.glowColor ?? 0x111111;
  const wm = mat(0xffffff);
  const pm = mat(pupilColor);

  for (const side of [-1, 1]) {
    const xOff = hs * 0.2 * side;
    const sizeX = side === 1 && opts.asymmetric ? s * 0.85 : s;
    const sizeY = side === 1 && opts.asymmetric ? eyeH * 0.85 : eyeH;

    const sclera = new THREE.Mesh(geo(sizeX, sizeY, s * 0.5), wm);
    sclera.position.set(xOff, y, z);
    g.add(sclera);

    const pupilSX = sizeX * 0.5;
    const pupilSY = sizeY * 0.5;
    const pupil = new THREE.Mesh(geo(pupilSX, pupilSY, s * 0.2), pm);
    pupil.position.set(xOff, y, z - s * 0.2);
    g.add(pupil);

    if (opts.big) {
      const shine = new THREE.Mesh(geo(sizeX * 0.2, sizeY * 0.2, s * 0.1), mat(0xffffff));
      shine.position.set(xOff + sizeX * 0.15, y + sizeY * 0.15, z - s * 0.3);
      g.add(shine);
    }
  }
}

/**
 * Add a pair of legs as named groups for animation.
 */
export function legs(
  g: THREE.Group,
  c: number,
  lh: number,
  by: number,
  nL: string,
  nR: string,
  xs: number,
  zo: number,
  legWidth?: number,
): void {
  const w = legWidth ?? 0.15;
  const lm = mat(darken(c, 0.7));
  const lg = geo(w, lh, w);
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

/**
 * Add a pair of arms as named groups for animation.
 *
 * `armOffset` is the shoulder's distance from the centreline. It defaults to
 * the 0.36 the first humanoids were authored against, which only reads as a
 * shoulder on a torso about 0.45 wide; a narrower or wider torso needs its own
 * value or the arms float away from the body.
 */
export function arms(
  g: THREE.Group,
  c: number,
  ah: number,
  by: number,
  armWidth?: number,
  armOffset?: number,
): void {
  const w = armWidth ?? 0.12;
  const xs = armOffset ?? 0.36;
  const am = mat(darken(c, 0.8));
  const ag = geo(w, ah, w);
  for (const [n, side] of [
    ['armL', -1],
    ['armR', 1],
  ] as const) {
    const pv = new THREE.Group();
    pv.name = n;
    pv.position.set(xs * side, by, 0);
    const ms = new THREE.Mesh(ag, am);
    ms.position.y = -ah / 2;
    pv.add(ms);
    g.add(pv);
  }
}

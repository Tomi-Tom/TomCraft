/**
 * @file blockShapeGen.ts
 * @description Hash-driven procedural Three.js mesh generator for the menu's animated block preview
 * @author Tomi-Tom
 */

import * as THREE from 'three';

/** Extract a pseudo-random float [0,1] from hash bits. */
function hf(hash: number, shift: number, bits: number): number {
  return ((hash >>> shift) & ((1 << bits) - 1)) / ((1 << bits) - 1);
}

export function hashSeed(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = ((h << 5) - h + seed.charCodeAt(i)) | 0;
  return h >>> 0;
}

function applyHashColor(hash: number, mat: THREE.MeshStandardMaterial): void {
  const hue = hf(hash, 0, 8);
  const sat = 0.4 + hf(hash, 8, 4) * 0.4;
  mat.color.setHSL(0.08 + hue * 0.12, sat, 0.45);
  mat.emissive.setHSL(0.08 + hue * 0.12, sat * 0.8, 0.2);
  mat.metalness = 0.2 + hf(hash, 12, 4) * 0.4;
  mat.roughness = 0.3 + hf(hash, 16, 4) * 0.5;
}

function buildCoreShape(hash: number, mat: THREE.Material): THREE.Mesh {
  const v = hash & 0x7;
  const g: (() => THREE.BufferGeometry)[] = [
    () => new THREE.BoxGeometry(1.8, 1.8, 1.8),
    () => new THREE.BoxGeometry(1, 3, 1),
    () => new THREE.BoxGeometry(3, 0.6, 3),
    () => new THREE.BoxGeometry(1.4, 2.4, 1.4),
    () => new THREE.OctahedronGeometry(1.4, 0),
    () => new THREE.BoxGeometry(2.2, 1.2, 2.2),
    () => new THREE.DodecahedronGeometry(1.3, 0),
    () => new THREE.BoxGeometry(0.8, 3.2, 0.8),
  ];
  return new THREE.Mesh(g[v](), mat);
}

function addExcroissances(group: THREE.Group, hash: number, mat: THREE.Material): void {
  const count = 1 + ((hash >>> 3) & 0x3);
  for (let i = 0; i < count; i++) {
    const bits = (hash >>> (5 + i * 7)) & 0x7f;
    const sx = 0.3 + ((bits & 0x7) / 7) * 0.8;
    const sy = 0.3 + (((bits >>> 3) & 0x3) / 3) * 1.2;
    const sz = 0.3 + (((bits >>> 5) & 0x3) / 3) * 0.8;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
    const angle = (i / count) * Math.PI * 2 + hf(hash, 20 + i, 4) * 1.5;
    const dist = 0.8 + hf(hash, 24 + i, 3) * 0.6;
    m.position.set(
      Math.cos(angle) * dist,
      (hf(hash, 27 + i * 2, 4) - 0.5) * 1.6,
      Math.sin(angle) * dist,
    );
    m.rotation.set(hf(hash, i * 3, 4) * 2, hf(hash, i * 5, 4) * 2, 0);
    group.add(m);
  }
}

function addSatellites(group: THREE.Group, hash: number, mat: THREE.Material): void {
  const count = (hash >>> 10) & 0x3;
  for (let i = 0; i < count; i++) {
    const size = 0.2 + hf(hash, 14 + i * 3, 4) * 0.4;
    const geos = [
      () => new THREE.BoxGeometry(size, size, size),
      () => new THREE.OctahedronGeometry(size * 0.7, 0),
      () => new THREE.TetrahedronGeometry(size * 0.8, 0),
    ];
    const m = new THREE.Mesh(geos[i % 3](), mat);
    const angle = (i / Math.max(count, 1)) * Math.PI * 2 + hf(hash, 18 + i, 5);
    const dist = 1.8 + hf(hash, 22 + i, 3) * 1.2;
    m.position.set(
      Math.cos(angle) * dist,
      (hf(hash, 25 + i * 2, 4) - 0.5) * 2,
      Math.sin(angle) * dist,
    );
    m.rotation.set(hash * i * 0.1, hash * i * 0.2, 0);
    group.add(m);
  }
}

export function createBlockContent(hash: number, mat: THREE.MeshStandardMaterial): THREE.Object3D {
  applyHashColor(hash, mat);
  const g = new THREE.Group();
  g.add(buildCoreShape(hash, mat));
  addExcroissances(g, hash, mat);
  addSatellites(g, hash, mat);
  return g;
}

export function disposeBlockContent(obj: THREE.Object3D): void {
  obj.traverse((c) => {
    if (c instanceof THREE.Mesh) c.geometry.dispose();
  });
}

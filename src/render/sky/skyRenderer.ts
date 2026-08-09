/**
 * @file skyRenderer.ts
 * @description Sky objects: orbiting sun and moon, twinkling star field, drifting cloud sprites, shooting stars
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { getSkyColor, getCloudTint, getCloudOpacity, getStarOpacity } from './skyColors';
import { createShootingStarGroup, updateShootingStars } from './shootingStars';

export interface CloudEntry {
  sprite: THREE.Sprite;
  angle: number;
  speed: number;
  dist: number;
  y: number;
}

export interface SkyState {
  sunMesh: THREE.Mesh;
  moonMesh: THREE.Mesh;
  stars: THREE.Points;
  clouds: CloudEntry[];
  shootingStars: THREE.Group;
}

export function createSkyObjects(skyScene: THREE.Scene): SkyState {
  return {
    sunMesh: createCelestial(skyScene, 12, 12, 8, 0xffffa0),
    moonMesh: createCelestial(skyScene, 8, 10, 7, 0xddeeff),
    stars: createStars(skyScene),
    clouds: createClouds(skyScene),
    shootingStars: createShootingStarGroup(skyScene),
  };
}

function createCelestial(
  scene: THREE.Scene,
  r: number,
  ws: number,
  hs: number,
  color: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, ws, hs),
    new THREE.MeshBasicMaterial({ color, depthWrite: false, depthTest: false }),
  );
  scene.add(mesh);
  return mesh;
}

function starRng(seed: number): number {
  let h = (seed * 0x45d9f3b + 0x9e3779b9) | 0;
  h = ((h >> 16) ^ h) * 0x45d9f3b;
  return (((h >> 16) ^ h) & 0x7fffffff) / 0x7fffffff;
}

function createStars(scene: THREE.Scene): THREE.Points {
  const N = 3000,
    R = 480;
  const pos = new Float32Array(N * 3);
  const sizes = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    // Random spherical distribution (not Fibonacci)
    const u = starRng(i * 7 + 1) * 2 - 1; // cos(phi) in [-1,1]
    const theta = starRng(i * 13 + 3) * Math.PI * 2;
    const sinPhi = Math.sqrt(1 - u * u);
    pos[i * 3] = R * sinPhi * Math.cos(theta);
    pos[i * 3 + 1] = R * u; // only upper hemisphere visible anyway
    pos[i * 3 + 2] = R * sinPhi * Math.sin(theta);
    // Varied sizes: mostly small, some bright
    sizes[i] = 1.0 + starRng(i * 31 + 7) * 2.0 + (starRng(i * 53 + 11) > 0.92 ? 2.5 : 0);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const mat = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 2.0,
    sizeAttenuation: false,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return pts;
}

const CLOUD_CFGS: [number, number, number, number, number][] = [
  [0.0, 0.0028, 340, 72, 180],
  [0.55, 0.0022, 310, 95, 150],
  [1.2, 0.0035, 360, 80, 200],
  [1.8, 0.0018, 290, 110, 140],
  [2.4, 0.003, 380, 65, 170],
  [2.95, 0.0025, 320, 88, 160],
  [3.6, 0.0032, 350, 100, 190],
  [4.1, 0.002, 300, 75, 145],
  [4.7, 0.0027, 370, 90, 175],
  [5.3, 0.0038, 280, 120, 130],
  [0.9, 0.0015, 400, 55, 220],
  [2.1, 0.0033, 330, 85, 155],
  [3.3, 0.0022, 360, 105, 165],
  [4.9, 0.0029, 310, 70, 140],
];

function createClouds(scene: THREE.Scene): CloudEntry[] {
  const tex = buildCloudTexture();
  const entries: CloudEntry[] = [];
  for (const [angle, speed, dist, y, scaleW] of CLOUD_CFGS) {
    const sprite = buildCloudSprite(tex, angle, dist, y, scaleW);
    scene.add(sprite);
    entries.push({ sprite, angle, speed, dist, y });
  }
  return entries;
}

function buildCloudSprite(
  tex: THREE.CanvasTexture,
  angle: number,
  dist: number,
  y: number,
  scaleW: number,
): THREE.Sprite {
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity: 0.75,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(scaleW, scaleW * 0.36, 1);
  sprite.position.set(Math.cos(angle) * dist, y, Math.sin(angle) * dist);
  return sprite;
}

function buildCloudTexture(): THREE.CanvasTexture {
  const S = 256;
  const cvs = document.createElement('canvas');
  cvs.width = cvs.height = S;
  const ctx = cvs.getContext('2d');
  if (!ctx) return new THREE.CanvasTexture(cvs);
  const puffs: [number, number, number][] = [
    [128, 150, 92],
    [78, 145, 62],
    [182, 143, 66],
    [128, 106, 55],
    [90, 122, 46],
    [170, 120, 46],
    [50, 158, 38],
    [210, 155, 38],
  ];
  for (const [cx, cy, r] of puffs) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, 'rgba(255,255,255,0.90)');
    g.addColorStop(0.55, 'rgba(255,255,255,0.50)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }
  return new THREE.CanvasTexture(cvs);
}

export function updateSky(sky: SkyState, daylight: number, time: number, dt: number): void {
  const angle = time * Math.PI * 2;
  const ORBIT = 400;
  const ox = Math.sin(angle) * ORBIT;
  const oy = Math.cos(angle) * ORBIT;
  sky.sunMesh.position.set(ox * 0.4, oy, ox * 0.9);
  sky.moonMesh.position.set(-ox * 0.4, -oy, -ox * 0.9);
  const sdy = Math.cos(angle);
  sky.sunMesh.visible = sdy > -0.12;
  sky.moonMesh.visible = sdy < 0.12;
  const sunMat = sky.sunMesh.material as THREE.MeshBasicMaterial;
  const h = Math.max(0, 1 - Math.abs(sdy) * 2.5);
  sunMat.color.setRGB(1, 0.9 + h * 0.1 - h * 0.35, 0.6 - h * 0.5);
  const moonMat = sky.moonMesh.material as THREE.MeshBasicMaterial;
  moonMat.color.setRGB(0.84 + daylight * 0.16, 0.9 + daylight * 0.1, 1);
  const starMat = sky.stars.material as THREE.PointsMaterial;
  const baseStarOpacity = getStarOpacity(daylight);
  // Per-star twinkle via subtle global oscillation at varying frequencies
  const twinkle =
    baseStarOpacity > 0 ? Math.sin(time * 8.3) * 0.06 + Math.sin(time * 13.7) * 0.04 : 0;
  starMat.opacity = Math.min(1, Math.max(0, baseStarOpacity + twinkle));
  updateClouds(sky.clouds, daylight, dt);
  updateShootingStars(sky.shootingStars, daylight, dt);
}

function updateClouds(clouds: CloudEntry[], daylight: number, dt: number): void {
  const [cr, cg, cb] = getCloudTint(daylight);
  const opacity = getCloudOpacity(daylight);
  for (const c of clouds) {
    c.angle += c.speed * dt;
    c.sprite.position.set(Math.cos(c.angle) * c.dist, c.y, Math.sin(c.angle) * c.dist);
    const m = c.sprite.material as THREE.SpriteMaterial;
    m.color.setRGB(cr, cg, cb);
    m.opacity = opacity;
  }
}

export function getSunDirection(time: number): [number, number, number] {
  const angle = time * Math.PI * 2;
  return [Math.sin(angle) * 0.4, Math.cos(angle), Math.sin(angle) * 0.9];
}

export { getSkyColor };

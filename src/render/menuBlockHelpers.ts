/**
 * @file menuBlockHelpers.ts
 * @description Renderer, lighting, block mesh and orbiting particle factories for the menu block scene
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { createBlockContent } from './blockShapeGen';

interface ParticleOrbit {
  radius: number;
  speed: number;
  phase: number;
  yOffset: number;
}

export type { ParticleOrbit };

export function initRenderer(canvas: HTMLCanvasElement): {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true });
  gl.setSize(innerWidth, innerHeight);
  gl.setPixelRatio(Math.min(devicePixelRatio, 2));
  gl.setClearColor(0x0d0b0f);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0.5, 5.5);
  camera.lookAt(0, 0, 0);
  return { gl, scene, camera };
}

export function createLighting(scene: THREE.Scene): THREE.PointLight {
  const d = new THREE.DirectionalLight(0xfff0dd, 1.2);
  d.position.set(3, 4, 2);
  scene.add(d, new THREE.AmbientLight(0x604830, 0.4));
  const o = new THREE.PointLight(0xdc9a40, 0.6);
  scene.add(o);
  return o;
}

export function createBlockMesh(scene: THREE.Scene): {
  blockGroup: THREE.Group;
  blockMaterial: THREE.MeshStandardMaterial;
} {
  const blockMaterial = new THREE.MeshStandardMaterial({
    color: 0xc9a84c,
    metalness: 0.3,
    roughness: 0.6,
    emissive: 0xb88e4a,
    emissiveIntensity: 0.05,
  });
  const blockGroup = new THREE.Group();
  blockGroup.add(createBlockContent(0, blockMaterial));
  scene.add(blockGroup);
  return { blockGroup, blockMaterial };
}

export function createParticles(scene: THREE.Scene): {
  pts: THREE.Points;
  orbits: ParticleOrbit[];
} {
  const n = 30,
    pos = new Float32Array(n * 3),
    orbits: ParticleOrbit[] = [];
  for (let i = 0; i < n; i++) {
    orbits.push({
      radius: 1.5 + Math.random() * 1.5,
      speed: 0.2 + Math.random() * 0.6,
      phase: Math.random() * Math.PI * 2,
      yOffset: -1 + Math.random() * 2,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xe8d5a3,
    size: 0.08,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  scene.add(pts);
  return { pts, orbits };
}

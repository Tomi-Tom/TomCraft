/**
 * @file menuBlock.ts
 * @description Animated menu block scene: seed-driven shape tween, orbiting particles and mouse-parallax camera
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { hashSeed, createBlockContent, disposeBlockContent } from './blockShapeGen';
import {
  initRenderer,
  createLighting,
  createBlockMesh,
  createParticles,
  type ParticleOrbit,
} from './menuBlockHelpers';

interface SeedTween {
  phase: 'shrink' | 'grow' | 'none';
  elapsed: number;
  pendingHash: number;
}
export interface MenuBlockState {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  blockGroup: THREE.Group;
  blockMaterial: THREE.MeshStandardMaterial;
  particles: THREE.Points;
  particleOrbits: ParticleOrbit[];
  orbitLight: THREE.PointLight;
  time: number;
  mouseX: number;
  mouseY: number;
  currentCameraX: number;
  currentCameraY: number;
  frameId: number;
  lastTime: number;
  active: boolean;
  seedTween: SeedTween;
  cleanups: (() => void)[];
}

function bindEvents(
  s: MenuBlockState,
  gl: THREE.WebGLRenderer,
  cam: THREE.PerspectiveCamera,
): void {
  const onResize = (): void => {
    gl.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  };
  const onMouse = (e: MouseEvent): void => {
    s.mouseX = e.clientX / innerWidth;
    s.mouseY = e.clientY / innerHeight;
  };
  addEventListener('resize', onResize);
  document.addEventListener('mousemove', onMouse);
  s.cleanups.push(
    () => removeEventListener('resize', onResize),
    () => document.removeEventListener('mousemove', onMouse),
  );
}

export function createMenuBlock(canvas: HTMLCanvasElement): MenuBlockState {
  const { gl, scene, camera } = initRenderer(canvas);
  const orbitLight = createLighting(scene);
  const { blockGroup, blockMaterial } = createBlockMesh(scene);
  const { pts, orbits } = createParticles(scene);
  const s: MenuBlockState = {
    gl,
    scene,
    camera,
    blockGroup,
    blockMaterial,
    particles: pts,
    particleOrbits: orbits,
    orbitLight,
    time: 0,
    mouseX: 0.5,
    mouseY: 0.5,
    currentCameraX: 0,
    currentCameraY: 0.5,
    frameId: 0,
    lastTime: 0,
    active: false,
    seedTween: { phase: 'none', elapsed: 0, pendingHash: 0 },
    cleanups: [],
  };
  bindEvents(s, gl, camera);
  return s;
}

export function startMenuBlock(s: MenuBlockState): void {
  if (s.active) return;
  s.active = true;
  s.lastTime = performance.now();
  const loop = (ts: number): void => {
    if (!s.active) return;
    const dt = Math.min((ts - s.lastTime) / 1000, 0.1);
    s.lastTime = ts;
    updateMenuBlock(s, dt);
    s.gl.render(s.scene, s.camera);
    s.frameId = requestAnimationFrame(loop);
  };
  s.frameId = requestAnimationFrame(loop);
}

export function stopMenuBlock(s: MenuBlockState): void {
  s.active = false;
  if (s.frameId) {
    cancelAnimationFrame(s.frameId);
    s.frameId = 0;
  }
}

export function disposeMenuBlock(s: MenuBlockState): void {
  stopMenuBlock(s);
  s.cleanups.forEach((fn) => fn());
  s.blockGroup.children.forEach((c) => disposeBlockContent(c));
  s.blockMaterial.dispose();
  s.particles.geometry.dispose();
  (s.particles.material as THREE.PointsMaterial).dispose();
  s.gl.dispose();
}

export function updateBlockSeed(s: MenuBlockState, seed: string): void {
  s.seedTween = { phase: 'shrink', elapsed: 0, pendingHash: hashSeed(seed) };
}

function updateSeedTween(s: MenuBlockState, dt: number): void {
  const tw = s.seedTween;
  if (tw.phase === 'shrink') {
    tw.elapsed += dt * 1000;
    const t = Math.min(tw.elapsed / 200, 1);
    s.blockGroup.scale.setScalar(1 - 0.2 * t);
    if (t >= 1) {
      for (const c of [...s.blockGroup.children]) {
        disposeBlockContent(c);
        s.blockGroup.remove(c);
      }
      s.blockGroup.add(createBlockContent(tw.pendingHash, s.blockMaterial));
      tw.phase = 'grow';
      tw.elapsed = 0;
    }
  } else if (tw.phase === 'grow') {
    tw.elapsed += dt * 1000;
    const t = Math.min(tw.elapsed / 300, 1);
    s.blockGroup.scale.setScalar(0.8 + 0.2 * t);
    if (t >= 1) {
      s.blockGroup.scale.setScalar(1);
      tw.phase = 'none';
    }
  }
}

function updateParticles(s: MenuBlockState): void {
  const p = s.particles.geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < s.particleOrbits.length; i++) {
    const o = s.particleOrbits[i];
    p.setXYZ(
      i,
      o.radius * Math.cos(s.time * o.speed + o.phase),
      o.yOffset + Math.sin(s.time * o.speed * 0.7 + o.phase) * 0.3,
      o.radius * Math.sin(s.time * o.speed + o.phase),
    );
  }
  p.needsUpdate = true;
}

function updateMenuBlock(s: MenuBlockState, dt: number): void {
  s.time += dt;
  s.blockGroup.rotation.y += 0.3 * dt;
  s.blockGroup.rotation.x += 0.1 * dt;
  updateSeedTween(s, dt);
  s.orbitLight.position.set(Math.cos(s.time * 0.5) * 3, 1.5, Math.sin(s.time * 0.5) * 3);
  updateParticles(s);
  s.currentCameraX += ((s.mouseX - 0.5) * 0.5 - s.currentCameraX) * Math.min(dt * 4, 1);
  s.currentCameraY += (0.5 + (s.mouseY - 0.5) * 0.3 - s.currentCameraY) * Math.min(dt * 4, 1);
  s.camera.position.set(s.currentCameraX, s.currentCameraY, 5.5);
  s.camera.lookAt(0, 0, 0);
}

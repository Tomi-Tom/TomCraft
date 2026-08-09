/**
 * @file menuParticles.ts
 * @description Rising warm particle field for the menu, drifting on sine phases and recycled at the top
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const PARTICLE_COUNT = 250;
const SPREAD_X = 120;
const SPREAD_Y = 80;
const SPREAD_Z = 120;
const RISE_SPEED = 3.5;
const DRIFT_SPEED = 1.2;

export interface MenuParticles {
  points: THREE.Points;
  velocities: Float32Array;
  phases: Float32Array;
}

export function createMenuParticles(scene: THREE.Scene): MenuParticles {
  const positions = new Float32Array(PARTICLE_COUNT * 3);
  const colors = new Float32Array(PARTICLE_COUNT * 3);
  const velocities = new Float32Array(PARTICLE_COUNT * 3);
  const phases = new Float32Array(PARTICLE_COUNT);
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    initParticle(positions, colors, velocities, phases, i);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.PointsMaterial({
    size: 1.2,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geom, mat);
  scene.add(points);
  return { points, velocities, phases };
}

function initParticle(
  pos: Float32Array,
  col: Float32Array,
  vel: Float32Array,
  phases: Float32Array,
  i: number,
): void {
  const i3 = i * 3;
  pos[i3] = (Math.random() - 0.5) * SPREAD_X;
  pos[i3 + 1] = Math.random() * SPREAD_Y;
  pos[i3 + 2] = (Math.random() - 0.5) * SPREAD_Z;
  const warmth = 0.7 + Math.random() * 0.3;
  col[i3] = warmth;
  col[i3 + 1] = warmth * (0.55 + Math.random() * 0.2);
  col[i3 + 2] = warmth * 0.2;
  vel[i3] = (Math.random() - 0.5) * DRIFT_SPEED;
  vel[i3 + 1] = (0.5 + Math.random() * 0.5) * RISE_SPEED;
  vel[i3 + 2] = (Math.random() - 0.5) * DRIFT_SPEED;
  phases[i] = Math.random() * Math.PI * 2;
}

export function updateMenuParticles(p: MenuParticles, dt: number): void {
  const pos = p.points.geometry.attributes.position as THREE.BufferAttribute;
  const arr = pos.array as Float32Array;
  for (let i = 0; i < PARTICLE_COUNT; i++) {
    const i3 = i * 3;
    p.phases[i] += dt * 1.5;
    arr[i3] += (p.velocities[i3] + Math.sin(p.phases[i]) * 0.5) * dt;
    arr[i3 + 1] += p.velocities[i3 + 1] * dt;
    arr[i3 + 2] += (p.velocities[i3 + 2] + Math.cos(p.phases[i]) * 0.5) * dt;
    if (arr[i3 + 1] > SPREAD_Y) {
      arr[i3 + 1] = 0;
      arr[i3] = (Math.random() - 0.5) * SPREAD_X;
      arr[i3 + 2] = (Math.random() - 0.5) * SPREAD_Z;
    }
  }
  pos.needsUpdate = true;
}

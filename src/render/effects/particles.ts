/**
 * @file particles.ts
 * @description Points-based particle pool with gravity, fade and swap-remove recycling for block breaks
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const MAX_PARTICLES = 2048;
const PARTICLE_LIFETIME = 1.2;
const PARTICLE_GRAVITY = 9.8;
const PARTICLES_PER_BREAK = 12;

interface ParticleData {
  vx: number;
  vy: number;
  vz: number;
  age: number;
  lifetime: number;
}

export interface ParticleSystemState {
  points: THREE.Points;
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  particles: ParticleData[];
  activeCount: number;
}

export function createParticleSystem(scene: THREE.Scene): ParticleSystemState {
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const sizes = new Float32Array(MAX_PARTICLES);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

  const mat = new THREE.PointsMaterial({
    size: 0.12,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  scene.add(points);

  return {
    points,
    positions,
    colors,
    sizes,
    particles: [],
    activeCount: 0,
  };
}

export function spawnBlockBreak(
  state: ParticleSystemState,
  x: number,
  y: number,
  z: number,
  r: number,
  g: number,
  b: number,
): void {
  for (let i = 0; i < PARTICLES_PER_BREAK; i++) {
    if (state.activeCount >= MAX_PARTICLES) break;
    addParticle(state, x, y, z, r, g, b);
  }
}

export function spawnSingleParticle(
  state: ParticleSystemState,
  x: number,
  y: number,
  z: number,
  r: number,
  g: number,
  b: number,
  lifetime = 0.3,
): void {
  if (state.activeCount >= MAX_PARTICLES) return;
  addParticle(state, x, y, z, r, g, b, lifetime);
}

function addParticle(
  state: ParticleSystemState,
  x: number,
  y: number,
  z: number,
  r: number,
  g: number,
  b: number,
  overrideLifetime?: number,
): void {
  const idx = state.activeCount;
  const i3 = idx * 3;

  state.positions[i3] = x + 0.5 + (Math.random() - 0.5) * 0.6;
  state.positions[i3 + 1] = y + 0.5 + (Math.random() - 0.5) * 0.6;
  state.positions[i3 + 2] = z + 0.5 + (Math.random() - 0.5) * 0.6;

  state.colors[i3] = r;
  state.colors[i3 + 1] = g;
  state.colors[i3 + 2] = b;

  state.sizes[idx] = 0.08 + Math.random() * 0.08;

  const speed = 2 + Math.random() * 3;
  const theta = Math.random() * Math.PI * 2;
  const phi = Math.random() * Math.PI * 0.5;

  state.particles[idx] = {
    vx: Math.cos(theta) * Math.sin(phi) * speed,
    vy: Math.cos(phi) * speed + 1,
    vz: Math.sin(theta) * Math.sin(phi) * speed,
    age: 0,
    lifetime: overrideLifetime ?? PARTICLE_LIFETIME * (0.6 + Math.random() * 0.8),
  };

  state.activeCount++;
}

export function updateParticles(state: ParticleSystemState, dt: number): void {
  let i = 0;
  while (i < state.activeCount) {
    const p = state.particles[i];
    p.age += dt;
    if (p.age >= p.lifetime) {
      removeParticle(state, i);
      continue;
    }
    advanceParticle(state, i, dt);
    i++;
  }
  markGeometryDirty(state);
}

function advanceParticle(state: ParticleSystemState, idx: number, dt: number): void {
  const p = state.particles[idx];
  p.vy -= PARTICLE_GRAVITY * dt;

  const i3 = idx * 3;
  state.positions[i3] += p.vx * dt;
  state.positions[i3 + 1] += p.vy * dt;
  state.positions[i3 + 2] += p.vz * dt;

  // Fade out
  const fade = 1 - p.age / p.lifetime;
  state.sizes[idx] = (0.08 + 0.04) * fade;
}

function removeParticle(state: ParticleSystemState, idx: number): void {
  const last = state.activeCount - 1;
  if (idx !== last) {
    swapParticleData(state, idx, last);
  }
  state.activeCount--;
}

function swapParticleData(state: ParticleSystemState, a: number, b: number): void {
  const a3 = a * 3;
  const b3 = b * 3;

  for (let j = 0; j < 3; j++) {
    state.positions[a3 + j] = state.positions[b3 + j];
    state.colors[a3 + j] = state.colors[b3 + j];
  }
  state.sizes[a] = state.sizes[b];
  state.particles[a] = state.particles[b];
}

function markGeometryDirty(state: ParticleSystemState): void {
  const geo = state.points.geometry;
  const posAttr = geo.getAttribute('position');
  const colAttr = geo.getAttribute('color');
  const sizeAttr = geo.getAttribute('size');
  posAttr.needsUpdate = true;
  colAttr.needsUpdate = true;
  sizeAttr.needsUpdate = true;
  geo.setDrawRange(0, state.activeCount);
}

export function disposeParticles(state: ParticleSystemState, scene: THREE.Scene): void {
  scene.remove(state.points);
  state.points.geometry.dispose();
  (state.points.material as THREE.Material).dispose();
}

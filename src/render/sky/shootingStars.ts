/**
 * @file shootingStars.ts
 * @description Night-only shooting star spawner with streak meshes, travel, fade-out and disposal
 * @author Tomi-Tom
 */

import * as THREE from 'three';

interface ShootingStar {
  mesh: THREE.Mesh;
  velocity: THREE.Vector3;
  life: number;
  maxLife: number;
}

const active: ShootingStar[] = [];
const MAX_ACTIVE = 3;
const SPAWN_CHANCE_PER_SEC = 0.05;

export function createShootingStarGroup(scene: THREE.Scene): THREE.Group {
  const group = new THREE.Group();
  scene.add(group);
  return group;
}

export function updateShootingStars(group: THREE.Group, daylight: number, dt: number): void {
  const isNight = daylight < 0.3;
  if (isNight && active.length < MAX_ACTIVE) {
    if (Math.random() < SPAWN_CHANCE_PER_SEC * dt) spawnStar(group);
  }
  for (let i = active.length - 1; i >= 0; i--) {
    const s = active[i];
    s.life += dt;
    if (s.life >= s.maxLife) {
      removeStar(group, i);
      continue;
    }
    s.mesh.position.addScaledVector(s.velocity, dt);
    s.mesh.lookAt(s.mesh.position.clone().add(s.velocity));
    updateFade(s);
  }
}

function spawnStar(group: THREE.Group): void {
  const R = 400;
  const theta = Math.random() * Math.PI * 2;
  const minY = 50 / R;
  const cosPhiRange = 1 - minY;
  const phi = Math.acos(minY + Math.random() * cosPhiRange);
  const x = R * Math.sin(phi) * Math.cos(theta);
  const y = R * Math.cos(phi);
  const z = R * Math.sin(phi) * Math.sin(theta);

  const speed = 200 + Math.random() * 200;
  const vx = (Math.random() - 0.5) * speed;
  const vy = -Math.random() * speed * 0.5 - speed * 0.2;
  const vz = (Math.random() - 0.5) * speed;
  const velocity = new THREE.Vector3(vx, vy, vz);

  const geo = new THREE.BoxGeometry(0.3, 0.3, 15);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffdd,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    depthTest: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.lookAt(mesh.position.clone().add(velocity));
  group.add(mesh);

  const maxLife = 1 + Math.random();
  active.push({ mesh, velocity, life: 0, maxLife });
}

function updateFade(s: ShootingStar): void {
  const progress = s.life / s.maxLife;
  const fadeStart = 0.7;
  const mat = s.mesh.material as THREE.MeshBasicMaterial;
  mat.opacity = progress > fadeStart ? 1 - (progress - fadeStart) / (1 - fadeStart) : 1;
}

function removeStar(group: THREE.Group, index: number): void {
  const s = active[index];
  group.remove(s.mesh);
  s.mesh.geometry.dispose();
  (s.mesh.material as THREE.MeshBasicMaterial).dispose();
  active.splice(index, 1);
}

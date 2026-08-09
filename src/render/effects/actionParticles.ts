/**
 * @file actionParticles.ts
 * @description Event-driven particle bursts, place bounce, screen shake and damage flash for gameplay actions
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { EventBus } from '../../core/events/eventBus';
import type { ParticleSystemState } from './particles';
import { spawnBlockBreak } from './particles';
import { triggerLandingImpact, triggerScreenShake } from '../systems/renderSystem';

type PosEvent = { x: number; y: number; z: number };
type ExplosionEvent = PosEvent & { shakeIntensity: number };
type PlaceEvent = PosEvent & { blockType?: number };
type FallDamageEvent = PosEvent & { damage: number };

const FOOD_COUNT = 6;
const CRIT_COUNT = 8;
const XP_COUNT = 5;
const PLACE_COUNT = 4;
const FALL_DUST_COUNT = 8;
const CHEST_SPARKLE_COUNT = 5;
const MOB_POOF_COUNT = 7;
const SPLASH_COUNT = 9;

function onFoodEaten(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < FOOD_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 1.2, ev.z, 0.55, 0.35, 0.15);
  }
}

function onCriticalHit(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < CRIT_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 0.8, ev.z, 1.0, 1.0, 0.4);
  }
}

function onXpGained(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < XP_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 0.5, ev.z, 0.3, 1.0, 0.3);
  }
}

function onChestOpened(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < CHEST_SPARKLE_COUNT; i++) {
    spawnBlockBreak(ps, ev.x + 0.5, ev.y + 0.8, ev.z + 0.5, 1.0, 0.85, 0.3);
  }
}

function onMobSpawned(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < MOB_POOF_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y + 0.5, ev.z, 0.9, 0.9, 0.9);
  }
}

function onWaterSplash(ps: ParticleSystemState, ev: PosEvent): void {
  for (let i = 0; i < SPLASH_COUNT; i++) {
    const b = 0.7 + Math.random() * 0.3;
    spawnBlockBreak(ps, ev.x, ev.y + 0.1, ev.z, 0.6 * b, 0.8 * b, b);
  }
}

function onBlockPlaced(ps: ParticleSystemState, ev: PlaceEvent): void {
  const shade = 0.4 + Math.random() * 0.3;
  for (let i = 0; i < PLACE_COUNT; i++) {
    spawnBlockBreak(ps, ev.x, ev.y, ev.z, shade, shade, shade);
  }
}

let bounceMesh: THREE.Mesh | null = null;
let bounceStart = -1;
const BOUNCE_DUR = 0.2;
const BOUNCE_PEAK = 1.15;

function initBounceMesh(scene: THREE.Scene): THREE.Mesh {
  const geo = new THREE.BoxGeometry(1.01, 1.01, 1.01);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    wireframe: true,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
}

function triggerPlaceBounce(ev: PlaceEvent): void {
  if (!bounceMesh) return;
  bounceMesh.position.set(ev.x + 0.5, ev.y + 0.5, ev.z + 0.5);
  bounceMesh.visible = true;
  bounceStart = performance.now() / 1000;
}

export function updatePlaceBounce(): void {
  if (!bounceMesh || bounceStart < 0) return;
  const t = performance.now() / 1000 - bounceStart;
  if (t >= BOUNCE_DUR) {
    bounceMesh.visible = false;
    bounceStart = -1;
    return;
  }
  const p = t / BOUNCE_DUR;
  const scale = 1 + (BOUNCE_PEAK - 1) * Math.sin(p * Math.PI);
  bounceMesh.scale.setScalar(scale);
  const mat = bounceMesh.material as THREE.MeshBasicMaterial;
  mat.opacity = 1 - p;
}

function onFallDamage(ps: ParticleSystemState, ev: FallDamageEvent): void {
  const count = Math.min(ev.damage, 3) * FALL_DUST_COUNT;
  for (let i = 0; i < count; i++) {
    const grey = 0.4 + Math.random() * 0.2;
    spawnBlockBreak(ps, ev.x, ev.y, ev.z, grey, grey * 0.9, grey * 0.8);
  }
  flashDamageOverlay();
}

function flashDamageOverlay(): void {
  const el = document.createElement('div');
  el.style.cssText =
    'position:fixed;inset:0;background:rgba(255,0,0,0.3);pointer-events:none;' +
    'animation:fallDmgFlash .25s ease-out forwards;z-index:9999';
  document.body.appendChild(el);
  el.addEventListener('animationend', () => el.remove());
}

function ensureFlashStyle(): void {
  if (document.getElementById('fall-dmg-style')) return;
  const s = document.createElement('style');
  s.id = 'fall-dmg-style';
  s.textContent = '@keyframes fallDmgFlash{to{opacity:0}}';
  document.head.appendChild(s);
}

export function initActionParticles(
  bus: EventBus,
  particles: ParticleSystemState,
  scene?: THREE.Scene,
): void {
  ensureFlashStyle();
  if (scene) bounceMesh = initBounceMesh(scene);
  bus.on<PosEvent>('FoodEaten', (ev) => onFoodEaten(particles, ev));
  bus.on<PosEvent>('CriticalHit', (ev) => onCriticalHit(particles, ev));
  bus.on<PosEvent>('XpGained', (ev) => onXpGained(particles, ev));
  bus.on<PlaceEvent>('BlockPlaced', (ev) => {
    onBlockPlaced(particles, ev);
    triggerPlaceBounce(ev);
  });
  bus.on<PosEvent>('OpenChest', (ev) => onChestOpened(particles, ev));
  bus.on<FallDamageEvent>('FallDamage', (ev) => onFallDamage(particles, ev));
  bus.on<{ fallDist: number }>('PlayerLand', (d) => triggerLandingImpact(d.fallDist));
  bus.on<ExplosionEvent>('Explosion', (ev) => triggerScreenShake(ev.shakeIntensity));
  bus.on<PosEvent>('MobSpawned', (ev) => onMobSpawned(particles, ev));
  bus.on<PosEvent>('WaterSplash', (ev) => onWaterSplash(particles, ev));
}

/**
 * @file weatherSystem.ts
 * @description Clear/rain/storm phase machine driving falling rain line segments and thunder flashes
 * @author Tomi-Tom
 */

import * as THREE from 'three';

const RAIN_COUNT = 2000;
const RAIN_AREA = 60;
const RAIN_TOP = 80;
const RAIN_BOTTOM = -10;
const DROP_LEN = 0.6;
const STORM_DROP_LEN = 0.9;

type WeatherPhase = 'clear' | 'rain' | 'storm';

export interface WeatherState {
  rainMesh: THREE.LineSegments;
  positions: Float32Array;
  speeds: Float32Array;
  phase: WeatherPhase;
  timer: number;
  phaseDuration: number;
  windX: number;
}

let flashTimer = 0;
let raining = false;

export function isRaining(): boolean {
  return raining;
}

function rng(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickDuration(phase: WeatherPhase): number {
  if (phase === 'clear') return rng(120, 300);
  if (phase === 'rain') return rng(60, 180);
  return rng(30, 90);
}

function nextPhase(current: WeatherPhase): WeatherPhase {
  if (current === 'clear') return Math.random() < 0.7 ? 'rain' : 'storm';
  if (current === 'storm') return 'rain';
  return 'clear';
}

function initDrop(
  pos: Float32Array,
  speeds: Float32Array,
  i: number,
  cx: number,
  cz: number,
): void {
  const i6 = i * 6;
  const x = cx + (Math.random() - 0.5) * RAIN_AREA;
  const y = rng(RAIN_BOTTOM, RAIN_TOP);
  const z = cz + (Math.random() - 0.5) * RAIN_AREA;
  pos[i6] = x;
  pos[i6 + 1] = y;
  pos[i6 + 2] = z;
  pos[i6 + 3] = x;
  pos[i6 + 4] = y - DROP_LEN;
  pos[i6 + 5] = z;
  speeds[i] = rng(25, 35);
}

export function createWeatherSystem(scene: THREE.Scene): WeatherState {
  const positions = new Float32Array(RAIN_COUNT * 6);
  const speeds = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) initDrop(positions, speeds, i, 0, 0);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

  const mat = new THREE.LineBasicMaterial({
    color: 0xb0c4de,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    linewidth: 1,
  });

  const rainMesh = new THREE.LineSegments(geo, mat);
  rainMesh.frustumCulled = false;
  scene.add(rainMesh);

  const phase: WeatherPhase = 'clear';
  return {
    rainMesh,
    positions,
    speeds,
    phase,
    timer: 0,
    phaseDuration: pickDuration(phase),
    windX: rng(-2, 2),
  };
}

export function updateWeather(
  s: WeatherState,
  dt: number,
  pp: { x: number; y: number; z: number } | undefined,
  _daylight: number,
): void {
  updatePhase(s, dt);
  updateFlash(dt);
  raining = s.phase !== 'clear';
  updateOpacity(s, raining);
  if (pp && raining) moveDrops(s, dt, pp);
}

function updatePhase(s: WeatherState, dt: number): void {
  s.timer += dt;
  if (s.timer < s.phaseDuration) return;
  s.phase = nextPhase(s.phase);
  s.phaseDuration = pickDuration(s.phase);
  s.timer = 0;
  s.windX = rng(-2, 2);
}

function updateOpacity(s: WeatherState, raining: boolean): void {
  const mat = s.rainMesh.material as THREE.LineBasicMaterial;
  const target = raining ? (s.phase === 'storm' ? 0.4 : 0.25) : 0;
  mat.opacity += (target - mat.opacity) * 0.02;
}

function moveDrops(s: WeatherState, dt: number, pp: { x: number; y: number; z: number }): void {
  const half = RAIN_AREA / 2;
  const len = s.phase === 'storm' ? STORM_DROP_LEN : DROP_LEN;

  for (let i = 0; i < RAIN_COUNT; i++) {
    const i6 = i * 6;
    const windDx = s.windX * dt;
    const fallDy = s.speeds[i] * dt;

    s.positions[i6] += windDx;
    s.positions[i6 + 1] -= fallDy;
    s.positions[i6 + 3] += windDx;
    s.positions[i6 + 4] -= fallDy;

    if (s.positions[i6 + 1] < RAIN_BOTTOM || outOfRange(s.positions, i6, pp, half)) {
      resetDrop(s, i, pp, len);
    }
  }
  const attr = s.rainMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, RAIN_COUNT * 6);
  attr.needsUpdate = true;
}

function outOfRange(
  p: Float32Array,
  i6: number,
  pp: { x: number; z: number },
  half: number,
): boolean {
  return Math.abs(p[i6] - pp.x) > half || Math.abs(p[i6 + 2] - pp.z) > half;
}

function resetDrop(
  s: WeatherState,
  i: number,
  pp: { x: number; y: number; z: number },
  len: number,
): void {
  const i6 = i * 6;
  const x = pp.x + (Math.random() - 0.5) * RAIN_AREA;
  const y = pp.y + rng(30, RAIN_TOP - pp.y > 10 ? 50 : 30);
  const z = pp.z + (Math.random() - 0.5) * RAIN_AREA;
  s.positions[i6] = x;
  s.positions[i6 + 1] = y;
  s.positions[i6 + 2] = z;
  s.positions[i6 + 3] = x;
  s.positions[i6 + 4] = y - len;
  s.positions[i6 + 5] = z;
  s.speeds[i] = rng(25, 35);
}

function updateFlash(dt: number): void {
  if (flashTimer > 0) flashTimer = Math.max(0, flashTimer - dt);
}

export function tryThunder(s: WeatherState, dt: number): void {
  if (s.phase !== 'storm' || flashTimer > 0) return;
  if (Math.random() < 0.03 * dt) flashTimer = 0.15;
}

export function getFlashIntensity(): number {
  return flashTimer > 0 ? 1.0 : 0;
}

export function disposeWeather(s: WeatherState, scene: THREE.Scene): void {
  scene.remove(s.rainMesh);
  s.rainMesh.geometry.dispose();
  (s.rainMesh.material as THREE.Material).dispose();
}

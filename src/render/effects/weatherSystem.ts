import * as THREE from 'three';

const RAIN_COUNT = 3000;
const RAIN_AREA = 60;
const RAIN_TOP = 80;
const RAIN_BOTTOM = -10;

type WeatherPhase = 'clear' | 'rain' | 'storm';

export interface WeatherState {
  rainPoints: THREE.Points;
  rainPos: Float32Array;
  rainSpeeds: Float32Array;
  phase: WeatherPhase;
  timer: number;
  phaseDuration: number;
  windX: number;
}

let flashTimer = 0;

function rng(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function initRainDrop(
  pos: Float32Array,
  speeds: Float32Array,
  i: number,
  cx: number,
  cz: number,
): void {
  const i3 = i * 3;
  pos[i3] = cx + (Math.random() - 0.5) * RAIN_AREA;
  pos[i3 + 1] = rng(RAIN_BOTTOM, RAIN_TOP);
  pos[i3 + 2] = cz + (Math.random() - 0.5) * RAIN_AREA;
  speeds[i] = rng(25, 35);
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

export function createWeatherSystem(scene: THREE.Scene): WeatherState {
  const pos = new Float32Array(RAIN_COUNT * 3);
  const speeds = new Float32Array(RAIN_COUNT);
  for (let i = 0; i < RAIN_COUNT; i++) initRainDrop(pos, speeds, i, 0, 0);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color: 0xaaccff,
    size: 1.5,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const rainPoints = new THREE.Points(geo, mat);
  rainPoints.frustumCulled = false;
  scene.add(rainPoints);
  const phase: WeatherPhase = 'clear';
  return {
    rainPoints,
    rainPos: pos,
    rainSpeeds: speeds,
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
  const raining = s.phase !== 'clear';
  updateRainOpacity(s, raining);
  if (pp && raining) updateRaindrops(s, dt, pp);
}

function updatePhase(s: WeatherState, dt: number): void {
  s.timer += dt;
  if (s.timer < s.phaseDuration) return;
  s.phase = nextPhase(s.phase);
  s.phaseDuration = pickDuration(s.phase);
  s.timer = 0;
  s.windX = rng(-2, 2);
}

function updateRainOpacity(s: WeatherState, raining: boolean): void {
  const mat = s.rainPoints.material as THREE.PointsMaterial;
  const target = raining ? (s.phase === 'storm' ? 0.5 : 0.4) : 0;
  mat.opacity += (target - mat.opacity) * 0.02;
}

function updateRaindrops(
  s: WeatherState,
  dt: number,
  pp: { x: number; y: number; z: number },
): void {
  const halfArea = RAIN_AREA / 2;
  for (let i = 0; i < RAIN_COUNT; i++) {
    const i3 = i * 3;
    s.rainPos[i3] += s.windX * dt;
    s.rainPos[i3 + 1] -= s.rainSpeeds[i] * dt;
    if (s.rainPos[i3 + 1] < RAIN_BOTTOM || outOfRange(s.rainPos, i3, pp, halfArea)) {
      resetDrop(s, i, pp);
    }
  }
  s.rainPoints.geometry.getAttribute('position').needsUpdate = true;
}

function outOfRange(
  pos: Float32Array,
  i3: number,
  pp: { x: number; z: number },
  half: number,
): boolean {
  return Math.abs(pos[i3] - pp.x) > half || Math.abs(pos[i3 + 2] - pp.z) > half;
}

function resetDrop(s: WeatherState, i: number, pp: { x: number; y: number; z: number }): void {
  const i3 = i * 3;
  s.rainPos[i3] = pp.x + (Math.random() - 0.5) * RAIN_AREA;
  s.rainPos[i3 + 1] = pp.y + rng(30, RAIN_TOP - pp.y > 10 ? 50 : 30);
  s.rainPos[i3 + 2] = pp.z + (Math.random() - 0.5) * RAIN_AREA;
  s.rainSpeeds[i] = rng(25, 35);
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
  scene.remove(s.rainPoints);
  s.rainPoints.geometry.dispose();
  (s.rainPoints.material as THREE.Material).dispose();
}

import * as THREE from 'three';

const WIND_COUNT = 30;
const DUST_COUNT = 50;
const FLY_COUNT = 25;
const WIND_RADIUS = 20;
const DUST_RADIUS = 15;

interface WindStreak {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}
interface DustMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  phase: number;
}
interface Firefly {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  phase: number;
  timer: number;
}

export interface AmbientEffectsState {
  windStreaks: THREE.LineSegments;
  dustMotes: THREE.Points;
  fireflies: THREE.Points;
  windData: WindStreak[];
  dustData: DustMote[];
  fireflyData: Firefly[];
  windPos: Float32Array;
  dustPos: Float32Array;
  dustSizes: Float32Array;
  flyPos: Float32Array;
  flySizes: Float32Array;
}

function rng(min: number, max: number): number {
  return min + Math.random() * (max - min);
}
function spread(radius: number, cx: number): number {
  return cx + (Math.random() - 0.5) * 2 * radius;
}

function spawnWind(px: number, py: number, pz: number): WindStreak {
  const speed = rng(8, 12),
    angle = rng(-0.3, 0.3);
  return {
    x: spread(WIND_RADIUS, px),
    y: py + rng(-5, 10),
    z: spread(WIND_RADIUS, pz),
    vx: Math.cos(angle) * speed,
    vy: rng(-0.5, 0.5),
    vz: Math.sin(angle) * speed * 0.4,
    life: 0,
    maxLife: rng(1, 2),
  };
}

function spawnDust(px: number, py: number, pz: number): DustMote {
  return {
    x: spread(DUST_RADIUS, px),
    y: py + rng(0, 8),
    z: spread(DUST_RADIUS, pz),
    vx: rng(-0.2, 0.2),
    vy: rng(0.1, 0.3),
    vz: rng(-0.2, 0.2),
    life: 0,
    maxLife: rng(3, 6),
    phase: Math.random() * Math.PI * 2,
  };
}

function spawnFirefly(px: number, py: number, pz: number): Firefly {
  return {
    x: spread(DUST_RADIUS, px),
    y: py + rng(-2, 5),
    z: spread(DUST_RADIUS, pz),
    vx: rng(-0.3, 0.3),
    vy: rng(-0.1, 0.1),
    vz: rng(-0.3, 0.3),
    life: 0,
    maxLife: rng(4, 8),
    phase: Math.random() * Math.PI * 2,
    timer: rng(0.5, 2),
  };
}

function makeLines(
  scene: THREE.Scene,
  count: number,
  color: number,
  opacity: number,
): [THREE.LineSegments, Float32Array] {
  const pos = new Float32Array(count * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const obj = new THREE.LineSegments(
    geo,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
  );
  obj.frustumCulled = false;
  scene.add(obj);
  return [obj, pos];
}

function makePoints(
  scene: THREE.Scene,
  count: number,
  color: number,
  size: number,
  opacity: number,
): [THREE.Points, Float32Array, Float32Array] {
  const pos = new Float32Array(count * 3),
    sizes = new Float32Array(count);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(sizes, 1));
  const obj = new THREE.Points(
    geo,
    new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  obj.frustumCulled = false;
  scene.add(obj);
  return [obj, pos, sizes];
}

export function createAmbientEffects(scene: THREE.Scene): AmbientEffectsState {
  const [windStreaks, windPos] = makeLines(scene, WIND_COUNT, 0xffffff, 0.15);
  const [dustMotes, dustPos, dustSizes] = makePoints(scene, DUST_COUNT, 0xffe4a0, 0.06, 0.5);
  const [fireflies, flyPos, flySizes] = makePoints(scene, FLY_COUNT, 0xaaff44, 0.08, 0.7);
  const state: AmbientEffectsState = {
    windStreaks,
    dustMotes,
    fireflies,
    windData: [],
    dustData: [],
    fireflyData: [],
    windPos,
    dustPos,
    dustSizes,
    flyPos,
    flySizes,
  };
  for (let i = 0; i < WIND_COUNT; i++) state.windData.push(spawnWind(0, 64, 0));
  for (let i = 0; i < DUST_COUNT; i++) state.dustData.push(spawnDust(0, 64, 0));
  for (let i = 0; i < FLY_COUNT; i++) state.fireflyData.push(spawnFirefly(0, 64, 0));
  return state;
}

export function updateAmbientEffects(
  state: AmbientEffectsState,
  dt: number,
  pp: { x: number; y: number; z: number },
  daylight: number,
): void {
  updateWind(state, dt, pp);
  updateDust(state, dt, pp, daylight);
  updateFireflies(state, dt, pp, daylight);
}

function updateWind(
  s: AmbientEffectsState,
  dt: number,
  pp: { x: number; y: number; z: number },
): void {
  for (let i = 0; i < s.windData.length; i++) {
    const w = s.windData[i];
    w.life += dt;
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.z += w.vz * dt;
    if (w.life >= w.maxLife || Math.abs(w.x - pp.x) > WIND_RADIUS * 1.5)
      s.windData[i] = spawnWind(pp.x, pp.y, pp.z);
    const d = s.windData[i],
      i6 = i * 6,
      fade = 1 - d.life / d.maxLife;
    s.windPos[i6] = d.x;
    s.windPos[i6 + 1] = d.y;
    s.windPos[i6 + 2] = d.z;
    const len = 2.5 * fade;
    s.windPos[i6 + 3] = d.x - (d.vx / 10) * len;
    s.windPos[i6 + 4] = d.y - (d.vy / 10) * len;
    s.windPos[i6 + 5] = d.z - (d.vz / 10) * len;
  }
  s.windStreaks.geometry.getAttribute('position').needsUpdate = true;
}

function updateDust(
  s: AmbientEffectsState,
  dt: number,
  pp: { x: number; y: number; z: number },
  daylight: number,
): void {
  (s.dustMotes.material as THREE.PointsMaterial).opacity =
    daylight > 0.3 ? Math.min((daylight - 0.3) * 1.5, 0.5) : 0;
  for (let i = 0; i < s.dustData.length; i++) {
    const d = s.dustData[i];
    d.life += dt;
    d.phase += dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt + Math.sin(d.phase * 1.5) * 0.002;
    d.z += d.vz * dt;
    if (d.life >= d.maxLife || Math.abs(d.x - pp.x) > DUST_RADIUS * 1.5)
      s.dustData[i] = spawnDust(pp.x, pp.y, pp.z);
    const m = s.dustData[i],
      i3 = i * 3;
    s.dustPos[i3] = m.x;
    s.dustPos[i3 + 1] = m.y;
    s.dustPos[i3 + 2] = m.z;
    s.dustSizes[i] = rng(0.04, 0.08) * (1 - m.life / m.maxLife);
  }
  s.dustMotes.geometry.getAttribute('position').needsUpdate = true;
  s.dustMotes.geometry.getAttribute('size').needsUpdate = true;
}

function updateFireflies(
  s: AmbientEffectsState,
  dt: number,
  pp: { x: number; y: number; z: number },
  daylight: number,
): void {
  (s.fireflies.material as THREE.PointsMaterial).opacity =
    daylight < 0.3 ? Math.min((0.3 - daylight) * 3, 0.7) : 0;
  for (let i = 0; i < s.fireflyData.length; i++) {
    const f = s.fireflyData[i];
    f.life += dt;
    f.phase += dt;
    f.timer -= dt;
    if (f.timer <= 0) {
      f.vx = rng(-0.3, 0.3);
      f.vy = rng(-0.1, 0.1);
      f.vz = rng(-0.3, 0.3);
      f.timer = rng(0.5, 2);
    }
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;
    if (f.life >= f.maxLife || Math.abs(f.x - pp.x) > DUST_RADIUS * 1.5)
      s.fireflyData[i] = spawnFirefly(pp.x, pp.y, pp.z);
    const m = s.fireflyData[i],
      i3 = i * 3;
    s.flyPos[i3] = m.x;
    s.flyPos[i3 + 1] = m.y;
    s.flyPos[i3 + 2] = m.z;
    const pulse = 0.5 + 0.5 * Math.sin(m.phase * 3);
    s.flySizes[i] = rng(0.06, 0.1) * pulse;
  }
  s.fireflies.geometry.getAttribute('position').needsUpdate = true;
  s.fireflies.geometry.getAttribute('size').needsUpdate = true;
}

function disposeMesh(scene: THREE.Scene, obj: THREE.LineSegments | THREE.Points): void {
  scene.remove(obj);
  obj.geometry.dispose();
  (obj.material as THREE.Material).dispose();
}

export function disposeAmbientEffects(s: AmbientEffectsState, scene: THREE.Scene): void {
  disposeMesh(scene, s.windStreaks);
  disposeMesh(scene, s.dustMotes);
  disposeMesh(scene, s.fireflies);
}

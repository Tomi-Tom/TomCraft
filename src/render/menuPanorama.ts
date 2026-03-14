// ─── Menu Panorama — 3D rotating background for the main menu ────────────────
// Renders a slowly orbiting camera over procedural terrain with full sky system,
// similar to Minecraft Java Edition's main menu.

import * as THREE from 'three';
import { createSkyObjects, updateSky, type SkyState } from './sky/skyRenderer';
import { getSkyColor } from './sky/skyColors';
import { createNoise2D } from 'simplex-noise';

// ── Terrain generation constants ────────────────────────────────────────────
const TERRAIN_SIZE = 128;        // Grid width/depth in blocks
const TERRAIN_HALF = TERRAIN_SIZE / 2;
const WATER_LEVEL = 8;
const SCALE = 0.025;             // Noise frequency

// ── Colors (Minecraft palette) ──────────────────────────────────────────────
const COL_GRASS_TOP  = new THREE.Color(0x5b9a2f);
const COL_DIRT       = new THREE.Color(0x8b6b3d);
const COL_STONE      = new THREE.Color(0x7f7f7f);
const COL_SAND       = new THREE.Color(0xdbc67b);
const COL_WATER      = new THREE.Color(0x3366aa);
const COL_SNOW       = new THREE.Color(0xf0f0f0);
const COL_LOG        = new THREE.Color(0x6b4226);
const COL_LEAVES     = new THREE.Color(0x2d7a2d);

// ── Orbit camera settings ───────────────────────────────────────────────────
const ORBIT_RADIUS = 55;
const ORBIT_HEIGHT = 45;
const ORBIT_SPEED = 0.025;       // Radians per second
const ORBIT_CENTER = new THREE.Vector3(0, 18, 0);
const LOOK_PITCH = -0.12;        // Slight downward look

// ── Mouse parallax ──────────────────────────────────────────────────────────
const MOUSE_INFLUENCE = 0.02;

export interface MenuPanoramaState {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  skyScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  skyCamera: THREE.PerspectiveCamera;
  sky: SkyState;
  orbitAngle: number;
  menuTime: number;
  mouseX: number;
  mouseY: number;
  frameId: number;
  lastTime: number;
  active: boolean;
  cleanups: (() => void)[];
}

export function createMenuPanorama(
  canvas: HTMLCanvasElement,
): MenuPanoramaState {
  // Reuse the existing renderer if possible, or create one
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false });
  gl.setSize(window.innerWidth, window.innerHeight);
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  gl.setClearColor(0x87ceeb);
  gl.autoClear = false;

  // Scenes
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x87ceeb, 100, 250);

  const skyScene = new THREE.Scene();

  // Cameras
  const aspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(70, aspect, 0.5, 400);
  const skyCamera = new THREE.PerspectiveCamera(70, aspect, 0.1, 600);

  // Lighting
  const ambient = new THREE.AmbientLight(0xffffff, 0.55);
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(80, 200, 60);
  scene.add(ambient, sun);

  // Sky objects
  const sky = createSkyObjects(skyScene);

  // Generate terrain
  buildTerrain(scene);

  // Event listeners
  const cleanups: (() => void)[] = [];

  const onResize = (): void => {
    gl.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    skyCamera.aspect = camera.aspect;
    skyCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));

  const state: MenuPanoramaState = {
    gl,
    scene,
    skyScene,
    camera,
    skyCamera,
    sky,
    orbitAngle: Math.random() * Math.PI * 2,
    menuTime: 0.15, // Start at a pleasant late-afternoon time
    mouseX: 0.5,
    mouseY: 0.5,
    frameId: 0,
    lastTime: 0,
    active: false,
    cleanups,
  };

  // Mouse tracking
  const onMouse = (e: MouseEvent): void => {
    state.mouseX = e.clientX / window.innerWidth;
    state.mouseY = e.clientY / window.innerHeight;
  };
  document.addEventListener('mousemove', onMouse);
  cleanups.push(() => document.removeEventListener('mousemove', onMouse));

  return state;
}

export function startMenuPanorama(state: MenuPanoramaState): void {
  if (state.active) return;
  state.active = true;
  state.lastTime = performance.now();
  const loop = (timestamp: number): void => {
    if (!state.active) return;
    const dt = Math.min((timestamp - state.lastTime) / 1000, 0.1);
    state.lastTime = timestamp;
    updateMenuPanorama(state, dt);
    renderMenuPanorama(state);
    state.frameId = requestAnimationFrame(loop);
  };
  state.frameId = requestAnimationFrame(loop);
}

export function stopMenuPanorama(state: MenuPanoramaState): void {
  state.active = false;
  if (state.frameId) {
    cancelAnimationFrame(state.frameId);
    state.frameId = 0;
  }
}

export function disposeMenuPanorama(state: MenuPanoramaState): void {
  stopMenuPanorama(state);
  for (const fn of state.cleanups) fn();
  state.gl.dispose();
}

function updateMenuPanorama(state: MenuPanoramaState, dt: number): void {
  // Slowly advance orbit
  state.orbitAngle += ORBIT_SPEED * dt;

  // Slowly advance sky time for dynamic day/night feel
  state.menuTime += dt * 0.008; // Very slow day/night cycle
  if (state.menuTime > 1) state.menuTime -= 1;

  // Mouse parallax offset
  const mx = (state.mouseX - 0.5) * MOUSE_INFLUENCE;
  const my = (state.mouseY - 0.5) * MOUSE_INFLUENCE * 0.5;

  // Camera orbit
  const angle = state.orbitAngle + mx;
  const x = Math.cos(angle) * ORBIT_RADIUS + ORBIT_CENTER.x;
  const z = Math.sin(angle) * ORBIT_RADIUS + ORBIT_CENTER.z;
  const y = ORBIT_HEIGHT + my * 20;

  state.camera.position.set(x, y, z);
  state.camera.lookAt(ORBIT_CENTER);
  state.camera.rotation.x += LOOK_PITCH + my;

  // Update sky daylight
  const daylight = computeDaylight(state.menuTime);
  updateSky(state.sky, daylight, state.menuTime, dt);

  // Update sky color + fog
  const skyColor = getSkyColor(daylight);
  state.gl.setClearColor(skyColor);
  const fog = state.scene.fog as THREE.Fog;
  fog.color.copy(skyColor);

  // Sync sky camera
  state.skyCamera.quaternion.copy(state.camera.quaternion);
  state.skyCamera.fov = state.camera.fov;
  state.skyCamera.aspect = state.camera.aspect;
  state.skyCamera.updateProjectionMatrix();
}

function renderMenuPanorama(state: MenuPanoramaState): void {
  state.gl.clear(true, true, false);
  state.gl.render(state.skyScene, state.skyCamera);
  state.gl.clearDepth();
  state.gl.render(state.scene, state.camera);
}

function computeDaylight(time: number): number {
  const sunAngle = Math.cos(time * Math.PI * 2);
  return Math.max(0, Math.min(1, (sunAngle + 0.15) / 1.15));
}

// ── Terrain Generation ──────────────────────────────────────────────────────

function buildTerrain(scene: THREE.Scene): void {
  const noise2D = createNoise2D();

  // Generate heightmap
  const heights: number[][] = [];
  for (let x = 0; x < TERRAIN_SIZE; x++) {
    heights[x] = [];
    for (let z = 0; z < TERRAIN_SIZE; z++) {
      const nx = (x - TERRAIN_HALF) * SCALE;
      const nz = (z - TERRAIN_HALF) * SCALE;
      let h = noise2D(nx, nz) * 0.5 + 0.5;               // [0,1]
      h += (noise2D(nx * 2.3, nz * 2.3) * 0.5 + 0.5) * 0.35; // Octave 2
      h += (noise2D(nx * 5.1, nz * 5.1) * 0.5 + 0.5) * 0.15; // Octave 3
      heights[x][z] = Math.floor(h * 18) + 4; // Range ~4-30
    }
  }

  // Build mesh using merged geometry (instanced boxes)
  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const matrices: THREE.Matrix4[] = [];
  const colors: number[] = [];
  const treePositions: { x: number; y: number; z: number }[] = [];
  const _mat = new THREE.Matrix4();

  for (let x = 0; x < TERRAIN_SIZE; x++) {
    for (let z = 0; z < TERRAIN_SIZE; z++) {
      const h = heights[x][z];
      const wx = x - TERRAIN_HALF;
      const wz = z - TERRAIN_HALF;

      // Top block
      const col = getBlockColor(h, true);
      _mat.makeTranslation(wx, h, wz);
      matrices.push(_mat.clone());
      colors.push(col.r, col.g, col.b);

      // Fill down a few layers for depth
      const fillDepth = Math.min(3, h);
      for (let dy = 1; dy <= fillDepth; dy++) {
        const sideCol = getBlockColor(h, false, dy);
        _mat.makeTranslation(wx, h - dy, wz);
        matrices.push(_mat.clone());
        colors.push(sideCol.r, sideCol.g, sideCol.b);
      }

      // Water
      if (h < WATER_LEVEL) {
        _mat.makeTranslation(wx, WATER_LEVEL, wz);
        matrices.push(_mat.clone());
        colors.push(COL_WATER.r, COL_WATER.g, COL_WATER.b);
      }

      // Trees — sparse, only on grass, not on edges
      if (
        h > WATER_LEVEL + 1 && h < 22 &&
        x > 4 && x < TERRAIN_SIZE - 4 &&
        z > 4 && z < TERRAIN_SIZE - 4 &&
        noise2D(wx * 0.4, wz * 0.4) > 0.55 &&
        Math.random() < 0.15
      ) {
        treePositions.push({ x: wx, y: h + 1, z: wz });
      }
    }
  }

  // Build trees
  for (const t of treePositions) {
    const trunkH = 4 + Math.floor(Math.random() * 3);
    for (let dy = 0; dy < trunkH; dy++) {
      _mat.makeTranslation(t.x, t.y + dy, t.z);
      matrices.push(_mat.clone());
      colors.push(COL_LOG.r, COL_LOG.g, COL_LOG.b);
    }
    // Leaves sphere
    const leafY = t.y + trunkH;
    for (let lx = -2; lx <= 2; lx++) {
      for (let lz = -2; lz <= 2; lz++) {
        for (let ly = -1; ly <= 2; ly++) {
          const dist = Math.abs(lx) + Math.abs(lz) + Math.abs(ly);
          if (dist > 3) continue;
          if (lx === 0 && lz === 0 && ly < 0) continue; // trunk area
          _mat.makeTranslation(t.x + lx, leafY + ly, t.z + lz);
          matrices.push(_mat.clone());
          // Slight color variation
          const v = 0.9 + Math.random() * 0.2;
          colors.push(COL_LEAVES.r * v, COL_LEAVES.g * v, COL_LEAVES.b * v);
        }
      }
    }
  }

  // Create instanced mesh
  const count = matrices.length;
  const merged = new THREE.InstancedMesh(blockGeo, new THREE.MeshLambertMaterial({ vertexColors: false }), count);
  const colorAttr = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    merged.setMatrixAt(i, matrices[i]);
    colorAttr[i * 3] = colors[i * 3];
    colorAttr[i * 3 + 1] = colors[i * 3 + 1];
    colorAttr[i * 3 + 2] = colors[i * 3 + 2];
  }

  // Use per-instance color
  merged.instanceColor = new THREE.InstancedBufferAttribute(colorAttr, 3);
  merged.instanceMatrix.needsUpdate = true;
  merged.castShadow = false;
  merged.receiveShadow = false;

  scene.add(merged);
}

function getBlockColor(height: number, isTop: boolean, depth = 0): THREE.Color {
  if (height >= 26) return COL_SNOW;
  if (height <= WATER_LEVEL) return COL_SAND;
  if (height <= WATER_LEVEL + 1) return COL_SAND;
  if (!isTop) {
    return depth >= 3 ? COL_STONE : COL_DIRT;
  }
  return COL_GRASS_TOP;
}

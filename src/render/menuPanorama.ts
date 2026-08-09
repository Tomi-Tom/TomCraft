/**
 * @file menuPanorama.ts
 * @description Orbiting main-menu panorama with sky cycle, generated terrain and drifting particles
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { createSkyObjects, updateSky, type SkyState } from './sky/skyRenderer';
import { getSkyColor } from './sky/skyColors';
import { buildTerrain } from './menuTerrainGen';
import { createMenuParticles, updateMenuParticles, type MenuParticles } from './menuParticles';

const ORBIT_RADIUS = 55;
const ORBIT_HEIGHT = 45;
const ORBIT_SPEED = 0.025;
const ORBIT_CENTER = new THREE.Vector3(0, 18, 0);
const LOOK_PITCH = -0.12;
const MOUSE_INFLUENCE = 0.02;

export interface MenuPanoramaState {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  skyScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  skyCamera: THREE.PerspectiveCamera;
  sky: SkyState;
  particles: MenuParticles;
  orbitAngle: number;
  menuTime: number;
  mouseX: number;
  mouseY: number;
  frameId: number;
  lastTime: number;
  active: boolean;
  cleanups: (() => void)[];
}

function initScenes(canvas: HTMLCanvasElement): {
  gl: THREE.WebGLRenderer;
  scene: THREE.Scene;
  skyScene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  skyCamera: THREE.PerspectiveCamera;
} {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false });
  gl.setSize(window.innerWidth, window.innerHeight);
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  gl.setClearColor(0x9ecadb);
  gl.autoClear = false;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x9ecadb, 80, 200);
  const skyScene = new THREE.Scene();
  const aspect = window.innerWidth / window.innerHeight;
  const camera = new THREE.PerspectiveCamera(70, aspect, 0.5, 400);
  const skyCamera = new THREE.PerspectiveCamera(70, aspect, 0.1, 600);
  scene.add(new THREE.AmbientLight(0xfff5e0, 0.6));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(80, 200, 60);
  scene.add(sun);
  return { gl, scene, skyScene, camera, skyCamera };
}

function bindResizeListener(
  gl: THREE.WebGLRenderer,
  camera: THREE.PerspectiveCamera,
  skyCamera: THREE.PerspectiveCamera,
  cleanups: (() => void)[],
): void {
  const onResize = (): void => {
    gl.setSize(window.innerWidth, window.innerHeight);
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    skyCamera.aspect = camera.aspect;
    skyCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);
  cleanups.push(() => window.removeEventListener('resize', onResize));
}

function bindMouseListener(state: MenuPanoramaState): void {
  const onMouse = (e: MouseEvent): void => {
    state.mouseX = e.clientX / window.innerWidth;
    state.mouseY = e.clientY / window.innerHeight;
  };
  document.addEventListener('mousemove', onMouse);
  state.cleanups.push(() => document.removeEventListener('mousemove', onMouse));
}

export function createMenuPanorama(canvas: HTMLCanvasElement): MenuPanoramaState {
  const { gl, scene, skyScene, camera, skyCamera } = initScenes(canvas);
  const sky = createSkyObjects(skyScene);
  buildTerrain(scene);
  const particles = createMenuParticles(scene);
  const cleanups: (() => void)[] = [];
  bindResizeListener(gl, camera, skyCamera, cleanups);
  const state: MenuPanoramaState = {
    gl,
    scene,
    skyScene,
    camera,
    skyCamera,
    sky,
    particles,
    orbitAngle: Math.random() * Math.PI * 2,
    menuTime: 0.15,
    mouseX: 0.5,
    mouseY: 0.5,
    frameId: 0,
    lastTime: 0,
    active: false,
    cleanups,
  };
  bindMouseListener(state);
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

function computeDaylight(time: number): number {
  const sunAngle = Math.cos(time * Math.PI * 2);
  return Math.max(0, Math.min(1, (sunAngle + 0.15) / 1.15));
}

function updateMenuPanorama(state: MenuPanoramaState, dt: number): void {
  state.orbitAngle += ORBIT_SPEED * dt;
  state.menuTime += dt * 0.008;
  if (state.menuTime > 1) state.menuTime -= 1;
  const mx = (state.mouseX - 0.5) * MOUSE_INFLUENCE;
  const my = (state.mouseY - 0.5) * MOUSE_INFLUENCE * 0.5;
  const angle = state.orbitAngle + mx;
  state.camera.position.set(
    Math.cos(angle) * ORBIT_RADIUS + ORBIT_CENTER.x,
    ORBIT_HEIGHT + my * 20,
    Math.sin(angle) * ORBIT_RADIUS + ORBIT_CENTER.z,
  );
  state.camera.lookAt(ORBIT_CENTER);
  state.camera.rotation.x += LOOK_PITCH + my;
  const daylight = computeDaylight(state.menuTime);
  updateSky(state.sky, daylight, state.menuTime, dt);
  const skyColor = getSkyColor(daylight);
  state.gl.setClearColor(skyColor);
  (state.scene.fog as THREE.Fog).color.copy(skyColor);
  state.skyCamera.quaternion.copy(state.camera.quaternion);
  state.skyCamera.fov = state.camera.fov;
  state.skyCamera.aspect = state.camera.aspect;
  state.skyCamera.updateProjectionMatrix();
  updateMenuParticles(state.particles, dt);
}

function renderMenuPanorama(state: MenuPanoramaState): void {
  state.gl.clear(true, true, false);
  state.gl.render(state.skyScene, state.skyCamera);
  state.gl.clearDepth();
  state.gl.render(state.scene, state.camera);
}

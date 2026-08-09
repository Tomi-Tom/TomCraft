/**
 * @file sceneManager.ts
 * @description World and sky scenes with shadowed sun, plus daylight-driven fog, ambient tint and sun placement
 * @author Tomi-Tom
 */

import * as THREE from 'three';

export interface SceneManagerState {
  worldScene: THREE.Scene;
  skyScene: THREE.Scene;
  skyCamera: THREE.PerspectiveCamera;
  ambientLight: THREE.AmbientLight;
  sunLight: THREE.DirectionalLight;
}

export function createScenes(): SceneManagerState {
  const worldScene = createWorldScene();
  const skyScene = new THREE.Scene();
  const skyCamera = createSkyCamera();
  const { ambientLight, sunLight } = createLights(worldScene);

  return { worldScene, skyScene, skyCamera, ambientLight, sunLight };
}

function createWorldScene(): THREE.Scene {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x87ceeb, 60, 130);
  return scene;
}

function createSkyCamera(): THREE.PerspectiveCamera {
  const cam = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 600);
  return cam;
}

function createLights(scene: THREE.Scene): {
  ambientLight: THREE.AmbientLight;
  sunLight: THREE.DirectionalLight;
} {
  const ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
  const sunLight = new THREE.DirectionalLight(0xffffff, 0.8);
  setupShadowMap(sunLight);
  sunLight.position.set(60, 200, 60);
  scene.add(ambientLight, sunLight, sunLight.target);
  return { ambientLight, sunLight };
}

function setupShadowMap(light: THREE.DirectionalLight): void {
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.near = 1;
  light.shadow.camera.far = 400;
  light.shadow.camera.left = -60;
  light.shadow.camera.right = 60;
  light.shadow.camera.top = 60;
  light.shadow.camera.bottom = -60;
  light.shadow.bias = -0.0008;
  light.shadow.normalBias = 0.03;
  light.shadow.radius = 3;
}

export function updateSceneLighting(
  state: SceneManagerState,
  daylight: number,
  fogColor: THREE.Color,
  renderDist = 4,
): void {
  const fog = state.worldScene.fog as THREE.Fog;
  fog.color.copy(fogColor);
  // Fog adapts to render distance (16 blocks per chunk)
  const maxDist = renderDist * 16;
  const fogScale = daylight > 0.5 ? 1.0 : daylight > 0.2 ? 0.8 : 0.65;
  fog.near = maxDist * 0.5 + (1 - daylight) * 15;
  fog.far = (maxDist * 0.9 + daylight * maxDist * 0.1) * fogScale;
  // Ambient: minimum 0.4 at night so the world is always clearly visible
  state.ambientLight.intensity = 0.55 + daylight * 0.25;
  // Tint: warm orange during day, cool blue-white moonlight at night
  const sunsetBlend = daylight >= 0.2 && daylight <= 0.4 ? 1 - Math.abs(daylight - 0.3) / 0.1 : 0;
  const nightBlend = daylight < 0.15 ? 1 - daylight / 0.15 : 0;
  const ar = 1 + sunsetBlend * 0.15 - nightBlend * 0.12;
  const ag = 1 - sunsetBlend * 0.1 + nightBlend * 0.02;
  const ab = 1 - sunsetBlend * 0.25 + nightBlend * 0.18;
  state.ambientLight.color.setRGB(ar, ag, ab);
  // Sun: warm yellow-orange tint during day
  // Moon: cool blue-white at night, weaker but still visible
  const moonIntensity = 0.45;
  state.sunLight.intensity = Math.max(moonIntensity, daylight * 0.85);
  if (daylight > 0.3) {
    // Daytime: warm yellow-orange sun
    state.sunLight.color.setRGB(1.05, 0.95, 0.82);
  } else if (daylight < 0.1) {
    // Night: cool blue-white moonlight
    state.sunLight.color.setRGB(0.7, 0.75, 0.95);
  } else {
    // Transition: lerp between moon and sun colors
    const t = (daylight - 0.1) / 0.2;
    state.sunLight.color.setRGB(0.7 + t * 0.35, 0.75 + t * 0.2, 0.95 - t * 0.13);
  }
}

export function updateSunPosition(
  state: SceneManagerState,
  cameraPos: THREE.Vector3,
  sdx: number,
  sdy: number,
  sdz: number,
): void {
  const len = Math.sqrt(sdx * sdx + sdy * sdy + sdz * sdz);
  const SD = 180;
  state.sunLight.position.set(
    cameraPos.x + (sdx / len) * SD,
    cameraPos.y + (sdy / len) * SD,
    cameraPos.z + (sdz / len) * SD,
  );
  state.sunLight.target.position.copy(cameraPos);
  state.sunLight.target.updateMatrixWorld();
}

export function handleSkyResize(state: SceneManagerState): () => void {
  const onResize = (): void => {
    state.skyCamera.aspect = window.innerWidth / window.innerHeight;
    state.skyCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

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
  // Ambient stays moderate at night, brighter during day (synced with sky)
  state.ambientLight.intensity = 0.12 + daylight * 0.45;
  // Tint ambient: orange at sunrise/sunset, blue moonlight at night
  const sunsetBlend = daylight >= 0.2 && daylight <= 0.4 ? 1 - Math.abs(daylight - 0.3) / 0.1 : 0;
  const nightBlend = daylight < 0.1 ? 1 - daylight / 0.1 : 0;
  const r = 1 + sunsetBlend * 0.15 - nightBlend * 0.15;
  const g = 1 - sunsetBlend * 0.1 - nightBlend * 0.1;
  const b = 1 - sunsetBlend * 0.25 + nightBlend * 0.2;
  state.ambientLight.color.setRGB(r, g, b);
  // Sun/moon intensity — smoother transition matching sky brightness
  state.sunLight.intensity = Math.max(0.08, daylight * 0.85);
  // Warm sun color during day, cool blue-ish moonlight at night
  const warmth = Math.max(0, daylight - 0.3) / 0.7;
  state.sunLight.color.setRGB(0.6 + warmth * 0.4, 0.6 + warmth * 0.35, 0.7 + warmth * 0.1);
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

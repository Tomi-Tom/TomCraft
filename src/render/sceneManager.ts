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
  const cam = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    600,
  );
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
  light.shadow.camera.far = 500;
  light.shadow.camera.left = -100;
  light.shadow.camera.right = 100;
  light.shadow.camera.top = 100;
  light.shadow.camera.bottom = -100;
  light.shadow.bias = -0.0008;
  light.shadow.normalBias = 0.02;
}

export function updateSceneLighting(
  state: SceneManagerState,
  daylight: number,
  fogColor: THREE.Color,
): void {
  const fog = state.worldScene.fog as THREE.Fog;
  fog.color.copy(fogColor);
  state.ambientLight.intensity = 0.08 + daylight * 0.45;
  state.sunLight.intensity = daylight * 0.85;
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

export function handleSkyResize(
  state: SceneManagerState,
): () => void {
  const onResize = (): void => {
    state.skyCamera.aspect = window.innerWidth / window.innerHeight;
    state.skyCamera.updateProjectionMatrix();
  };
  window.addEventListener('resize', onResize);
  return () => window.removeEventListener('resize', onResize);
}

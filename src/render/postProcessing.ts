/**
 * @file postProcessing.ts
 * @description God-rays pass rendering scene plus depth to a target, then a fullscreen quad from sun screen pos
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import { beginFrameStats } from './renderer';
import godRaysVert from './shaders/godrays.vert.glsl';
import godRaysFrag from './shaders/godrays.frag.glsl';

export interface PostProcessingState {
  sceneRT: THREE.WebGLRenderTarget;
  godRaysMaterial: THREE.ShaderMaterial;
  quad: THREE.Mesh;
  quadScene: THREE.Scene;
  quadCamera: THREE.OrthographicCamera;
  enabled: boolean;
}

function createRenderTargets(w: number, h: number): THREE.WebGLRenderTarget {
  const rt = new THREE.WebGLRenderTarget(w, h, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
  });
  rt.depthTexture = new THREE.DepthTexture(w, h);
  rt.depthTexture.type = THREE.UnsignedIntType;
  return rt;
}

function createGodRaysMaterial(w: number, h: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: godRaysVert,
    fragmentShader: godRaysFrag,
    uniforms: {
      tScene: { value: null as THREE.Texture | null },
      tDepth: { value: null as THREE.Texture | null },
      uSunScreenPos: { value: new THREE.Vector2(0.5, 0.5) },
      uDaylight: { value: 1.0 },
      uIntensity: { value: 1.0 },
      uResolution: { value: new THREE.Vector2(w, h) },
    },
    depthTest: false,
    depthWrite: false,
  });
}

export function createPostProcessing(gl: THREE.WebGLRenderer): PostProcessingState {
  const w = gl.domElement.width,
    h = gl.domElement.height;
  const quadGeo = new THREE.PlaneGeometry(2, 2);
  const godRaysMaterial = createGodRaysMaterial(w, h);
  const quad = new THREE.Mesh(quadGeo, godRaysMaterial);
  const quadScene = new THREE.Scene();
  quadScene.add(quad);
  return {
    sceneRT: createRenderTargets(w, h),
    godRaysMaterial,
    quad,
    quadScene,
    quadCamera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    enabled: true,
  };
}

export function updatePostProcessingSize(pp: PostProcessingState, w: number, h: number): void {
  pp.sceneRT.setSize(w, h);
  pp.godRaysMaterial.uniforms['uResolution'].value.set(w, h);
}

const _sunPos = new THREE.Vector3();
const _sunScreen = new THREE.Vector2();

function sunToScreen(sunDir: THREE.Vector3, camera: THREE.PerspectiveCamera): THREE.Vector2 {
  _sunPos.copy(sunDir).multiplyScalar(500).add(camera.position);
  const ndc = _sunPos.project(camera);
  _sunScreen.set(ndc.x * 0.5 + 0.5, ndc.y * 0.5 + 0.5);
  return _sunScreen;
}

function renderSceneToRT(
  pp: PostProcessingState,
  gl: THREE.WebGLRenderer,
  skyScene: THREE.Scene,
  skyCamera: THREE.PerspectiveCamera,
  worldScene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
): void {
  gl.setRenderTarget(pp.sceneRT);
  gl.clear(true, true, true);
  gl.render(skyScene, skyCamera);
  gl.clearDepth();
  gl.render(worldScene, camera);
}

export function renderWithPostProcessing(
  pp: PostProcessingState,
  gl: THREE.WebGLRenderer,
  skyScene: THREE.Scene,
  skyCamera: THREE.PerspectiveCamera,
  worldScene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  hudScene: THREE.Scene | undefined,
  hudCamera: THREE.PerspectiveCamera | undefined,
  sunDirection: THREE.Vector3,
  daylight: number,
): void {
  if (!pp.enabled) return;
  beginFrameStats(gl);
  renderSceneToRT(pp, gl, skyScene, skyCamera, worldScene, camera);
  const sunScreen = sunToScreen(sunDirection, camera);
  const u = pp.godRaysMaterial.uniforms;
  u['tScene'].value = pp.sceneRT.texture;
  u['tDepth'].value = pp.sceneRT.depthTexture;
  u['uSunScreenPos'].value.copy(sunScreen);
  u['uDaylight'].value = daylight;
  pp.quad.material = pp.godRaysMaterial;
  gl.setRenderTarget(null);
  gl.clear(true, true, false);
  gl.render(pp.quadScene, pp.quadCamera);
  if (hudScene && hudCamera) {
    gl.clearDepth();
    gl.render(hudScene, hudCamera);
  }
}

export function disposePostProcessing(pp: PostProcessingState): void {
  pp.sceneRT.dispose();
  pp.godRaysMaterial.dispose();
  (pp.quad.geometry as THREE.PlaneGeometry).dispose();
}

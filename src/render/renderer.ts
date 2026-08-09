/**
 * @file renderer.ts
 * @description WebGL renderer setup and multi-pass frame draw (sky, world, HUD) with frustum and clear color
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { SceneManagerState } from './sceneManager';

export interface RendererState {
  gl: THREE.WebGLRenderer;
  scenes: SceneManagerState;
  frustum: THREE.Frustum;
  projMat: THREE.Matrix4;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  scenes: SceneManagerState,
): RendererState {
  const gl = new THREE.WebGLRenderer({ canvas, antialias: false });
  gl.setSize(window.innerWidth, window.innerHeight);
  gl.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  gl.setClearColor(0x87ceeb);
  gl.autoClear = false;
  gl.shadowMap.enabled = true;
  // PCFSoftShadowMap is deprecated as of three r183 and now falls back to
  // PCFShadowMap anyway (which became soft); naming it directly avoids the
  // per-session deprecation warning without changing what is rendered.
  gl.shadowMap.type = THREE.PCFShadowMap;
  // A frame is several render() passes (sky, world, HUD, post-processing) and
  // three resets its counters on each one, so info would only ever describe the
  // last pass. Reset once per frame instead, in beginFrameStats().
  gl.info.autoReset = false;

  setupResize(gl);

  return {
    gl,
    scenes,
    frustum: new THREE.Frustum(),
    projMat: new THREE.Matrix4(),
  };
}

function setupResize(gl: THREE.WebGLRenderer): void {
  window.addEventListener('resize', () => {
    gl.setSize(window.innerWidth, window.innerHeight);
    // Post-processing resize handled via updatePostProcessingSize call
  });
}

/**
 * Zero the renderer counters for a new frame.
 *
 * Must be called once, before the frame's first render pass, so `gl.info`
 * accumulates the totals for the whole frame rather than the last pass alone.
 */
export function beginFrameStats(gl: THREE.WebGLRenderer): void {
  gl.info.reset();
}

export function renderFrame(
  state: RendererState,
  camera: THREE.PerspectiveCamera,
  hudScene?: THREE.Scene,
  hudCamera?: THREE.PerspectiveCamera,
): void {
  beginFrameStats(state.gl);
  syncSkyCamera(state.scenes, camera);
  state.gl.clear(true, true, false);
  state.gl.render(state.scenes.skyScene, state.scenes.skyCamera);
  state.gl.clearDepth();
  state.gl.render(state.scenes.worldScene, camera);
  if (hudScene && hudCamera) {
    state.gl.clearDepth();
    state.gl.render(hudScene, hudCamera);
  }
}

export function syncSkyCamera(scenes: SceneManagerState, camera: THREE.PerspectiveCamera): void {
  scenes.skyCamera.quaternion.copy(camera.quaternion);
  scenes.skyCamera.fov = camera.fov;
  scenes.skyCamera.aspect = camera.aspect;
  scenes.skyCamera.updateProjectionMatrix();
}

export function updateClearColor(state: RendererState, color: THREE.Color): void {
  state.gl.setClearColor(color);
}

export function updateFrustum(state: RendererState, camera: THREE.PerspectiveCamera): void {
  state.projMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  state.frustum.setFromProjectionMatrix(state.projMat);
}

export function setShadowsEnabled(state: RendererState, enabled: boolean): void {
  state.gl.shadowMap.enabled = enabled;
  state.scenes.sunLight.castShadow = enabled;
}

export function disposeRenderer(state: RendererState): void {
  state.gl.dispose();
}

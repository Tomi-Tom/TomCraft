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
  /**
   * Mirror of `gl.shadowMap.enabled`, kept here because the per-frame sky pass
   * also drives `sunLight.castShadow` (from the daylight factor) and has to AND
   * the two together — see updateSkyFrame in gameRenderer.
   */
  shadowsEnabled: boolean;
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
    shadowsEnabled: true,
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

/**
 * Toggle shadow rendering.
 *
 * Only the renderer flag is set here. `sunLight.castShadow` used to be forced
 * to `enabled` too, but updateSkyFrame rewrites it from the daylight factor on
 * every frame, so the setting was undone one frame later: in broad daylight
 * with shadows off we ended up with `shadowMap.enabled === false` AND
 * `castShadow === true`. three never defines USE_SHADOWMAP in that state while
 * NUM_DIR_LIGHT_SHADOWS still counts the light, and the terrain and water
 * shaders fail to compile (getShadow / directionalShadowMap undeclared).
 *
 * The flag is stored on the state instead, and updateSkyFrame ANDs it with the
 * daylight test so both flags can only ever move together. Clearing castShadow
 * on the way down keeps that invariant during the frame the setting changes;
 * on the way up the light stays off until the next sky update, which is the
 * harmless half of the pair (USE_SHADOWMAP with zero shadow-casting lights).
 */
export function setShadowsEnabled(state: RendererState, enabled: boolean): void {
  state.shadowsEnabled = enabled;
  state.gl.shadowMap.enabled = enabled;
  if (!enabled) state.scenes.sunLight.castShadow = false;
}

/** Below this daylight factor the sun is too low to be worth a shadow pass. */
const SHADOW_DAYLIGHT_THRESHOLD = 0.05;

/**
 * Whether the sun should cast this frame. The only place the rule lives, so
 * `sunLight.castShadow` can never contradict `gl.shadowMap.enabled`.
 */
export function sunCastsShadow(state: RendererState, daylight: number): boolean {
  return state.shadowsEnabled && daylight > SHADOW_DAYLIGHT_THRESHOLD;
}

export function disposeRenderer(state: RendererState): void {
  state.gl.dispose();
}

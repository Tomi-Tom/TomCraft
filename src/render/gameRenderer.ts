/**
 * @file gameRenderer.ts
 * @description Per-frame orchestration of render systems, sky, underwater fog, post-processing and HUD
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { SceneManagerState } from './sceneManager';
import type { RendererState } from './renderer';
import type { ChunkMeshManagerState } from './chunkMeshManager';
import type { BlockHighlightState } from './effects/blockHighlight';
import type { ParticleSystemState } from './effects/particles';
import { type BlockLightState, resetBlockLights } from './effects/blockLights';
import type { AmbientEffectsState } from './effects/ambientEffects';
import type { WeatherState } from './effects/weatherSystem';
import type { SkyState } from './sky/skyRenderer';
import type { RenderSystemState } from './systems/renderSystem';
import type { MobRenderState } from './systems/mobRenderSystem';
import type { ItemDropRenderState } from './systems/itemDropRenderer';
import type { FallingBlockRenderState } from './systems/fallingBlockRenderer';
import { updateSceneLighting, updateSunPosition } from './sceneManager';
import {
  renderFrame,
  updateFrustum,
  updateClearColor,
  syncSkyCamera,
  sunCastsShadow,
} from './renderer';
import { processPendingMeshes, updateChunkFades, clearAllChunkMeshes } from './chunkMeshManager';
import { updateLodLevels } from './chunkLod';
import { getFlashIntensity } from './effects/weatherSystem';
import { updateEffects } from './renderEffectsUpdate';
import { updateSky as updateSkyObj, getSunDirection, getSkyColor } from './sky/skyRenderer';
import { updateRenderSystem, initPlayerModel } from './systems/renderSystem';
import { ensurePlayerPreview, updatePlayerPreview } from './systems/playerPreview';
import { updateMobRenderSystem, disposeMobRenderSystem } from './systems/mobRenderSystem';
import { updateItemDropRenderer, resetItemDropRenderer } from './systems/itemDropRenderer';
import {
  updateFallingBlockRenderer,
  resetFallingBlockRenderer,
} from './systems/fallingBlockRenderer';
import { type FirstPersonHandState } from './systems/firstPersonHand';
// Phase 2.8 todo: these gameplay imports leak gameplay-state into the render
// layer. The clean fix is to inject (daylight, time, hotbarSlot, sprint, crouch)
// into drawFrame as a `RenderInputs` interface, but that means re-typing every
// path that constructs RenderInputs. Tracked in the Phase 2 plan.
import { getDaylightFactor, getGameTime } from '../gameplay/systems/dayNightSystem';
import { inputState } from '../gameplay/components/inputState';
import { updateHud } from '../ui/hud';
import { updateMinimap } from '../ui/minimap';
import { HotbarUI } from '../ui/hotbar';
import {
  type PostProcessingState,
  renderWithPostProcessing,
  updatePostProcessingSize,
} from './postProcessing';
import { flushShaderUniforms } from './shaderUniforms';
import {
  isPlayerUnderwater,
  applyUnderwaterEffect,
  isPlayerInLava,
  updateLavaOverlay,
} from './underwaterEffect';

export interface RenderSystems {
  scenes: SceneManagerState;
  rdr: RendererState;
  material: THREE.ShaderMaterial;
  waterMaterial: THREE.ShaderMaterial;
  cmm: ChunkMeshManagerState;
  hl: BlockHighlightState;
  particles: ParticleSystemState;
  ambient: AmbientEffectsState;
  weather: WeatherState;
  sky: SkyState;
  rSys: RenderSystemState;
  mrSys: MobRenderState;
  idSys: ItemDropRenderState;
  fbSys: FallingBlockRenderState;
  hotbar: HotbarUI;
  hand: FirstPersonHandState;
  postFx: PostProcessingState;
  sunDir: THREE.Vector3;
  renderDist: number;
  blockLights: BlockLightState;
}

function updateSystems(
  rs: RenderSystems,
  ecs: EcsWorld,
  dt: number,
  playerPos?: { x: number; y: number; z: number },
  cm?: ChunkManager,
): void {
  processPendingMeshes(
    rs.cmm,
    rs.scenes.worldScene,
    rs.material,
    rs.waterMaterial,
    playerPos,
    rs.rdr.frustum,
  );
  updateChunkFades(rs.cmm, dt);
  updateSkyFrame(rs, dt, playerPos);
  if (!rs.rSys.playerModel) initPlayerModel(rs.rSys, rs.scenes.worldScene);
  updateRenderSystem(rs.rSys, ecs, dt, cm);
  updateMobRenderSystem(rs.mrSys, ecs, dt, rs.rdr.frustum);
  updateItemDropRenderer(rs.idSys, ecs, dt);
  updateFallingBlockRenderer(rs.fbSys, ecs);
  updateEffects(rs, ecs, dt, playerPos, cm);
}

function renderScene(rs: RenderSystems): void {
  updateFrustum(rs.rdr, rs.rSys.camera);
  const handScene = inputState.thirdPerson ? undefined : rs.hand.scene;
  const handCam = inputState.thirdPerson ? undefined : rs.hand.camera;
  const { width: w, height: h } = rs.rdr.gl.domElement;
  if (rs.postFx.sceneRT.width !== w || rs.postFx.sceneRT.height !== h)
    updatePostProcessingSize(rs.postFx, w, h);
  if (rs.postFx.enabled) {
    syncSkyCamera(rs.scenes, rs.rSys.camera);
    renderWithPostProcessing(
      rs.postFx,
      rs.rdr.gl,
      rs.scenes.skyScene,
      rs.scenes.skyCamera,
      rs.scenes.worldScene,
      rs.rSys.camera,
      handScene,
      handCam,
      rs.sunDir,
      getDaylightFactor(),
    );
  } else {
    renderFrame(rs.rdr, rs.rSys.camera, handScene, handCam);
  }
}

export function drawFrame(
  rs: RenderSystems,
  ecs: EcsWorld,
  cm: ChunkManager,
  dt: number,
  playerPos: { x: number; y: number; z: number } | undefined,
): void {
  if (playerPos && cm) updateLodLevels(rs.cmm, cm, playerPos);
  updateSystems(rs, ecs, dt, playerPos, cm);
  // Apply underwater/lava fog AFTER updateSkyFrame resets fog to normal
  const uw = playerPos ? isPlayerUnderwater(cm, playerPos) : false;
  applyUnderwaterEffect(rs, uw, dt);
  updateLavaOverlay(playerPos ? isPlayerInLava(cm, playerPos) : false);
  renderScene(rs);
  ensurePlayerPreview();
  updatePlayerPreview(dt);
  rs.hotbar.update(dt, ecs);
  updateHud(ecs, cm, dt, inputState.sprint, inputState.crouch);
  if (playerPos) updateMinimap(cm, playerPos.x, playerPos.z, dt);
}

function updateSkyFrame(
  rs: RenderSystems,
  dt: number,
  pp: { x: number; y: number; z: number } | undefined,
): void {
  const dl = getDaylightFactor(),
    time = getGameTime();
  const [sdx, sdy, sdz] = getSunDirection(time);
  const fog = getSkyColor(dl).clone();
  updateSkyObj(rs.sky, dl, time, dt);
  updateSceneLighting(rs.scenes, dl, fog, rs.renderDist ?? 4);
  if (pp) updateSunPosition(rs.scenes, new THREE.Vector3(pp.x, pp.y + 1.6, pp.z), sdx, sdy, sdz);
  rs.sunDir.set(sdx, sdy, sdz).normalize();
  flushShaderUniforms(rs, fog, rs.scenes.worldScene.fog as THREE.Fog, dl, dt);
  updateClearColor(rs.rdr, fog);
  applySunShadow(rs, dl);
  if (getFlashIntensity() > 0) rs.scenes.ambientLight.intensity = 2.0;
}

/**
 * Point the sun's shadow casting at the current daylight, without ever
 * contradicting the shadow setting.
 *
 * Extracted from updateSkyFrame so the wiring itself is testable: this line
 * used to read the daylight directly, which undid setShadowsEnabled one frame
 * after the setting changed and left castShadow on with gl.shadowMap.enabled
 * off — the one combination three cannot compile.
 */
export function applySunShadow(rs: RenderSystems, daylight: number): void {
  rs.scenes.sunLight.castShadow = sunCastsShadow(rs.rdr, daylight);
}

/**
 * Clear everything a play session put on screen, leaving the render systems
 * ready for the next one.
 *
 * This used to be a full teardown, which was wrong: RenderSystems is built
 * once, in the Game constructor, and one Game serves every session. Disposing
 * meant a second world rendered into a gutted engine — no terrain at all,
 * because disposeAll also unsubscribed the chunk mesh manager from
 * 'ChunkMeshed', plus no rain, no block lights, no held item and no item
 * drops, since their meshes and materials were destroyed and never rebuilt.
 *
 * So: drop per-session content (chunk meshes, mobs, drops, falling blocks) and
 * leave the permanent scene fixtures — weather, ambient effects, the block
 * light pool, the hand scene, the post-processing target — in place.
 *
 * The block light pool is the one fixture that also carries session content:
 * its 16 lights sit on the previous world's torches, so it is parked and
 * rearmed rather than left untouched.
 */
export function resetRenderSystems(rs: RenderSystems): void {
  clearAllChunkMeshes(rs.cmm, rs.scenes.worldScene);
  disposeMobRenderSystem(rs.mrSys);
  resetItemDropRenderer(rs.idSys);
  resetFallingBlockRenderer(rs.fbSys);
  resetBlockLights(rs.blockLights);
  rs.hotbar.reset();
}

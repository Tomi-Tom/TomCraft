import * as THREE from 'three';
import type { EcsWorld } from '../core/ecs/world';
import type { ChunkManager } from '../world/chunk/chunkManager';
import type { SceneManagerState } from './sceneManager';
import type { RendererState } from './renderer';
import type { ChunkMeshManagerState } from './chunkMeshManager';
import type { BlockHighlightState } from './effects/blockHighlight';
import type { ParticleSystemState } from './effects/particles';
import type { BlockLightState } from './effects/blockLights';
import type { AmbientEffectsState } from './effects/ambientEffects';
import type { WeatherState } from './effects/weatherSystem';
import type { SkyState } from './sky/skyRenderer';
import type { RenderSystemState } from './systems/renderSystem';
import type { MobRenderState } from './systems/mobRenderSystem';
import type { ItemDropRenderState } from './systems/itemDropRenderer';
import type { FallingBlockRenderState } from './systems/fallingBlockRenderer';
import { updateSceneLighting, updateSunPosition } from './sceneManager';
import { renderFrame, updateFrustum, updateClearColor, syncSkyCamera } from './renderer';
import { processPendingMeshes, disposeAll } from './chunkMeshManager';
import { updateHighlight } from './effects/blockHighlight';
import { updateParticles } from './effects/particles';
import { updateBlockLights, disposeBlockLights } from './effects/blockLights';
import { updateAmbientEffects, disposeAmbientEffects } from './effects/ambientEffects';
import {
  updateWeather,
  tryThunder,
  getFlashIntensity,
  disposeWeather,
} from './effects/weatherSystem';
import { updateSky as updateSkyObj, getSunDirection, getSkyColor } from './sky/skyRenderer';
import { updateRenderSystem, initPlayerModel } from './systems/renderSystem';
import { ensurePlayerPreview, updatePlayerPreview } from './systems/playerPreview';
import { updateMobRenderSystem, disposeMobRenderSystem } from './systems/mobRenderSystem';
import { updateItemDropRenderer, disposeItemDropRenderer } from './systems/itemDropRenderer';
import {
  updateFallingBlockRenderer,
  disposeFallingBlockRenderer,
} from './systems/fallingBlockRenderer';
import {
  type FirstPersonHandState,
  updateFirstPersonHand,
  disposeFirstPersonHand,
} from './systems/firstPersonHand';
import { getBreakProgress, getLookTarget } from '../gameplay/systems/blockInteraction';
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

// Dirty-flag cache — uniforms only uploaded when values change
let _lastFogNear = -1,
  _lastFogFar = -1,
  _lastDaylight = -1;
const _lastFogColor = new THREE.Color(-1, -1, -1);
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
  updateSkyFrame(rs, dt, playerPos);
  if (!rs.rSys.playerModel) initPlayerModel(rs.rSys, rs.scenes.worldScene);
  updateRenderSystem(rs.rSys, ecs, dt, cm);
  updateMobRenderSystem(rs.mrSys, ecs, dt, rs.rdr.frustum);
  updateItemDropRenderer(rs.idSys, ecs, dt);
  updateFallingBlockRenderer(rs.fbSys, ecs);
  updateHighlight(rs.hl, getLookTarget(), getBreakProgress());
  updateParticles(rs.particles, dt);
  if (playerPos) updateAmbientEffects(rs.ambient, dt, playerPos, getDaylightFactor());
  updateWeather(rs.weather, dt, playerPos, getDaylightFactor());
  tryThunder(rs.weather, dt);
  if (cm) updateBlockLights(rs.blockLights, cm, dt, playerPos);
  if (!inputState.thirdPerson) updateFirstPersonHand(rs.hand, ecs, dt);
  rs.hand.scene.visible = !inputState.thirdPerson;
}

function renderScene(rs: RenderSystems): void {
  updateFrustum(rs.rdr, rs.rSys.camera);
  const handScene = inputState.thirdPerson ? undefined : rs.hand.scene;
  const handCam = inputState.thirdPerson ? undefined : rs.hand.camera;
  const w = rs.rdr.gl.domElement.width,
    h = rs.rdr.gl.domElement.height;
  if (rs.postFx.sceneRT.width !== w || rs.postFx.sceneRT.height !== h) {
    updatePostProcessingSize(rs.postFx, w, h);
  }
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
  updateSystems(rs, ecs, dt, playerPos, cm);
  renderScene(rs);
  ensurePlayerPreview();
  updatePlayerPreview(dt);
  rs.hotbar.update(dt, ecs);
  updateHud(ecs, cm, dt, inputState.sprint, inputState.crouch);
  if (playerPos) updateMinimap(cm, playerPos.x, playerPos.z, dt);
}

function setUniform(rs: RenderSystems, key: string, val: number): void {
  rs.material.uniforms[key].value = val;
  rs.waterMaterial.uniforms[key].value = val;
}
function flushShaderUniforms(
  rs: RenderSystems,
  fog: THREE.Color,
  sceneFog: THREE.Fog,
  dl: number,
): void {
  if (!_lastFogColor.equals(fog)) {
    rs.material.uniforms['uFogColor'].value.copy(fog);
    rs.waterMaterial.uniforms['uFogColor'].value.copy(fog);
    _lastFogColor.copy(fog);
  }
  if (Math.abs(sceneFog.near - _lastFogNear) > 0.001) {
    setUniform(rs, 'uFogNear', sceneFog.near);
    _lastFogNear = sceneFog.near;
  }
  if (Math.abs(sceneFog.far - _lastFogFar) > 0.001) {
    setUniform(rs, 'uFogFar', sceneFog.far);
    _lastFogFar = sceneFog.far;
  }
  if (Math.abs(dl - _lastDaylight) > 0.001) {
    setUniform(rs, 'uDaylight', dl);
    _lastDaylight = dl;
  }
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
  flushShaderUniforms(rs, fog, rs.scenes.worldScene.fog as THREE.Fog, dl);
  updateClearColor(rs.rdr, fog);
  rs.scenes.sunLight.castShadow = dl > 0.05;
  const flash = getFlashIntensity();
  if (flash > 0) rs.scenes.ambientLight.intensity = 2.0;
}

export function disposeRenderSystems(rs: RenderSystems): void {
  disposeAll(rs.cmm, rs.scenes.worldScene);
  disposeAmbientEffects(rs.ambient, rs.scenes.worldScene);
  disposeWeather(rs.weather, rs.scenes.worldScene);
  disposeMobRenderSystem(rs.mrSys);
  disposeItemDropRenderer(rs.idSys);
  disposeFallingBlockRenderer(rs.fbSys);
  disposeFirstPersonHand(rs.hand);
  disposeBlockLights(rs.blockLights);
}

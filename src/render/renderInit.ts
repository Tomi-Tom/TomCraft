/**
 * @file renderInit.ts
 * @description Constructs and wires every render subsystem into a single RenderSystems bundle
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { EventBus } from '../core/events/eventBus';
import type { HotbarUI } from '../ui/hotbar';
import { createScenes } from './sceneManager';
import { createRenderer } from './renderer';
import { createCamera } from './camera';
import { createTerrainMaterial, createWaterMaterial } from './shaders/terrainMaterial';
import { createChunkMeshManager } from './chunkMeshManager';
import { createBlockHighlight } from './effects/blockHighlight';
import { createParticleSystem } from './effects/particles';
import { createAmbientEffects } from './effects/ambientEffects';
import { createWeatherSystem } from './effects/weatherSystem';
import { createSkyObjects } from './sky/skyRenderer';
import { createRenderSystem } from './systems/renderSystem';
import { createMobRenderSystem } from './systems/mobRenderSystem';
import { createItemDropRenderer } from './systems/itemDropRenderer';
import { createFallingBlockRenderer } from './systems/fallingBlockRenderer';
import { createFirstPersonHand } from './systems/firstPersonHand';
import { createPostProcessing } from './postProcessing';
import { createBlockLights } from './effects/blockLights';
import type { RenderSystems } from './gameRenderer';

export function initRenderSystems(
  canvas: HTMLCanvasElement,
  atlas: THREE.CanvasTexture,
  bus: EventBus,
  hotbar: HotbarUI,
): RenderSystems {
  const scenes = createScenes();
  const camera = createCamera(75);
  const material = createTerrainMaterial(atlas);
  const waterMaterial = createWaterMaterial(atlas);
  const rdr = createRenderer(canvas, scenes);
  return buildSystems(scenes, camera, material, waterMaterial, rdr, bus, atlas, hotbar);
}

function buildWorldSystems(
  ws: THREE.Scene,
  bus: EventBus,
  material: THREE.ShaderMaterial,
  atlas: THREE.CanvasTexture,
): Record<string, unknown> {
  return {
    cmm: createChunkMeshManager(bus, ws, material),
    hl: createBlockHighlight(ws),
    particles: createParticleSystem(ws),
    ambient: createAmbientEffects(ws),
    weather: createWeatherSystem(ws),
    mrSys: createMobRenderSystem(ws),
    idSys: createItemDropRenderer(ws, atlas),
    fbSys: createFallingBlockRenderer(ws, atlas),
    blockLights: createBlockLights(ws),
  };
}

type WorldOmit = Omit<
  RenderSystems,
  | 'scenes'
  | 'rdr'
  | 'material'
  | 'waterMaterial'
  | 'sky'
  | 'rSys'
  | 'hotbar'
  | 'hand'
  | 'postFx'
  | 'sunDir'
  | 'renderDist'
>;

function buildSystems(
  scenes: ReturnType<typeof createScenes>,
  camera: THREE.PerspectiveCamera,
  material: THREE.ShaderMaterial,
  waterMaterial: THREE.ShaderMaterial,
  rdr: ReturnType<typeof createRenderer>,
  bus: EventBus,
  atlas: THREE.CanvasTexture,
  hotbar: HotbarUI,
): RenderSystems {
  const world = buildWorldSystems(scenes.worldScene, bus, material, atlas) as WorldOmit;
  return {
    scenes,
    rdr,
    material,
    waterMaterial,
    ...world,
    sky: createSkyObjects(scenes.skyScene),
    rSys: createRenderSystem(camera),
    hotbar,
    hand: createFirstPersonHand(),
    postFx: createPostProcessing(rdr.gl),
    sunDir: new THREE.Vector3(0, 1, 0),
    renderDist: 6,
  };
}

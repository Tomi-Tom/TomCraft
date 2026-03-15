import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms, type Transform } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { syncCameraTransform } from '../camera';
import { inputState } from '../../gameplay/components/inputState';
import { buildPlayerModel, animatePlayerModel } from './playerModelBuilder';

const EYE_HEIGHT = 1.6;
const CROUCH_EYE_HEIGHT = 1.3;
const TP_DIST = 4.0;
const TP_HEIGHT = 1.5;

export interface RenderSystemState {
  camera: THREE.PerspectiveCamera;
  objects: Map<Entity, THREE.Object3D>;
  playerModel: THREE.Group | null;
  playerModelScene: THREE.Scene | null;
}

export function createRenderSystem(camera: THREE.PerspectiveCamera): RenderSystemState {
  return { camera, objects: new Map(), playerModel: null, playerModelScene: null };
}

export function initPlayerModel(state: RenderSystemState, scene: THREE.Scene): void {
  state.playerModel = buildPlayerModel();
  state.playerModel.visible = false;
  scene.add(state.playerModel);
  state.playerModelScene = scene;
}

export function updateRenderSystem(state: RenderSystemState, ecs: EcsWorld, dt: number): void {
  syncPlayerCamera(state, ecs, dt);
  syncEntityObjects(state, ecs);
}

function syncPlayerCamera(state: RenderSystemState, ecs: EcsWorld, dt: number): void {
  for (const entity of ecs.allEntities()) {
    if (!playerTags.has(entity)) continue;
    const t = transforms.get(entity);
    if (!t) continue;
    const eye = inputState.crouch ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    if (inputState.thirdPerson) {
      updateThirdPerson(state, t, eye, entity, dt);
    } else {
      syncCameraTransform(state.camera, t.x, t.y + eye, t.z, t.ry, t.rx);
      if (state.playerModel) state.playerModel.visible = false;
    }
    break;
  }
}

function updateThirdPerson(
  state: RenderSystemState,
  t: Transform,
  eye: number,
  entity: number,
  dt: number,
): void {
  // Camera behind player
  const camX = t.x + Math.sin(t.ry) * TP_DIST;
  const camZ = t.z + Math.cos(t.ry) * TP_DIST;
  const camY = t.y + eye + TP_HEIGHT;
  syncCameraTransform(state.camera, camX, camY, camZ, t.ry + Math.PI, -0.3);
  // Update player model
  if (state.playerModel) {
    state.playerModel.visible = true;
    state.playerModel.position.set(t.x, t.y, t.z);
    state.playerModel.rotation.y = t.ry;
    const vel = velocities.get(entity);
    const spd = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
    animatePlayerModel(state.playerModel, spd, dt);
  }
}

function syncEntityObjects(state: RenderSystemState, ecs: EcsWorld): void {
  for (const [entity, obj] of state.objects) {
    if (!ecs.isAlive(entity)) {
      state.objects.delete(entity);
      continue;
    }
    const t = transforms.get(entity);
    if (t) {
      obj.position.set(t.x, t.y, t.z);
      obj.rotation.set(t.rx, t.ry, t.rz);
    }
  }
}

export function registerObject(
  state: RenderSystemState,
  entity: Entity,
  obj: THREE.Object3D,
): void {
  state.objects.set(entity, obj);
}

export function unregisterObject(
  state: RenderSystemState,
  entity: Entity,
): THREE.Object3D | undefined {
  const obj = state.objects.get(entity);
  state.objects.delete(entity);
  return obj;
}

export function getPlayerTransform(ecs: EcsWorld): Transform | undefined {
  for (const entity of ecs.allEntities()) {
    if (!playerTags.has(entity)) continue;
    return transforms.get(entity);
  }
  return undefined;
}

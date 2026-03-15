import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms, type Transform } from '../../gameplay/components/transform';
import { playerTags } from '../../gameplay/components/playerTag';
import { syncCameraTransform } from '../camera';

import { inputState } from '../../gameplay/components/inputState';

const EYE_HEIGHT = 1.6;
const CROUCH_EYE_HEIGHT = 1.3;

export interface RenderSystemState {
  camera: THREE.PerspectiveCamera;
  objects: Map<Entity, THREE.Object3D>;
}

export function createRenderSystem(camera: THREE.PerspectiveCamera): RenderSystemState {
  return {
    camera,
    objects: new Map(),
  };
}

export function updateRenderSystem(state: RenderSystemState, ecs: EcsWorld): void {
  syncPlayerCamera(state, ecs);
  syncEntityObjects(state, ecs);
}

function syncPlayerCamera(state: RenderSystemState, ecs: EcsWorld): void {
  for (const entity of ecs.allEntities()) {
    if (!playerTags.has(entity)) continue;
    const t = transforms.get(entity);
    if (!t) continue;
    const eye = inputState.crouch ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    syncCameraTransform(state.camera, t.x, t.y + eye, t.z, t.ry, t.rx);
    break;
  }
}

function syncEntityObjects(state: RenderSystemState, ecs: EcsWorld): void {
  for (const [entity, obj] of state.objects) {
    if (!ecs.isAlive(entity)) {
      state.objects.delete(entity);
      continue;
    }
    const t = transforms.get(entity);
    if (!t) continue;
    applyTransform(obj, t);
  }
}

function applyTransform(obj: THREE.Object3D, t: Transform): void {
  obj.position.set(t.x, t.y, t.z);
  obj.rotation.set(t.rx, t.ry, t.rz);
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

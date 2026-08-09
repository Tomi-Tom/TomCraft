/**
 * @file renderSystem.ts
 * @description Player camera sync with head bob, sprint FOV, crouch, shake, damage tilt and third-person mode
 * @author Tomi-Tom
 */

import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { transforms, type Transform } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { playerTags } from '../../gameplay/components/playerTag';
import { syncCameraTransform } from '../camera';
import { inputState } from '../../gameplay/components/inputState';
import { buildPlayerModel, animatePlayerModel } from './playerModelBuilder';
import { groundedMap } from '../../gameplay/systems/collisionSystem';
import { computeThirdPersonCam } from './thirdPersonCamera';

let cachedPlayer: number | null = null;
let bobPhase = 0;
let baseFov = 75;
let sprintFovOffset = 0;
let damageTilt = 0;
let damageTiltDir = 1;
let smoothEyeHeight = 1.6;
let landDip = 0;
let shakeX = 0;
let shakeY = 0;

export function triggerScreenShake(intensity: number): void {
  shakeX += (Math.random() - 0.5) * intensity;
  shakeY += (Math.random() - 0.5) * intensity;
}

export function triggerDamageTilt(): void {
  damageTilt = 0.15;
  damageTiltDir = Math.random() < 0.5 ? 1 : -1;
}

export function triggerLandingImpact(fallDist: number): void {
  landDip = Math.min(fallDist * 0.03, 0.15);
}
const SPRINT_FOV_TARGET = 8;
const SPRINT_FOV_SPEED = 8;

function getPlayer(ecs: EcsWorld): number | null {
  if (cachedPlayer !== null && playerTags.has(cachedPlayer)) {
    const pt = playerTags.get(cachedPlayer);
    if (pt && !pt.isRemote) return cachedPlayer;
  }
  for (const entity of ecs.allEntities()) {
    const pt = playerTags.get(entity);
    if (!pt || pt.isRemote) continue;
    cachedPlayer = entity;
    return entity;
  }
  cachedPlayer = null;
  return null;
}

const EYE_HEIGHT = 1.6;
const CROUCH_EYE_HEIGHT = 1.3;
export interface RenderSystemState {
  camera: THREE.PerspectiveCamera;
  objects: Map<Entity, THREE.Object3D>;
  playerModel: THREE.Group | null;
  playerModelScene: THREE.Scene | null;
}

export function setBaseFov(fov: number): void {
  baseFov = fov;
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

export function updateRenderSystem(
  state: RenderSystemState,
  ecs: EcsWorld,
  dt: number,
  cm?: ChunkManager,
): void {
  syncPlayerCamera(state, ecs, dt, cm);
  syncEntityObjects(state, ecs);
}

function decayEffects(): void {
  damageTilt *= 0.85;
  if (damageTilt < 0.001) damageTilt = 0;
  landDip *= 0.8;
  if (landDip < 0.001) landDip = 0;
  shakeX *= 0.9;
  shakeY *= 0.9;
  if (Math.abs(shakeX) < 0.001) shakeX = 0;
  if (Math.abs(shakeY) < 0.001) shakeY = 0;
}

function syncPlayerCamera(
  state: RenderSystemState,
  ecs: EcsWorld,
  dt: number,
  cm?: ChunkManager,
): void {
  updateSprintFov(state.camera, dt);
  decayEffects();
  const entity = getPlayer(ecs);
  if (entity === null) return;
  const t = transforms.get(entity);
  if (!t) return;
  const eyeTarget = inputState.crouch ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
  smoothEyeHeight += (eyeTarget - smoothEyeHeight) * Math.min(12 * dt, 1);
  const eye = smoothEyeHeight;
  if (inputState.thirdPerson) {
    updateThirdPerson(state, t, eye, entity, dt, cm);
  } else {
    const [bx, by] = computeCameraBob(entity, dt);
    const sinY = Math.sin(t.ry),
      cosY = Math.cos(t.ry);
    const ox = -cosY * bx,
      oz = sinY * bx;
    syncCameraTransform(
      state.camera,
      t.x + ox + shakeX,
      t.y + eye + by - landDip + shakeY,
      t.z + oz,
      t.ry,
      t.rx,
    );
    state.camera.rotation.z = damageTilt * damageTiltDir;
    if (state.playerModel) state.playerModel.visible = false;
  }
}

function computeCameraBob(entity: number, dt: number): [number, number] {
  const vel = velocities.get(entity);
  const grounded = groundedMap.get(entity) ?? false;
  const spd = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  if (!grounded || spd < 0.5) return [0, 0];
  const rate = inputState.sprint ? 14 : 11;
  const amp = inputState.sprint ? 1.25 : 1;
  bobPhase += dt * rate;
  return [Math.cos(bobPhase * 0.5) * 0.02 * amp, Math.sin(bobPhase) * 0.04 * amp];
}

function updateSprintFov(camera: THREE.PerspectiveCamera, dt: number): void {
  const target = inputState.sprint ? SPRINT_FOV_TARGET : 0;
  const prev = sprintFovOffset;
  sprintFovOffset += (target - sprintFovOffset) * Math.min(SPRINT_FOV_SPEED * dt, 1);
  if (Math.abs(sprintFovOffset - prev) < 0.001) return;
  camera.fov = baseFov + sprintFovOffset;
  camera.updateProjectionMatrix();
}

function updateThirdPerson(
  state: RenderSystemState,
  t: Transform,
  eye: number,
  entity: number,
  dt: number,
  cm?: ChunkManager,
): void {
  const [camX, camY, camZ] = computeThirdPersonCam(t, eye, cm);
  const pitch = Math.max(t.rx * 0.5, -0.5);
  syncCameraTransform(state.camera, camX, camY, camZ, t.ry + Math.PI, pitch);
  updatePlayerModelTP(state, t, entity, dt);
}

function updatePlayerModelTP(
  state: RenderSystemState,
  t: Transform,
  entity: number,
  dt: number,
): void {
  if (!state.playerModel) return;
  state.playerModel.visible = true;
  state.playerModel.position.set(t.x, t.y, t.z);
  state.playerModel.rotation.y = t.ry;
  const vel = velocities.get(entity);
  const spd = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  animatePlayerModel(state.playerModel, spd, dt);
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
  const entity = getPlayer(ecs);
  if (entity === null) return undefined;
  return transforms.get(entity);
}

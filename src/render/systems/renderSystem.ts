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
import { readBlock } from '../../gameplay/systems/blockRaycast';
import { isSolid } from '../../world/block/blockRegistry';
import { groundedMap } from '../../gameplay/systems/collisionSystem';

let cachedPlayer: number | null = null;
let bobPhase = 0;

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
const TP_DIST = 4.5;
const TP_HEIGHT = 1.5;
const TP_RIGHT_OFFSET = 0.6;
const TP_MIN_DIST = 1.0;
const TP_STEP = 0.25;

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

export function updateRenderSystem(
  state: RenderSystemState,
  ecs: EcsWorld,
  dt: number,
  cm?: ChunkManager,
): void {
  syncPlayerCamera(state, ecs, dt, cm);
  syncEntityObjects(state, ecs);
}

function syncPlayerCamera(
  state: RenderSystemState,
  ecs: EcsWorld,
  dt: number,
  cm?: ChunkManager,
): void {
  const entity = getPlayer(ecs);
  if (entity === null) return;
  const t = transforms.get(entity);
  if (!t) return;
  const eye = inputState.crouch ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
  if (inputState.thirdPerson) {
    updateThirdPerson(state, t, eye, entity, dt, cm);
  } else {
    const [bx, by] = computeCameraBob(entity, dt);
    const sinY = Math.sin(t.ry),
      cosY = Math.cos(t.ry);
    const ox = -cosY * bx,
      oz = sinY * bx;
    syncCameraTransform(state.camera, t.x + ox, t.y + eye + by, t.z + oz, t.ry, t.rx);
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

function computeThirdPersonCam(
  t: Transform,
  eye: number,
  cm?: ChunkManager,
): [number, number, number] {
  const headY = t.y + eye;
  const sinY = Math.sin(t.ry),
    cosY = Math.cos(t.ry);
  const rightX = -cosY,
    rightZ = sinY;
  let dist = TP_DIST;
  if (cm) dist = clampCameraDist(t.x, headY, t.z, sinY, cosY, rightX, rightZ, cm);
  const camX = t.x + sinY * dist + rightX * TP_RIGHT_OFFSET;
  const camZ = t.z + cosY * dist + rightZ * TP_RIGHT_OFFSET;
  const camY = headY + TP_HEIGHT;
  return [camX, camY, camZ];
}

function clampCameraDist(
  px: number,
  py: number,
  pz: number,
  sinY: number,
  cosY: number,
  rx: number,
  rz: number,
  cm: ChunkManager,
): number {
  for (let d = TP_DIST; d > TP_MIN_DIST; d -= TP_STEP) {
    const cx = px + sinY * d + rx * TP_RIGHT_OFFSET;
    const cz = pz + cosY * d + rz * TP_RIGHT_OFFSET;
    const cy = py + TP_HEIGHT;
    if (!isSolid(readBlock(Math.floor(cx), Math.floor(cy), Math.floor(cz), cm))) return d;
  }
  return TP_MIN_DIST;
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

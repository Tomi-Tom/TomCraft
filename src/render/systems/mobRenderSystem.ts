import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { mobTags, type MobType } from '../../gameplay/components/mobTag';
import { healths } from '../../gameplay/components/health';
import { playerTags } from '../../gameplay/components/playerTag';
import { accessoryTags } from '../../gameplay/components/accessoryTag';
import { aiStates } from '../../gameplay/components/aiState';
import { buildMobMesh, isQuadruped, isHumanoid, isFlyer, MOB_HEIGHT } from './mobMeshBuilder';
import { buildHat, buildHeldItem } from './accessoryBuilder';
import { getPooledVec3, resetVec3Pool } from '../vec3Pool';

const _tempVec = new THREE.Vector3();

// Cache mesh part references per entity to avoid per-frame getObjectByName traversal
interface MobMeshParts {
  head: THREE.Object3D | null;
  body: THREE.Object3D | null;
  legL: THREE.Object3D | null;
  legR: THREE.Object3D | null;
  legFL: THREE.Object3D | null;
  legFR: THREE.Object3D | null;
  legBL: THREE.Object3D | null;
  legBR: THREE.Object3D | null;
  armL: THREE.Object3D | null;
  armR: THREE.Object3D | null;
  wingL: THREE.Object3D | null;
  wingR: THREE.Object3D | null;
}

const meshPartsCache = new Map<number, MobMeshParts>();

function getMeshParts(entity: number, group: THREE.Group): MobMeshParts {
  let parts = meshPartsCache.get(entity);
  if (parts) return parts;
  parts = {
    head: group.getObjectByName('head') ?? null,
    body: group.getObjectByName('body') ?? null,
    legL: group.getObjectByName('legL') ?? null,
    legR: group.getObjectByName('legR') ?? null,
    legFL: group.getObjectByName('legFL') ?? null,
    legFR: group.getObjectByName('legFR') ?? null,
    legBL: group.getObjectByName('legBL') ?? null,
    legBR: group.getObjectByName('legBR') ?? null,
    armL: group.getObjectByName('armL') ?? null,
    armR: group.getObjectByName('armR') ?? null,
    wingL: group.getObjectByName('wingL') ?? null,
    wingR: group.getObjectByName('wingR') ?? null,
  };
  meshPartsCache.set(entity, parts);
  return parts;
}

let cachedPlayer: number | null = null;

function getPlayer(): number | null {
  if (cachedPlayer !== null && playerTags.has(cachedPlayer)) return cachedPlayer;
  for (const [entity] of playerTags.entries()) {
    cachedPlayer = entity;
    return entity;
  }
  cachedPlayer = null;
  return null;
}

const FLASH_DURATION = 0.3;
const HEAD_LOOK_RANGE = 8;
const SEGMENT_HISTORY_SIZE = 12;

interface DyingMob {
  group: THREE.Group;
  elapsed: number;
}

const DEATH_TILT_DURATION = 0.3;
const DEATH_FADE_DURATION = 0.5;

export interface MobRenderState {
  groups: Map<Entity, THREE.Group>;
  dyingMobs: Map<Entity, DyingMob>;
  scene: THREE.Scene;
  time: number;
}

export function createMobRenderSystem(scene: THREE.Scene): MobRenderState {
  return { groups: new Map(), dyingMobs: new Map(), scene, time: 0 };
}

export function updateMobRenderSystem(
  state: MobRenderState,
  ecs: EcsWorld,
  dt: number,
  frustum?: THREE.Frustum,
): void {
  resetVec3Pool();
  state.time += dt;
  removeDeadEntities(state, ecs);
  updateDyingMobs(state, dt);
  const playerEntity = getPlayer();
  const playerPos =
    playerEntity !== null
      ? (() => {
          const t = transforms.get(playerEntity);
          return t ? getPooledVec3(t.x, t.y, t.z) : null;
        })()
      : null;
  for (const entity of ecs.allEntities()) {
    const tag = mobTags.get(entity);
    if (!tag) continue;
    const t = transforms.get(entity);
    if (!t) continue;
    let group = state.groups.get(entity);
    if (!group) {
      group = buildMobMesh(tag.mobType, tag.variant);
      group.userData.mobType = tag.mobType;
      group.userData.personality = tag.personality;
      attachAccessories(group, entity, tag.mobType);
      state.scene.add(group);
      state.groups.set(entity, group);
    }
    group.position.set(t.x, t.y, t.z);
    group.rotation.y = t.ry;

    // Frustum culling — skip animation for off-screen mobs
    if (frustum) {
      _tempVec.set(t.x, t.y + 1, t.z);
      if (!frustum.containsPoint(_tempVec)) {
        group.visible = false;
        continue;
      }
      group.visible = true;
    }

    animateLegs(group, entity, tag.mobType, dt);
    animateHead(group, entity, tag.mobType, playerPos, dt);
    updateHurtFlash(group, entity, dt);
    animateAiState(group, entity, state.time);
    animateSpecial(group, tag.mobType, state.time, t);
  }
}

function animateAiState(group: THREE.Group, entity: number, time: number): void {
  const ai = aiStates.get(entity);
  group.scale.y = ai && ai.state === 'sleep' ? 0.6 : 1.0;
  if (ai && ai.state === 'eat') {
    const { head } = getMeshParts(entity, group);
    if (head) head.rotation.x = -0.5 + Math.sin(time * 8) * 0.1;
  }
  const parts = getMeshParts(entity, group);
  const perching = ai && ai.state === 'perch';
  const perchLegs = [parts.legL, parts.legR, parts.legFL, parts.legFR, parts.legBL, parts.legBR];
  for (const leg of perchLegs) {
    if (leg) leg.visible = !perching;
  }
  if (ai && ai.state === 'guard_territory') {
    const { head } = getMeshParts(entity, group);
    if (head) head.rotation.y = Math.sin(time * 3) * 0.8;
  }
}

function animateSpecial(
  group: THREE.Group,
  mobType: MobType,
  time: number,
  t: { x: number; y: number; z: number },
): void {
  if (isFlyer(mobType)) animateWings(group, 0, time, mobType);
  if (mobType === 'slime') animateBounce(group, time);
  if (mobType === 'ghost') animateGhostFloat(group, time);
  if (mobType === 'snake') animateSnakeSegments(group, t);
  if (mobType === 'bee') animateBeeBuzz(group, time);
}

function attachAccessories(group: THREE.Group, entity: Entity, mobType: MobType): void {
  const acc = accessoryTags.get(entity);
  if (!acc) return;
  const head = group.getObjectByName('head');
  if (acc.hat && head) {
    const hatMesh = buildHat(acc.hat);
    const h = MOB_HEIGHT[mobType] ?? 1;
    const headSize = h * 0.25;
    hatMesh.position.set(0, head.position.y + headSize / 2 + 0.02, head.position.z);
    hatMesh.name = 'hat';
    group.add(hatMesh);
  }
  if (acc.heldItem) {
    const itemMesh = buildHeldItem(acc.heldItem);
    // Attach to right arm/front-right leg
    const arm = group.getObjectByName('armR') || group.getObjectByName('legFR');
    if (arm) {
      itemMesh.position.set(0, -0.2, -0.1);
      itemMesh.name = 'heldItem';
      arm.add(itemMesh);
    } else {
      // For mobs without arms/named legs, attach near head
      itemMesh.position.set(
        0.2,
        head ? head.position.y - 0.1 : 0.5,
        head ? head.position.z - 0.15 : -0.3,
      );
      itemMesh.name = 'heldItem';
      group.add(itemMesh);
    }
  }
}

function removeDeadEntities(state: MobRenderState, ecs: EcsWorld): void {
  for (const [entity, group] of state.groups) {
    if (!ecs.isAlive(entity)) {
      enableTransparency(group);
      state.dyingMobs.set(entity, { group, elapsed: 0 });
      state.groups.delete(entity);
      meshPartsCache.delete(entity);
    }
  }
}

function enableTransparency(group: THREE.Group): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof THREE.Material) {
      mat.transparent = true;
    }
  });
}

function updateDyingMobs(state: MobRenderState, dt: number): void {
  for (const [entity, dying] of state.dyingMobs) {
    dying.elapsed += dt;
    const tiltT = Math.min(dying.elapsed / DEATH_TILT_DURATION, 1);
    dying.group.rotation.x = tiltT * (Math.PI / 2);
    const fadeT = Math.min(dying.elapsed / DEATH_FADE_DURATION, 1);
    const opacity = 1 - fadeT;
    setGroupOpacity(dying.group, opacity);
    if (dying.elapsed >= DEATH_FADE_DURATION) {
      state.scene.remove(dying.group);
      disposeGroup(dying.group);
      state.dyingMobs.delete(entity);
    }
  }
}

function setGroupOpacity(group: THREE.Group, opacity: number): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const mat = obj.material;
    if (mat instanceof THREE.Material) {
      mat.opacity = opacity;
    }
  });
}

function animateLegs(group: THREE.Group, entity: Entity, mobType: MobType, dt: number): void {
  const vel = velocities.get(entity);
  const speed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  const moving = speed > 0.1;
  const phase = (group.userData.walkPhase ?? 0) + (moving ? 5.5 : 0) * dt;
  group.userData.walkPhase = phase;
  const swing = Math.sin(phase) * (moving ? 0.55 : 0);
  const parts = getMeshParts(entity, group);
  if (isQuadruped(mobType)) {
    setLegRotation(parts.legFL, swing);
    setLegRotation(parts.legFR, -swing);
    setLegRotation(parts.legBL, -swing);
    setLegRotation(parts.legBR, swing);
  } else if (mobType !== 'slime' && mobType !== 'fish' && mobType !== 'snake') {
    setLegRotation(parts.legL, swing);
    setLegRotation(parts.legR, -swing);
  }
  if (isHumanoid(mobType)) {
    setLegRotation(parts.armL, -swing * 0.7);
    setLegRotation(parts.armR, swing * 0.7);
  }
}

function setLegRotation(limb: THREE.Object3D | null, rot: number): void {
  if (limb) limb.rotation.x = rot;
}

function animateHead(
  group: THREE.Group,
  entity: Entity,
  _mobType: MobType,
  playerPos: THREE.Vector3 | null,
  dt: number,
): void {
  const { head } = getMeshParts(entity, group);
  if (!head) return;
  const ai = aiStates.get(entity);
  const vel = velocities.get(entity);
  const speed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;

  // Walk bob on pitch
  const bobPhase = (group.userData.walkPhase ?? 0) * 1.2;
  const bob = speed > 0.1 ? Math.sin(bobPhase) * 0.06 : 0;

  let targetYaw = ai ? ai.headYaw : 0;
  let targetPitch = bob;

  if (ai && ai.lookTarget) {
    // Compute yaw relative to body rotation
    const dx = ai.lookTarget.x - group.position.x;
    const dz = ai.lookTarget.z - group.position.z;
    const worldAngle = Math.atan2(-dx, -dz);
    let relYaw = worldAngle - group.rotation.y;
    relYaw = ((relYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    targetYaw = THREE.MathUtils.clamp(relYaw, -Math.PI / 2, Math.PI / 2);
  } else if (playerPos) {
    const dx = playerPos.x - group.position.x;
    const dz = playerPos.z - group.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < HEAD_LOOK_RANGE && dist > 0.5) {
      const worldAngle = Math.atan2(-dx, -dz);
      let relYaw = worldAngle - group.rotation.y;
      relYaw = ((relYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      targetYaw = THREE.MathUtils.clamp(relYaw, -Math.PI / 2, Math.PI / 2);
      const dy = playerPos.y - (group.position.y + head.position.y);
      const pitch = Math.atan2(-dy, dist);
      targetPitch += THREE.MathUtils.clamp(pitch, -0.4, 0.4) * 0.3;
    }
  }

  if (ai) targetPitch += ai.headPitch;

  // Smooth lerp
  const lerpSpeed = 8 * dt;
  const curYaw = head.rotation.y ?? 0;
  const curPitch = head.rotation.x ?? 0;
  const yawDelta = ((targetYaw - curYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
  head.rotation.y = curYaw + yawDelta * Math.min(lerpSpeed, 1);
  head.rotation.x = curPitch + (targetPitch - curPitch) * Math.min(lerpSpeed, 1);
}

function animateWings(group: THREE.Group, entity: number, time: number, mobType: MobType): void {
  const { wingL, wingR } = getMeshParts(entity, group);
  const freq = mobType === 'bee' ? 20 : 15;
  const amp = mobType === 'bee' ? 0.4 : 0.6;
  const flap = Math.sin(time * freq) * amp;
  if (wingL) wingL.rotation.z = flap;
  if (wingR) wingR.rotation.z = -flap;
}

function animateBounce(group: THREE.Group, time: number): void {
  const bounce = Math.sin(time * 4) * 0.15;
  group.userData.bounceOffset = bounce;
  group.position.y += bounce;
  // Squash and stretch
  const squash = 1 + Math.sin(time * 4) * 0.08;
  group.scale.set(1 / squash, squash, 1 / squash);
}

function animateGhostFloat(group: THREE.Group, time: number): void {
  group.position.y += Math.sin(time * 2) * 0.3 + 1.0;
}

function animateBeeBuzz(group: THREE.Group, time: number): void {
  group.position.y += Math.sin(time * 10) * 0.05;
}

function animateSnakeSegments(group: THREE.Group, tf: { x: number; y: number; z: number }): void {
  // Maintain position history ring buffer
  if (!group.userData.segmentHistory) {
    group.userData.segmentHistory = [];
    group.userData.segmentMeshes = [];
    // Create segment meshes from template
    const template = group.userData.segmentTemplate;
    if (template) {
      for (let i = 0; i < 4; i++) {
        const seg = template.clone();
        seg.name = `segment${i}`;
        group.parent?.add(seg);
        group.userData.segmentMeshes.push(seg);
      }
    }
  }
  const history: { x: number; y: number; z: number }[] = group.userData.segmentHistory;
  history.unshift({ x: tf.x, y: tf.y, z: tf.z });
  if (history.length > SEGMENT_HISTORY_SIZE) history.pop();

  // Position segments at delayed positions
  const segments: THREE.Object3D[] = group.userData.segmentMeshes ?? [];
  for (let i = 0; i < segments.length; i++) {
    const idx = Math.min((i + 1) * 3, history.length - 1);
    const pos = history[idx];
    if (pos) {
      segments[i].position.set(pos.x, pos.y, pos.z);
      segments[i].rotation.y = group.rotation.y;
      segments[i].visible = true;
    }
  }
}

function updateHurtFlash(group: THREE.Group, entity: Entity, dt: number): void {
  const health = healths.get(entity);
  const currentHP = health ? health.current : -1;
  const lastHP: number = group.userData.lastHP ?? currentHP;
  const flashTime: number = group.userData.flashTime ?? 0;
  if (currentHP < lastHP && currentHP >= 0) {
    group.userData.flashTime = FLASH_DURATION;
  }
  group.userData.lastHP = currentHP;
  if (flashTime > 0) {
    group.userData.flashTime = Math.max(0, flashTime - dt);
    setGroupFlash(group, flashTime > 0);
  }
}

function setGroupFlash(group: THREE.Group, flash: boolean): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshLambertMaterial))
      return;
    if (flash) {
      if (obj.userData.origColor === undefined) {
        obj.userData.origColor = obj.material.color.getHex();
        obj.userData.origEmissive = obj.material.emissive.getHex();
        obj.userData.origOpacity = obj.material.opacity;
      }
      obj.material.color.setHex(0xff3333);
      obj.material.emissive.setHex(0x330000);
    } else if (obj.userData.origColor !== undefined) {
      obj.material.color.setHex(obj.userData.origColor);
      obj.material.emissive.setHex(obj.userData.origEmissive ?? 0x000000);
      obj.material.opacity = obj.userData.origOpacity ?? 1.0;
      delete obj.userData.origColor;
      delete obj.userData.origEmissive;
      delete obj.userData.origOpacity;
    }
  });
}

function disposeGroup(group: THREE.Group): void {
  // Clean up snake segments
  if (group.userData.segmentMeshes) {
    for (const seg of group.userData.segmentMeshes) {
      if (seg.parent) seg.parent.remove(seg);
      seg.traverse((obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          const m = obj.material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m.dispose();
        }
      });
    }
  }
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const m = obj.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m.dispose();
  });
}

export function disposeMobRenderSystem(state: MobRenderState): void {
  for (const [entity, group] of state.groups) {
    state.scene.remove(group);
    disposeGroup(group);
    meshPartsCache.delete(entity);
  }
  state.groups.clear();
  for (const [, dying] of state.dyingMobs) {
    state.scene.remove(dying.group);
    disposeGroup(dying.group);
  }
  state.dyingMobs.clear();
}

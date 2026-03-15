import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { mobTags, type MobType } from '../../gameplay/components/mobTag';
import { healths } from '../../gameplay/components/health';
import { playerTags } from '../../gameplay/components/playerTag';
import { buildMobMesh, isQuadruped, isHumanoid } from './mobMeshBuilder';

const FLASH_DURATION = 0.15;
const HEAD_LOOK_RANGE = 8;

export interface MobRenderState {
  groups: Map<Entity, THREE.Group>;
  scene: THREE.Scene;
}

export function createMobRenderSystem(scene: THREE.Scene): MobRenderState {
  return { groups: new Map(), scene };
}

export function updateMobRenderSystem(state: MobRenderState, ecs: EcsWorld, dt: number): void {
  removeDeadEntities(state, ecs);
  const playerPos = findPlayerPosition();
  for (const entity of ecs.allEntities()) {
    const tag = mobTags.get(entity);
    if (!tag) continue;
    const t = transforms.get(entity);
    if (!t) continue;
    let group = state.groups.get(entity);
    if (!group) {
      group = buildMobMesh(tag.mobType);
      group.userData.mobType = tag.mobType;
      state.scene.add(group);
      state.groups.set(entity, group);
    }
    group.position.set(t.x, t.y, t.z);
    group.rotation.y = t.ry;
    animateLegs(group, entity, tag.mobType, dt);
    animateHead(group, entity, tag.mobType, playerPos, dt);
    updateHurtFlash(group, entity, dt);
  }
}

function removeDeadEntities(state: MobRenderState, ecs: EcsWorld): void {
  for (const [entity, group] of state.groups) {
    if (!ecs.isAlive(entity)) {
      state.scene.remove(group);
      disposeGroup(group);
      state.groups.delete(entity);
    }
  }
}

function findPlayerPosition(): THREE.Vector3 | null {
  for (const [entity] of playerTags.entries()) {
    const t = transforms.get(entity);
    if (t) return new THREE.Vector3(t.x, t.y, t.z);
  }
  return null;
}

function animateLegs(group: THREE.Group, entity: Entity, mobType: MobType, dt: number): void {
  const vel = velocities.get(entity);
  const speed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  const moving = speed > 0.1;
  const phase = (group.userData.walkPhase ?? 0) + (moving ? 5.5 : 0) * dt;
  group.userData.walkPhase = phase;
  const swing = Math.sin(phase) * (moving ? 0.55 : 0);
  if (isQuadruped(mobType) || mobType === 'creeper' || mobType === 'spider') {
    setLegRotation(group, 'legFL', swing);
    setLegRotation(group, 'legFR', -swing);
    setLegRotation(group, 'legBL', -swing);
    setLegRotation(group, 'legBR', swing);
  } else {
    setLegRotation(group, 'legL', swing);
    setLegRotation(group, 'legR', -swing);
  }
  if (isHumanoid(mobType)) {
    setLegRotation(group, 'armL', -swing * 0.7);
    setLegRotation(group, 'armR', swing * 0.7);
  }
}

function setLegRotation(group: THREE.Group, name: string, rot: number): void {
  const limb = group.getObjectByName(name);
  if (limb) limb.rotation.x = rot;
}

function animateHead(
  group: THREE.Group,
  entity: Entity,
  _mobType: MobType,
  playerPos: THREE.Vector3 | null,
  _dt: number,
): void {
  const head = group.getObjectByName('head');
  if (!head) return;
  const vel = velocities.get(entity);
  const speed = vel ? Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz) : 0;
  const bobPhase = (group.userData.walkPhase ?? 0) * 1.2;
  const bob = speed > 0.1 ? Math.sin(bobPhase) * 0.06 : 0;
  let lookX = bob;
  if (playerPos) {
    const dx = playerPos.x - group.position.x;
    const dz = playerPos.z - group.position.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist < HEAD_LOOK_RANGE && dist > 0.5) {
      const dy = playerPos.y - (group.position.y + head.position.y);
      const pitch = Math.atan2(-dy, dist);
      lookX += THREE.MathUtils.clamp(pitch, -0.4, 0.4) * 0.3;
    }
  }
  head.rotation.x = lookX;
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
  // Flash all meshes white then restore
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshLambertMaterial))
      return;
    if (flash) {
      if (obj.userData.origColor === undefined)
        obj.userData.origColor = obj.material.color.getHex();
      obj.material.color.setHex(0xffffff);
    } else if (obj.userData.origColor !== undefined) {
      obj.material.color.setHex(obj.userData.origColor);
      delete obj.userData.origColor;
    }
  });
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const m = obj.material;
    if (Array.isArray(m)) m.forEach((x) => x.dispose());
    else m.dispose();
  });
}

export function disposeMobRenderSystem(state: MobRenderState): void {
  for (const [, group] of state.groups) {
    state.scene.remove(group);
    disposeGroup(group);
  }
  state.groups.clear();
}

import * as THREE from 'three';
import type { EcsWorld } from '../../core/ecs/world';
import type { Entity } from '../../core/ecs/entity';
import { transforms } from '../../gameplay/components/transform';
import { velocities } from '../../gameplay/components/velocity';
import { mobTags, type MobType } from '../../gameplay/components/mobTag';

const MOB_COLORS: Record<MobType, number> = {
  zombie: 0x7aad6b,
  creeper: 0x3cb043,
  skeleton: 0xe0d8c0,
  spider: 0x3d3d3d,
  cow: 0x6b4226,
  pig: 0xf0a0a0,
  sheep: 0xeeeedd,
  chicken: 0xf5f5f5,
  rabbit: 0xc9a96e,
  fox: 0xd4712a,
  wolf: 0x8e8e8e,
  bear: 0x6b4226,
};
const MOB_HEIGHT: Record<MobType, number> = {
  zombie: 1.8,
  creeper: 1.6,
  skeleton: 1.8,
  spider: 0.5,
  cow: 1.2,
  pig: 0.8,
  sheep: 1.0,
  chicken: 0.6,
  rabbit: 0.35,
  fox: 0.6,
  wolf: 0.8,
  bear: 1.4,
};

export interface MobRenderState {
  groups: Map<Entity, THREE.Group>;
  scene: THREE.Scene;
}

export function createMobRenderSystem(scene: THREE.Scene): MobRenderState {
  return { groups: new Map(), scene };
}

export function updateMobRenderSystem(state: MobRenderState, ecs: EcsWorld, dt: number): void {
  for (const [entity, group] of state.groups) {
    if (!ecs.isAlive(entity)) {
      state.scene.remove(group);
      disposeGroup(group);
      state.groups.delete(entity);
    }
  }
  for (const entity of ecs.allEntities()) {
    const tag = mobTags.get(entity);
    if (!tag) continue;
    const t = transforms.get(entity);
    if (!t) continue;
    let group = state.groups.get(entity);
    if (!group) {
      group = buildMobMesh(tag.mobType);
      state.scene.add(group);
      state.groups.set(entity, group);
    }
    group.position.set(t.x, t.y, t.z);
    group.rotation.y = t.ry;
    animateLegs(group, entity, dt);
  }
}

function animateLegs(group: THREE.Group, entity: Entity, dt: number): void {
  const vel = velocities.get(entity);
  if (!vel) return;
  const speed = Math.sqrt(vel.dx * vel.dx + vel.dz * vel.dz);
  const moving = speed > 0.1;
  const legL = group.getObjectByName('legL');
  const legR = group.getObjectByName('legR');
  if (!legL || !legR) return;
  const phase = (group.userData.walkPhase ?? 0) + (moving ? 5.5 : 0) * dt;
  group.userData.walkPhase = phase;
  const swing = Math.sin(phase) * (moving ? 0.55 : 0);
  legL.rotation.x = swing;
  legR.rotation.x = -swing;
}

function darken(color: number, factor: number): number {
  const r = ((color >> 16) & 0xff) * factor;
  const g = ((color >> 8) & 0xff) * factor;
  const b = (color & 0xff) * factor;
  return (Math.floor(r) << 16) | (Math.floor(g) << 8) | Math.floor(b);
}

function buildMobMesh(mobType: MobType): THREE.Group {
  if (mobType === 'spider') return buildSpiderMesh();
  if (mobType === 'rabbit') return buildRabbitMesh();
  return buildStandardMesh(mobType);
}

function buildStandardMesh(mobType: MobType): THREE.Group {
  const group = new THREE.Group();
  const color = MOB_COLORS[mobType];
  const height = MOB_HEIGHT[mobType];
  const bodyH = height * 0.4,
    legH = height * 0.3,
    headSize = height * 0.25;
  const mat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, bodyH, 0.3), mat);
  body.position.y = legH + bodyH / 2;
  body.name = 'body';
  group.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(headSize, headSize, headSize), mat);
  head.position.y = bodyH + legH + headSize / 2;
  head.name = 'head';
  group.add(head);
  addLegs(group, darken(color, 0.7), legH, legH);
  enableShadows(group);
  return group;
}

function buildSpiderMesh(): THREE.Group {
  const group = new THREE.Group();
  const color = MOB_COLORS.spider;
  const mat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 0.6), mat);
  body.position.y = 0.25;
  body.name = 'body';
  group.add(body);
  const headSize = 0.2;
  const head = new THREE.Mesh(new THREE.BoxGeometry(headSize, headSize, headSize), mat);
  head.position.set(0, 0.3, -0.35);
  head.name = 'head';
  group.add(head);
  addLegs(group, darken(color, 0.7), 0.15, 0.15);
  enableShadows(group);
  return group;
}

function buildRabbitMesh(): THREE.Group {
  const group = new THREE.Group();
  const color = MOB_COLORS.rabbit;
  const height = MOB_HEIGHT.rabbit;
  const bodyH = height * 0.4,
    legH = height * 0.3,
    headSize = height * 0.25;
  const mat = new THREE.MeshLambertMaterial({ color });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.25, bodyH, 0.2), mat);
  body.position.y = legH + bodyH / 2;
  body.name = 'body';
  group.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(headSize, headSize, headSize), mat);
  const headY = bodyH + legH + headSize / 2;
  head.position.y = headY;
  head.name = 'head';
  group.add(head);
  addEars(group, color, headY + headSize / 2);
  addLegs(group, darken(color, 0.7), legH, legH);
  enableShadows(group);
  return group;
}

function addEars(group: THREE.Group, color: number, baseY: number): void {
  const mat = new THREE.MeshLambertMaterial({ color });
  const earGeo = new THREE.BoxGeometry(0.03, 0.1, 0.03);
  for (const xOff of [-0.04, 0.04]) {
    const ear = new THREE.Mesh(earGeo, mat);
    ear.position.set(xOff, baseY + 0.05, 0);
    group.add(ear);
  }
}

function addLegs(group: THREE.Group, color: number, legH: number, baseY: number): void {
  const mat = new THREE.MeshLambertMaterial({ color });
  const geo = new THREE.BoxGeometry(0.18, legH, 0.18);
  for (const [name, xOff] of [
    ['legL', -0.12],
    ['legR', 0.12],
  ] as const) {
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.set(xOff, baseY, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = -legH / 2;
    pivot.add(mesh);
    group.add(pivot);
  }
}

function enableShadows(group: THREE.Group): void {
  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

function disposeGroup(group: THREE.Group): void {
  group.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    obj.geometry.dispose();
    const mat = obj.material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat.dispose();
  });
}

export function disposeMobRenderSystem(state: MobRenderState): void {
  for (const [, group] of state.groups) {
    state.scene.remove(group);
    disposeGroup(group);
  }
  state.groups.clear();
}

import * as THREE from 'three';
import type { MobType } from '../../../gameplay/components/mobTag';
import {
  buildZombie,
  buildSkeleton,
  buildCreeper,
  buildSpider,
  buildEnderman,
  buildSlime,
  buildGhost,
} from './hostileMeshes';
import {
  buildCow,
  buildPig,
  buildSheep,
  buildChicken,
  buildRabbit,
  buildFox,
  buildBat,
  buildFrog,
  buildTurtle,
  buildFish,
  buildBird,
  buildMushroom,
} from './passiveMeshes';
import { buildWolf, buildBear, buildBee, buildGolem, buildSnake } from './neutralMeshes';
import { buildVillager, buildIronGolem } from './villagerMeshes';

export const MOB_COLORS: Record<MobType, number> = {
  zombie: 0x6fbf5e,
  creeper: 0x3cb043,
  skeleton: 0xe0d8c0,
  spider: 0x3d3d3d,
  enderman: 0x161616,
  slime: 0x5cbf2a,
  ghost: 0xf0f0ff,
  cow: 0x8b5e3c,
  pig: 0xf0a0a0,
  sheep: 0xfff5ee,
  chicken: 0xf5f5f5,
  rabbit: 0xc9a96e,
  fox: 0xd4712a,
  bat: 0x3d2d4d,
  frog: 0x44bb44,
  turtle: 0x4a7a3a,
  fish: 0xff6b6b,
  bird: 0xff6b6b,
  mushroom: 0xcc3333,
  wolf: 0x8e8e8e,
  bear: 0x6b4226,
  bee: 0xf5c542,
  golem: 0x888888,
  snake: 0x4a8844,
  villager: 0x7a5230,
  iron_golem: 0xaaaaaa,
};

export const MOB_HEIGHT: Record<MobType, number> = {
  zombie: 1.8,
  creeper: 1.6,
  skeleton: 1.8,
  spider: 0.5,
  enderman: 2.9,
  slime: 0.8,
  ghost: 1.5,
  cow: 1.2,
  pig: 0.8,
  sheep: 1.0,
  chicken: 0.6,
  rabbit: 0.35,
  fox: 0.6,
  bat: 0.3,
  frog: 0.35,
  turtle: 0.5,
  fish: 0.2,
  bird: 0.3,
  mushroom: 0.4,
  wolf: 0.8,
  bear: 1.4,
  bee: 0.3,
  golem: 2.2,
  snake: 0.25,
  villager: 1.8,
  iron_golem: 2.5,
};

const QUADRUPEDS = new Set<MobType>([
  'cow',
  'pig',
  'sheep',
  'wolf',
  'fox',
  'bear',
  'spider',
  'creeper',
  'turtle',
  'frog',
]);
const HUMANOIDS = new Set<MobType>([
  'zombie',
  'skeleton',
  'enderman',
  'golem',
  'villager',
  'iron_golem',
]);
const FLYERS = new Set<MobType>(['bat', 'bird', 'bee', 'ghost']);

export function isQuadruped(t: MobType): boolean {
  return QUADRUPEDS.has(t);
}

export function isHumanoid(t: MobType): boolean {
  return HUMANOIDS.has(t);
}

export function isFlyer(t: MobType): boolean {
  return FLYERS.has(t);
}

const BUILDERS: Record<MobType, (variant?: number) => THREE.Group> = {
  zombie: buildZombie,
  skeleton: buildSkeleton,
  creeper: buildCreeper,
  spider: buildSpider,
  enderman: buildEnderman,
  slime: buildSlime,
  ghost: buildGhost,
  cow: buildCow,
  pig: buildPig,
  sheep: buildSheep,
  chicken: buildChicken,
  rabbit: buildRabbit,
  fox: buildFox,
  bat: buildBat,
  frog: buildFrog,
  turtle: buildTurtle,
  fish: buildFish,
  bird: buildBird,
  mushroom: buildMushroom,
  wolf: buildWolf,
  bear: buildBear,
  bee: buildBee,
  golem: buildGolem,
  snake: buildSnake,
  villager: buildVillager,
  iron_golem: buildIronGolem,
};

export function buildMobMesh(mt: MobType, variant?: number): THREE.Group {
  const builder = BUILDERS[mt];
  return builder(variant);
}

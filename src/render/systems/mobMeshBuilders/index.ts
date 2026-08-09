/**
 * @file index.ts
 * @description Mob mesh registry: per-type colors, heights, body-shape sets and builder dispatch
 * @author Tomi-Tom
 */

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
import { buildEnderDragon } from './enderDragonMesh';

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
  // Passive animals (P4-1) — placeholder colors until dedicated meshes land.
  horse: 0x8b5a2b,
  donkey: 0x7a6348,
  mule: 0x5a4a3a,
  llama: 0xc9b89a,
  cat: 0xd4a574,
  // Nether mobs (Phase 7.C) — placeholder colors until dedicated meshes land.
  blaze: 0xfff2a8,
  ghast: 0xf0f0f0,
  zombified_piglin: 0x9c6b4a,
  wither_skeleton: 0x1a1a1a,
  piglin: 0xd4a373,
  magma_cube: 0x8b0000,
  // End boss (P3-4) — noir violacé.
  ender_dragon: 0x1a0a2a,
};

/**
 * Visual height of each mob model, used to place health bars and hats.
 *
 * Deliberately not the same as `PRESETS[mob].height` in spawnSystem, which is
 * the physics collider: models sit slightly shorter than their hitbox. Do not
 * "align" the two tables — it moves every health bar and hat off the model.
 */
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
  // Passive animals (P4-1) — heights matching PRESETS.
  horse: 1.6,
  donkey: 1.4,
  mule: 1.5,
  llama: 1.6,
  cat: 0.6,
  // Nether mobs (Phase 7.C) — placeholder heights matching PRESETS.
  blaze: 1.8,
  ghast: 4.0,
  zombified_piglin: 1.95,
  wither_skeleton: 2.4,
  piglin: 1.95,
  magma_cube: 0.8,
  // End boss (P3-4) — hauteur du preset (8).
  ender_dragon: 8,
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
  // Passive animals (P4-1)
  'horse',
  'donkey',
  'mule',
  'llama',
  'cat',
]);
const HUMANOIDS = new Set<MobType>([
  'zombie',
  'skeleton',
  'enderman',
  'golem',
  'villager',
  'iron_golem',
]);
const FLYERS = new Set<MobType>(['bat', 'bird', 'bee', 'ghost', 'blaze', 'ghast', 'ender_dragon']);

export function isQuadruped(t: MobType): boolean {
  return QUADRUPEDS.has(t);
}

export function isHumanoid(t: MobType): boolean {
  return HUMANOIDS.has(t);
}

export function isFlyer(t: MobType): boolean {
  return FLYERS.has(t);
}

// TODO(mesh): Nether mob meshes (blaze/ghast/zombified_piglin/wither_skeleton/
// piglin/magma_cube). Until dedicated builders land, each Nether mob maps to a
// best-effort fallback builder so the entity still renders in-world.
export const BUILDERS: Record<MobType, (variant?: number) => THREE.Group> = {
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
  // Passive animals (P4-1) — placeholder builders (reuse quadruped/small
  // templates) until dedicated horse/donkey/mule/llama/cat meshes land.
  horse: buildCow,
  donkey: buildCow,
  mule: buildCow,
  llama: buildCow,
  cat: buildFox,
  // Nether mobs (Phase 7.C) — placeholder builders, replaced by dedicated
  // meshes in a later task.
  blaze: buildGhost,
  ghast: buildGhost,
  zombified_piglin: buildZombie,
  wither_skeleton: buildSkeleton,
  piglin: buildZombie,
  magma_cube: buildSlime,
  // End boss (P3-4) — dedicated mesh.
  ender_dragon: buildEnderDragon,
};

export function buildMobMesh(mt: MobType, variant?: number): THREE.Group {
  const builder = BUILDERS[mt];
  return builder(variant);
}

/**
 * @file index.ts
 * @description Mob mesh registry: per-type heights, body-shape sets and builder dispatch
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
import {
  buildBlaze,
  buildGhast,
  buildMagmaCube,
  buildPiglin,
  buildZombifiedPiglin,
  buildWitherSkeleton,
} from './netherMeshes';
import { buildEnderDragon } from './enderDragonMesh';

/**
 * Visual height of each mob model, used to place health bars and hats.
 *
 * Deliberately not the same as `PRESETS[mob].height` in spawnSystem, which is
 * the physics collider: models sit slightly shorter than their hitbox. Do not
 * "align" the two tables — it moves every health bar and hat off the model.
 *
 * What it must track is the mesh BUILDERS actually produce: the health bar is
 * parked at `MOB_HEIGHT + 0.25`, so a value taken from the collider instead of
 * the model leaves the bar floating in the air. Two consequences, both pinned
 * by src/tests/render/mobHeights.test.ts:
 *   - a type reusing another type's builder must declare that type's height;
 *   - every value stays within reach of the built mesh's bounding box.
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
  // Passive animals (P4-1) — they render buildCow/buildFox, so they take the
  // cow and fox heights, not their own (taller) collider heights.
  horse: 1.2,
  donkey: 1.2,
  mule: 1.2,
  llama: 1.2,
  cat: 0.6,
  // Nether mobs (Phase 7.C) — each has a model of its own, so each declares the
  // height of that model rather than inheriting a donor's.
  blaze: 1.8,
  ghast: 4,
  zombified_piglin: 1.9,
  wither_skeleton: 2.4,
  piglin: 1.9,
  magma_cube: 0.8,
  // End boss (P3-4) — collider height, and the dragon model is far shorter
  // than that; see the exemption in mobHeights.test.ts.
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
  // Nether humanoids (Phase 7.C) — without this, animateLegs swings their legs
  // and leaves their arms frozen.
  'piglin',
  'zombified_piglin',
  'wither_skeleton',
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

/**
 * Mesh builder per mob type. Sole owner of the fallback mapping — nothing
 * outside this file gets to state which mob renders as what.
 *
 * A borrowed builder also fixes the borrower's MOB_HEIGHT, since both types
 * come out of the same geometry. If a type ever needs its own proportions,
 * scale it here at the dispatch point, never inside a builder — buildCow and
 * buildFox are each still shared by several types.
 */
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
  // Nether mobs (Phase 7.C) — dedicated meshes. The two piglins share a body
  // function but are two builders, so they are free to diverge in height.
  blaze: buildBlaze,
  ghast: buildGhast,
  zombified_piglin: buildZombifiedPiglin,
  wither_skeleton: buildWitherSkeleton,
  piglin: buildPiglin,
  magma_cube: buildMagmaCube,
  // End boss (P3-4) — dedicated mesh.
  ender_dragon: buildEnderDragon,
};

export function buildMobMesh(mt: MobType, variant?: number): THREE.Group {
  const builder = BUILDERS[mt];
  return builder(variant);
}

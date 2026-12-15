/**
 * @file spawnSystem.ts
 * @description Mob presets and periodic group spawning by dimension and day/night, plus dragon spawn
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import type { ChunkManager } from '../../world/chunk/chunkManager';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { colliders } from '../components/collider';
import { healths } from '../components/health';
import { aiStates } from '../components/aiState';
import { mobTags, type MobType, type Personality } from '../components/mobTag';
import { playerTags } from '../components/playerTag';
import { accessoryTags } from '../components/accessoryTag';
import { findSpawnY } from '../../world/spawnFinder';
import { rollAccessories } from '../../render/systems/accessoryBuilder';
import { getTerritoryRadius } from '../data/foodChain';
import type { EventBus } from '../../core/events/eventBus';
import { MIN_SPAWN_DIST, MAX_SPAWN_DIST } from '../data/gameplayConstants';
import { DimensionId } from '../../world/dimension/dimensionId';

const MAX_MOBS = 50;
const SPAWN_INTERVAL = 3.0;

const HOSTILE_TYPES: MobType[] = [
  'zombie',
  'skeleton',
  'creeper',
  'spider',
  'enderman',
  'slime',
  'ghost',
];
export const PASSIVE_TYPES: MobType[] = [
  'cow',
  'pig',
  'sheep',
  'chicken',
  'rabbit',
  'fox',
  'bat',
  'frog',
  'turtle',
  'fish',
  'bird',
  'mushroom',
  // Passive animals (P4-1: #448-#499)
  'horse',
  'donkey',
  'mule',
  'llama',
  'cat',
];
const NEUTRAL_TYPES: MobType[] = ['wolf', 'bear', 'bee', 'golem', 'snake'];

// Nether mob lists (Phase 7.C). No passive mobs in the Nether for MVP.
export const NETHER_HOSTILE: MobType[] = ['blaze', 'ghast', 'wither_skeleton', 'magma_cube'];
export const NETHER_NEUTRAL: MobType[] = ['zombified_piglin', 'piglin'];

// End mob list (P3-1). Only enderman for now — endermite/shulker arrive
// avec les meshes End. No passive/neutral mobs in the End vanilla.
export const END_HOSTILE: MobType[] = ['enderman'];

const FLYING_TYPES = new Set<MobType>([
  'bat',
  'bird',
  'bee',
  'ghost',
  'blaze',
  'ghast',
  'ender_dragon',
]);
const VARIANT_TYPES = new Set<MobType>(['fish', 'bird']);

interface MobPreset {
  hp: number;
  width: number;
  height: number;
  damage: number;
  detection: number;
  speed: number;
}

/**
 * Per-type spawn stats. `width`/`height` are the physics collider, which is
 * not the size of the model: how tall a mob looks is `MOB_HEIGHT` in
 * mobMeshBuilders, and models sit a little shorter than their hitbox on
 * purpose. Nothing here should be edited to chase a rendering issue — when a
 * model looks wrong against its collider, it is the mesh that grows.
 */
export const PRESETS: Record<MobType, MobPreset> = {
  zombie: { hp: 20, width: 0.6, height: 1.9, damage: 3, detection: 16, speed: 2.1 },
  skeleton: { hp: 20, width: 0.6, height: 1.9, damage: 2, detection: 16, speed: 2.1 },
  creeper: { hp: 20, width: 0.6, height: 1.7, damage: 8, detection: 12, speed: 1.8 },
  spider: { hp: 16, width: 0.8, height: 0.5, damage: 2, detection: 12, speed: 2.7 },
  cow: { hp: 10, width: 0.9, height: 1.4, damage: 0, detection: 8, speed: 1.5 },
  pig: { hp: 10, width: 0.9, height: 0.9, damage: 0, detection: 8, speed: 1.5 },
  sheep: { hp: 8, width: 0.9, height: 1.3, damage: 0, detection: 8, speed: 1.5 },
  chicken: { hp: 4, width: 0.4, height: 0.7, damage: 0, detection: 6, speed: 1.2 },
  rabbit: { hp: 3, width: 0.3, height: 0.35, damage: 0, detection: 10, speed: 3.0 },
  fox: { hp: 10, width: 0.5, height: 0.6, damage: 0, detection: 12, speed: 2.4 },
  wolf: { hp: 16, width: 0.6, height: 0.85, damage: 3, detection: 14, speed: 2.4 },
  bear: { hp: 30, width: 1.0, height: 1.5, damage: 6, detection: 10, speed: 1.68 },
  enderman: { hp: 40, width: 0.6, height: 2.9, damage: 5, detection: 20, speed: 3.0 },
  slime: { hp: 12, width: 0.8, height: 0.8, damage: 3, detection: 10, speed: 1.2 },
  ghost: { hp: 14, width: 0.6, height: 1.5, damage: 3, detection: 14, speed: 1.8 },
  bat: { hp: 3, width: 0.4, height: 0.3, damage: 0, detection: 6, speed: 2.1 },
  frog: { hp: 6, width: 0.4, height: 0.35, damage: 0, detection: 8, speed: 1.8 },
  turtle: { hp: 15, width: 0.8, height: 0.5, damage: 0, detection: 6, speed: 0.9 },
  fish: { hp: 3, width: 0.3, height: 0.2, damage: 0, detection: 8, speed: 1.8 },
  bird: { hp: 4, width: 0.3, height: 0.3, damage: 0, detection: 8, speed: 2.4 },
  mushroom: { hp: 5, width: 0.3, height: 0.4, damage: 0, detection: 6, speed: 0.48 },
  bee: { hp: 8, width: 0.3, height: 0.3, damage: 2, detection: 10, speed: 2.7 },
  golem: { hp: 50, width: 1.2, height: 2.2, damage: 8, detection: 12, speed: 1.08 },
  snake: { hp: 10, width: 0.3, height: 0.25, damage: 3, detection: 12, speed: 2.4 },
  villager: { hp: 20, width: 0.6, height: 1.9, damage: 0, detection: 8, speed: 1.2 },
  iron_golem: { hp: 100, width: 1.4, height: 2.7, damage: 7, detection: 16, speed: 1.0 },
  // Passive animals (P4-1: #448-#499) — vanilla-like stats
  horse: { hp: 22, width: 1.0, height: 1.6, damage: 0, detection: 8, speed: 2.6 },
  donkey: { hp: 22, width: 1.0, height: 1.4, damage: 0, detection: 8, speed: 1.8 },
  mule: { hp: 24, width: 1.0, height: 1.5, damage: 0, detection: 8, speed: 2.0 },
  llama: { hp: 22, width: 0.9, height: 1.6, damage: 1, detection: 8, speed: 1.8 },
  cat: { hp: 10, width: 0.6, height: 0.6, damage: 0, detection: 12, speed: 2.4 },
  // Nether mobs (Phase 7.C)
  blaze: { hp: 20, width: 0.6, height: 1.8, damage: 6, detection: 16, speed: 1.0 },
  ghast: { hp: 10, width: 4.0, height: 4.0, damage: 17, detection: 28, speed: 1.0 },
  zombified_piglin: { hp: 20, width: 0.6, height: 1.95, damage: 5, detection: 16, speed: 2.1 },
  wither_skeleton: { hp: 20, width: 0.7, height: 2.4, damage: 4, detection: 16, speed: 2.4 },
  piglin: { hp: 16, width: 0.6, height: 1.95, damage: 5, detection: 16, speed: 2.1 },
  magma_cube: { hp: 16, width: 0.8, height: 0.8, damage: 4, detection: 12, speed: 1.2 },
  // End boss (P3-4)
  ender_dragon: { hp: 200, width: 16, height: 8, damage: 10, detection: 64, speed: 1.5 },
};

const PERSONALITY_WEIGHTS: [Personality, number][] = [
  ['social', 0.2],
  ['lazy', 0.35],
  ['curious', 0.7],
  ['timid', 0.9],
  ['aggressive', 1.0],
];

let spawnTimer = 0;
let isNightTime = false;
let chunkMgr: ChunkManager | null = null;
let nextPackId = 0;
let spawnBus: EventBus | null = null;

export function setIsNight(night: boolean): void {
  isNightTime = night;
}
export function getIsNight(): boolean {
  return isNightTime;
}

export function createSpawnSystem(world: EcsWorld, cm?: ChunkManager, bus?: EventBus): System {
  if (cm) chunkMgr = cm;
  if (bus) spawnBus = bus;
  return {
    name: 'spawn',
    update(dt: number): void {
      spawnTimer += dt;
      if (spawnTimer < SPAWN_INTERVAL) return;
      spawnTimer = 0;
      trySpawn(world);
    },
  };
}

export function pickCategory(): MobType[] {
  const dim = getPlayerDimension();
  if (dim === DimensionId.NETHER) {
    // No day/night cycle in the Nether — ignore isNightTime.
    const r = Math.random();
    if (r < 0.7) return NETHER_HOSTILE;
    return NETHER_NEUTRAL;
  }
  // End: enderman only for now (endermite/shulker à venir avec les meshes).
  if (dim === DimensionId.END) return END_HOSTILE;
  // Overworld: existing behavior (preserved for test compatibility).
  const r = Math.random();
  if (isNightTime) {
    if (r < 0.5) return HOSTILE_TYPES;
    if (r < 0.75) return PASSIVE_TYPES;
    return NEUTRAL_TYPES;
  }
  if (r < 0.7) return PASSIVE_TYPES;
  return NEUTRAL_TYPES;
}

function pickPersonality(): Personality {
  const r = Math.random();
  for (const [p, threshold] of PERSONALITY_WEIGHTS) {
    if (r < threshold) return p;
  }
  return 'social';
}

function trySpawn(world: EcsWorld): void {
  const currentCount = queryEntities([mobTags]).length;
  if (currentCount >= MAX_MOBS) return;
  const playerPos = getPlayerPos();
  if (!playerPos) return;
  const types = pickCategory();
  const mobType = types[Math.floor(Math.random() * types.length)];
  const center = findSpawnPos(playerPos);
  if (!center) return;
  const groupSize = 2 + Math.floor(Math.random() * 4);
  spawnGroup(world, mobType, center, groupSize, currentCount);
}

function spawnGroup(
  world: EcsWorld,
  mobType: MobType,
  center: { x: number; y: number; z: number },
  count: number,
  currentCount: number,
): void {
  nextPackId++;
  for (let i = 0; i < count && currentCount + i < MAX_MOBS; i++) {
    const ox = (Math.random() - 0.5) * 6;
    const oz = (Math.random() - 0.5) * 6;
    const sx = center.x + ox;
    const sz = center.z + oz;
    const sy = resolveY(sx, sz, center.y);
    spawnMob(world, mobType, sx, sy, sz, nextPackId);
  }
}

function resolveY(x: number, z: number, fallback: number): number {
  if (!chunkMgr) return fallback;
  const y = findSpawnY(chunkMgr, Math.floor(x), Math.floor(z));
  return y > 1 && y < 63 ? y + 0.1 : fallback;
}

function getPlayerPos(): { x: number; y: number; z: number } | null {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return null;
  return transforms.get(players[0]) ?? null;
}

/**
 * Returns the current dimension of the local player, defaulting to Overworld
 * when no player entity exists or the playerTag has no `dimension` set.
 * Used by `pickCategory` to select the dimension-appropriate mob list.
 */
export function getPlayerDimension(): DimensionId {
  const players = queryEntities([transforms, playerTags]);
  if (players.length === 0) return DimensionId.OVERWORLD;
  return playerTags.get(players[0])?.dimension ?? DimensionId.OVERWORLD;
}

function findSpawnPos(center: {
  x: number;
  y: number;
  z: number;
}): { x: number; y: number; z: number } | null {
  for (let attempt = 0; attempt < 5; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = MIN_SPAWN_DIST + Math.random() * (MAX_SPAWN_DIST - MIN_SPAWN_DIST);
    const wx = Math.floor(center.x + Math.cos(angle) * dist);
    const wz = Math.floor(center.z + Math.sin(angle) * dist);
    if (!chunkMgr) return { x: wx, y: center.y + 10, z: wz };
    const y = findSpawnY(chunkMgr, wx, wz);
    if (y > 1 && y < 63) return { x: wx + 0.5, y: y + 0.1, z: wz + 0.5 };
  }
  return null;
}

export function spawnMob(
  world: EcsWorld,
  mobType: MobType,
  x: number,
  y: number,
  z: number,
  packId: number = 0,
): void {
  const entity = world.spawn();
  const p = PRESETS[mobType];
  transforms.set(entity, { x, y, z, rx: 0, ry: Math.random() * Math.PI * 2, rz: 0 });
  velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  colliders.set(entity, { width: p.width, height: p.height, depth: p.width });
  healths.set(entity, { current: p.hp, max: p.hp });
  aiStates.set(entity, {
    state: 'idle',
    target: Math.random() * Math.PI * 2,
    targetEntity: null,
    timer: 1 + Math.random() * 3,
    stuckTimer: 0,
    wanderChangeTimer: 2 + Math.random() * 4,
    headYaw: 0,
    lookTimer: 1 + Math.random() * 3,
    lastX: x,
    lastZ: z,
    headPitch: 0,
    lookTarget: null,
    targetRy: Math.random() * Math.PI * 2,
    avoidSide: null,
    avoidTimer: 0,
    nearestPrey: null,
    nearestPredator: null,
    territoryIntruder: null,
    symbiosisTarget: null,
    symbiosisTimer: 0,
    flightTarget: { x: 0, y: 0, z: 0 },
    homeY: 0,
    orbitCenter: { x: 0, z: 0 },
    orbitRadius: 0,
    orbitAngle: 0,
    orbitDir: 1,
    chargeCooldown: 0,
    perchTimer: 0,
    fireballCooldown: 0,
  });
  const personality = pickPersonality();
  mobTags.set(entity, {
    mobType,
    attackCooldown: 0,
    detectionRange: p.detection,
    attackDamage: p.damage,
    moveSpeed: p.speed,
    personality,
    retaliating: false,
    isFlying: FLYING_TYPES.has(mobType),
    variant: VARIANT_TYPES.has(mobType) ? Math.floor(Math.random() * 6) : 0,
    hunger: Math.random() * 20,
    fatigue: Math.random() * 20,
    homeX: x,
    homeZ: z,
    territoryRadius: getTerritoryRadius(mobType),
    packId,
  });
  const acc = rollAccessories(mobType, personality);
  accessoryTags.set(entity, { hat: acc.hat, heldItem: acc.heldItem });
  if (spawnBus) spawnBus.emit('MobSpawned', { x, y, z });
}

/**
 * End boss territory radius — larger than the default 20 from `getTerritoryRadius`
 * so the dragon roams a wide area around its spawn anchor (P3-4).
 */
const DRAGON_TERRITORY_RADIUS = 64;

/**
 * Manually spawn the Ender Dragon boss. Intended for scripted encounters
 * (e.g. when the player enters the End fight arena) — NOT for ambient spawn
 * loops. The dragon never appears in HOSTILE_TYPES/END_HOSTILE, so the
 * periodic spawn system will never create one. Returns the new entity id.
 */
export function spawnEnderDragon(world: EcsWorld, x: number, y: number, z: number): number {
  const entity = world.spawn();
  const p = PRESETS.ender_dragon;
  transforms.set(entity, { x, y, z, rx: 0, ry: Math.random() * Math.PI * 2, rz: 0 });
  velocities.set(entity, { dx: 0, dy: 0, dz: 0 });
  colliders.set(entity, { width: p.width, height: p.height, depth: p.width });
  healths.set(entity, { current: p.hp, max: p.hp });
  aiStates.set(entity, {
    state: 'circle',
    target: Math.random() * Math.PI * 2,
    targetEntity: null,
    timer: 0,
    stuckTimer: 0,
    wanderChangeTimer: 0,
    headYaw: 0,
    lookTimer: 0,
    lastX: x,
    lastZ: z,
    headPitch: 0,
    lookTarget: null,
    targetRy: Math.random() * Math.PI * 2,
    avoidSide: null,
    avoidTimer: 0,
    nearestPrey: null,
    nearestPredator: null,
    territoryIntruder: null,
    symbiosisTarget: null,
    symbiosisTimer: 0,
    flightTarget: { x, y, z },
    homeY: 55,
    orbitCenter: { x: 0, z: 0 },
    orbitRadius: 32,
    orbitAngle: Math.random() * Math.PI * 2,
    orbitDir: 1,
    chargeCooldown: 0,
    perchTimer: 0,
    fireballCooldown: 3,
  });
  const personality = pickPersonality();
  mobTags.set(entity, {
    mobType: 'ender_dragon',
    attackCooldown: 0,
    detectionRange: p.detection,
    attackDamage: p.damage,
    moveSpeed: p.speed,
    personality,
    retaliating: false,
    isFlying: true,
    variant: 0,
    hunger: Math.random() * 20,
    fatigue: Math.random() * 20,
    homeX: x,
    homeZ: z,
    territoryRadius: DRAGON_TERRITORY_RADIUS,
    packId: 0,
    isBoss: true,
  });
  const acc = rollAccessories('ender_dragon', personality);
  accessoryTags.set(entity, { hat: acc.hat, heldItem: acc.heldItem });
  if (spawnBus) spawnBus.emit('MobSpawned', { x, y, z });
  return entity;
}

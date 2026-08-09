/**
 * @file villagerSystem.ts
 * @description Villager spawning from the worldgen queue, village clustering detection, and breeding
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { mobTags } from '../components/mobTag';
import { villagerTags } from '../components/villagerTag';
import { aiStates } from '../components/aiState';
import { spawnMob } from './spawnSystem';
import { VILLAGER_CHILD_GROWTH_TICKS } from './villagerAI';
import type { Profession } from '../components/villagerTag';

const PROFESSIONS: Exclude<Profession, 'none'>[] = [
  'farmer',
  'blacksmith',
  'butcher',
  'librarian',
  'fisherman',
  'cleric',
];

export const VILLAGE_RADIUS = 48;
const DETECT_INTERVAL = 200;
const BREED_TIMER = 10;

export interface VillageData {
  centerX: number;
  centerZ: number;
  bedCount: number;
  villagerCount: number;
  villagerEntities: number[];
  hasGolem: boolean;
}

let villages: VillageData[] = [];
let detectTick = 0;

export function getVillages(): readonly VillageData[] {
  return villages;
}

/** Queue of villager positions from world generation, consumed each tick. */
const pendingVillagerQueue: { x: number; y: number; z: number }[] = [];

export function queueVillagerSpawn(x: number, y: number, z: number): void {
  pendingVillagerQueue.push({ x, y, z });
}

/** Track spawn positions already used to prevent duplicates on chunk reload. */
const spawnedPositions = new Set<string>();

function posKey(x: number, y: number, z: number): string {
  return `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
}

/** Check if there are already villagers near a position. */
function hasVillagersNearby(x: number, z: number, radius: number): boolean {
  const villagers = queryEntities([transforms, villagerTags]);
  for (const e of villagers) {
    const tf = transforms.get(e);
    if (!tf) continue;
    const dx = tf.x - x,
      dz = tf.z - z;
    if (dx * dx + dz * dz < radius * radius) return true;
  }
  return false;
}

export function createVillagerSystem(world: EcsWorld): System {
  return {
    name: 'villager',
    update(_dt: number): void {
      // Spawn villagers queued from world generation
      while (pendingVillagerQueue.length > 0) {
        const p = pendingVillagerQueue.pop();
        if (!p) continue;
        const key = posKey(p.x, p.y, p.z);
        // Skip if already spawned at this position or villagers already nearby
        if (spawnedPositions.has(key)) continue;
        if (hasVillagersNearby(p.x, p.z, 8)) continue;
        spawnedPositions.add(key);
        spawnVillagerAt(world, p.x, p.y, p.z);
      }
      detectTick++;
      if (detectTick >= DETECT_INTERVAL) {
        detectTick = 0;
        detectVillages();
        tryBreed(world);
      }
    },
  };
}

function clusterVillager(e: number, villagers: number[], assigned: Set<number>): number[] {
  const tf = transforms.get(e);
  if (!tf) return [];
  const cluster: number[] = [e];
  assigned.add(e);
  for (const other of villagers) {
    if (assigned.has(other)) continue;
    const otf = transforms.get(other);
    if (!otf) continue;
    const dx = otf.x - tf.x;
    const dz = otf.z - tf.z;
    if (Math.sqrt(dx * dx + dz * dz) < VILLAGE_RADIUS) {
      cluster.push(other);
      assigned.add(other);
    }
  }
  return cluster;
}

function buildVillageData(cluster: number[]): VillageData {
  let cx = 0,
    cz = 0;
  for (const v of cluster) {
    const vtf = transforms.get(v);
    if (vtf) {
      cx += vtf.x;
      cz += vtf.z;
    }
  }
  cx /= cluster.length;
  cz /= cluster.length;
  return {
    centerX: cx,
    centerZ: cz,
    bedCount: cluster.length * 2,
    villagerCount: cluster.length,
    villagerEntities: cluster,
    hasGolem: false,
  };
}

function detectVillages(): void {
  const villagers = queryEntities([transforms, mobTags, villagerTags]);
  if (villagers.length === 0) {
    villages = [];
    return;
  }
  const assigned = new Set<number>();
  const newVillages: VillageData[] = [];
  for (const e of villagers) {
    if (assigned.has(e)) continue;
    const cluster = clusterVillager(e, villagers, assigned);
    if (cluster.length > 0) newVillages.push(buildVillageData(cluster));
  }
  villages = newVillages;
}

function tryBreed(world: EcsWorld): void {
  for (const village of villages) {
    if (village.bedCount <= village.villagerCount) continue;
    if (village.villagerCount < 2) continue;
    const adults = village.villagerEntities.filter((e) => {
      const vt = villagerTags.get(e);
      const ai = aiStates.get(e);
      return vt && !vt.isChild && ai && ai.state !== 'breed';
    });
    if (adults.length < 2) continue;
    startBreeding(world, adults[0], adults[1]);
  }
}

function startBreeding(world: EcsWorld, p1: number, p2: number): void {
  const ai1 = aiStates.get(p1);
  const ai2 = aiStates.get(p2);
  if (!ai1 || !ai2) return;
  ai1.state = 'breed';
  ai1.targetEntity = p2;
  ai1.timer = BREED_TIMER;
  ai2.state = 'breed';
  ai2.targetEntity = p1;
  ai2.timer = BREED_TIMER;
  const ptf = transforms.get(p1);
  if (ptf) spawnVillagerAt(world, ptf.x, ptf.y, ptf.z, true);
}

export function spawnVillagerAt(
  world: EcsWorld,
  x: number,
  y: number,
  z: number,
  isChild = false,
): void {
  spawnMob(world, 'villager', x, y, z);
  const ents = queryEntities([transforms, mobTags]);
  const entity = ents[ents.length - 1];
  const prof = isChild ? 'none' : PROFESSIONS[Math.floor(Math.random() * PROFESSIONS.length)];
  villagerTags.set(entity, {
    profession: prof,
    level: 1,
    tradeXp: 0,
    homeX: x,
    homeZ: z,
    workX: x + (Math.random() - 0.5) * 10,
    workY: y,
    workZ: z + (Math.random() - 0.5) * 10,
    hasWorkedToday: false,
    isChild,
    growthTimer: isChild ? VILLAGER_CHILD_GROWTH_TICKS : 0,
  });
}

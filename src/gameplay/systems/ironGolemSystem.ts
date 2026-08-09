/**
 * @file ironGolemSystem.ts
 * @description Periodic iron golem spawning for villages meeting villager and bed thresholds
 * @author Tomi-Tom
 */

import type { System } from '../../core/ecs/system';
import type { EcsWorld } from '../../core/ecs/world';
import { queryEntities } from '../../core/ecs/query';
import { transforms } from '../components/transform';
import { mobTags } from '../components/mobTag';
import { getVillages } from './villagerSystem';
import { spawnMob } from './spawnSystem';

const GOLEM_CHECK_INTERVAL = 300;
const MIN_VILLAGERS_FOR_GOLEM = 10;
const MIN_BEDS_FOR_GOLEM = 20;
const GOLEM_DETECT_RADIUS = 32;

let checkTick = 0;

export function createIronGolemSystem(world: EcsWorld): System {
  return {
    name: 'ironGolem',
    update(_dt: number): void {
      checkTick++;
      if (checkTick < GOLEM_CHECK_INTERVAL) return;
      checkTick = 0;
      trySpawnGolems(world);
    },
  };
}

function trySpawnGolems(world: EcsWorld): void {
  const villages = getVillages();
  for (const village of villages) {
    if (village.villagerCount < MIN_VILLAGERS_FOR_GOLEM) continue;
    if (village.bedCount < MIN_BEDS_FOR_GOLEM) continue;
    if (village.hasGolem) continue;
    if (hasGolemNearby(village.centerX, village.centerZ)) continue;

    spawnMob(
      world,
      'iron_golem',
      village.centerX,
      findGolemY(village.centerX, village.centerZ),
      village.centerZ,
    );
    village.hasGolem = true;
  }
}

function hasGolemNearby(cx: number, cz: number): boolean {
  const golems = queryEntities([transforms, mobTags]);
  for (const e of golems) {
    const mob = mobTags.get(e);
    if (!mob || mob.mobType !== 'iron_golem') continue;
    const tf = transforms.get(e);
    if (!tf) continue;
    const dx = tf.x - cx;
    const dz = tf.z - cz;
    if (Math.sqrt(dx * dx + dz * dz) < GOLEM_DETECT_RADIUS) return true;
  }
  return false;
}

function findGolemY(wx: number, wz: number): number {
  // Use nearby villager Y as reference
  const villages = getVillages();
  for (const v of villages) {
    const dx = v.centerX - wx;
    const dz = v.centerZ - wz;
    if (Math.sqrt(dx * dx + dz * dz) < GOLEM_DETECT_RADIUS) {
      for (const e of v.villagerEntities) {
        const tf = transforms.get(e);
        if (tf) return tf.y;
      }
    }
  }
  return 64; // fallback
}

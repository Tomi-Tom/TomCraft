/**
 * @file villagerAI.ts
 * @description Villager daily schedule and behaviors: work, go home, trade facing, breeding, child growth
 * @author Tomi-Tom
 */

import type { AiState } from '../components/aiState';
import { transforms } from '../components/transform';
import { velocities } from '../components/velocity';
import { villagerTags, type VillagerTag } from '../components/villagerTag';
import { mobTags } from '../components/mobTag';
import { getGameTime } from './dayNightSystem';
import { queryEntities } from '../../core/ecs/query';
import { playerTags } from '../components/playerTag';

export const VILLAGER_CHILD_GROWTH_TICKS = 6000;
const ARRIVE_DIST = 2.0;

type Schedule = 'morning' | 'work_time' | 'social' | 'evening' | 'night';

export function getSchedulePhase(t: number): Schedule {
  if (t < 0.1) return 'morning';
  if (t < 0.5) return 'work_time';
  if (t < 0.6) return 'social';
  if (t < 0.7) return 'evening';
  return 'night';
}

export function updateVillagerSchedule(ai: AiState, vt: VillagerTag): void {
  const phase = getSchedulePhase(getGameTime());
  switch (phase) {
    case 'morning':
    case 'evening':
      if (ai.state !== 'go_home' && ai.state !== 'flee') ai.state = 'go_home';
      break;
    case 'work_time':
      if (
        vt.profession !== 'none' &&
        ai.state !== 'work' &&
        ai.state !== 'trade' &&
        ai.state !== 'flee'
      )
        ai.state = 'work';
      else if (vt.profession === 'none' && ai.state !== 'wander' && ai.state !== 'flee')
        ai.state = 'wander';
      break;
    case 'social':
      if (ai.state !== 'wander' && ai.state !== 'flee') ai.state = 'wander';
      break;
    case 'night':
      if (ai.state !== 'idle' && ai.state !== 'flee') ai.state = 'idle';
      break;
  }
}

export function doVillagerWork(entity: number, _dt: number): void {
  const vt = villagerTags.get(entity);
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!vt || !tf || !vel) return;

  const dx = vt.workX - tf.x;
  const dz = vt.workZ - tf.z;
  const dist = Math.sqrt(dx * dx + dz * dz);

  if (dist > ARRIVE_DIST) {
    const mob = mobTags.get(entity);
    const spd = (mob?.moveSpeed ?? 1.2) * 0.5;
    vel.dx = (dx / dist) * spd;
    vel.dz = (dz / dist) * spd;
  } else {
    vel.dx = 0;
    vel.dz = 0;
    // Face work block
    tf.ry = Math.atan2(-dx, -dz);
    vt.hasWorkedToday = true;
  }
}

export function doGoHomeVillager(entity: number, _dt: number): void {
  const vt = villagerTags.get(entity);
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!vt || !tf || !vel) return;

  const dx = vt.homeX - tf.x;
  const dz = vt.homeZ - tf.z;
  const dist = Math.sqrt(dx * dx + dz * dz);

  if (dist > ARRIVE_DIST) {
    const mob = mobTags.get(entity);
    const spd = (mob?.moveSpeed ?? 1.2) * 0.5;
    vel.dx = (dx / dist) * spd;
    vel.dz = (dz / dist) * spd;
  } else {
    vel.dx = 0;
    vel.dz = 0;
  }
}

export function doVillagerTrade(entity: number, _dt: number): void {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return;

  vel.dx = 0;
  vel.dz = 0;

  // Face nearest player
  const players = queryEntities([transforms, playerTags]);
  if (players.length > 0) {
    const pt = transforms.get(players[0]);
    if (pt) {
      tf.ry = Math.atan2(-(pt.x - tf.x), -(pt.z - tf.z));
    }
  }
}

export function doVillagerBreed(entity: number, ai: AiState, dt: number): boolean {
  const tf = transforms.get(entity);
  const vel = velocities.get(entity);
  if (!tf || !vel) return false;

  vel.dx = 0;
  vel.dz = 0;

  // Approach partner
  if (ai.targetEntity !== null) {
    const partnerTf = transforms.get(ai.targetEntity);
    if (partnerTf) {
      const dx = partnerTf.x - tf.x;
      const dz = partnerTf.z - tf.z;
      const dist = Math.sqrt(dx * dx + dz * dz);
      if (dist > 1.5) {
        const mob = mobTags.get(entity);
        const spd = (mob?.moveSpeed ?? 1.2) * 0.4;
        vel.dx = (dx / dist) * spd;
        vel.dz = (dz / dist) * spd;
      }
    }
  }

  ai.timer -= dt;
  // Return true when breed timer expires => spawn child
  return ai.timer <= 0;
}

export function updateChildGrowth(entity: number, dt: number): void {
  const vt = villagerTags.get(entity);
  if (!vt || !vt.isChild) return;
  vt.growthTimer -= dt;
  if (vt.growthTimer <= 0) {
    vt.isChild = false;
    vt.growthTimer = 0;
  }
}

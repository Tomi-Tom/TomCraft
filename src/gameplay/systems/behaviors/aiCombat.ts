/**
 * @file aiCombat.ts
 * @description Mob combat behaviors: chase, attack, cliff-aware flee, golem defend, and pack alerting
 * @author Tomi-Tom
 */

import { transforms } from '../../components/transform';
import { mobTags, type MobTag } from '../../components/mobTag';
import { type AiStateName } from '../../components/aiState';
import { getNearbyEntities } from '../entitySpatialIndex';
import {
  type Pos,
  type Pos2,
  type AiTimer,
  NEUTRAL_MOBS,
  HOSTILE_MOBS,
  PACK_ALERT_RANGE,
  hDist,
  hasCliffAhead,
  hasBlockAhead,
} from './aiUtils';
import { steerToward } from './aiPathfinding';

export function doChase(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
  ai?: AiTimer,
): void {
  if (!pp || dist < 0.001) return;
  const sm = mob.personality === 'aggressive' ? 1.25 : 1.0;
  steerToward(tf, vel, pp, mob.moveSpeed * sm, ai);
}

export function doAttack(
  ai: { state: AiStateName; targetRy: number },
  tf: Pos2 & { ry: number },
  vel: { dx: number; dz: number },
  pp: Pos2 | null,
  dist: number,
): void {
  vel.dx = 0;
  vel.dz = 0;
  if (pp && dist > 0.001) ai.targetRy = Math.atan2(-(pp.x - tf.x), -(pp.z - tf.z));
  if (dist > 3.0) ai.state = 'chase';
}

export function doFlee(
  ai: AiTimer & {
    avoidSide: 'left' | 'right' | null;
    avoidTimer: number;
    nearestPredator: number | null;
  },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  pp: Pos2 | null,
  dist: number,
): void {
  if (!pp || dist < 0.001) return;
  const fm = mob.personality === 'timid' ? 1.15 : 1.0;
  const threatAngle = Math.atan2(pp.z - tf.z, pp.x - tf.x);
  const homeAngle = Math.atan2(mob.homeZ - tf.z, mob.homeX - tf.x);

  // Score 8 candidate directions
  let bestAngle = threatAngle + Math.PI;
  let bestScore = -Infinity;
  for (let i = 0; i < 8; i++) {
    const candidate = (i * Math.PI * 2) / 8;
    // Away from threat: highest when candidate is opposite threat
    const awayFromThreat = Math.cos(candidate - threatAngle - Math.PI);
    // Toward home: mild bias
    const towardHome = Math.cos(candidate - homeAngle) * 0.5;
    // Safety check
    const cliff = hasCliffAhead(tf, candidate);
    const blocked = hasBlockAhead(tf, candidate);
    const safe = !cliff && !blocked ? 1 : -2;
    const score = awayFromThreat + towardHome + safe;
    if (score > bestScore) {
      bestScore = score;
      bestAngle = candidate;
    }
  }

  vel.dx = Math.cos(bestAngle) * mob.moveSpeed * 1.1 * fm;
  vel.dz = Math.sin(bestAngle) * mob.moveSpeed * 1.1 * fm;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
}

export function doDefend(
  ai: AiTimer & { targetEntity: number | null },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
): void {
  let closestDist = Infinity;
  let closestPos: Pos | null = null;
  let closestEntity: number | null = null;
  const nearby = getNearbyEntities(tf.x, tf.z, mob.detectionRange);
  for (const e of nearby) {
    if (e === entity) continue;
    const m = mobTags.get(e);
    if (!m || !HOSTILE_MOBS.has(m.mobType)) continue;
    const ot = transforms.get(e);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < mob.detectionRange && d < closestDist) {
      closestDist = d;
      closestPos = ot;
      closestEntity = e;
    }
  }
  if (closestPos && closestEntity !== null) {
    ai.targetEntity = closestEntity;
    if (closestDist <= 2.5) {
      vel.dx = 0;
      vel.dz = 0;
      ai.targetRy = Math.atan2(-(closestPos.x - tf.x), -(closestPos.z - tf.z));
    } else {
      steerToward(tf, vel, closestPos, mob.moveSpeed, ai);
    }
  } else {
    ai.targetEntity = null;
    ai.state = 'wander';
    ai.timer = 2 + Math.random() * 3;
    ai.target = Math.random() * Math.PI * 2;
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
}

export function alertPack(hitEntity: number): void {
  const mob = mobTags.get(hitEntity);
  if (!mob || !NEUTRAL_MOBS.has(mob.mobType)) return;
  mob.retaliating = true;
  const tf = transforms.get(hitEntity);
  if (!tf) return;
  const nearby = getNearbyEntities(tf.x, tf.z, PACK_ALERT_RANGE);
  for (const o of nearby) {
    if (o === hitEntity) continue;
    const om = mobTags.get(o),
      ot = transforms.get(o);
    if (om && ot && om.mobType === mob.mobType && hDist(tf, ot) <= PACK_ALERT_RANGE)
      om.retaliating = true;
  }
}

/**
 * @file aiPathfinding.ts
 * @description Local steering helpers: cliff/block-avoiding angle search and ally-biased direction
 * @author Tomi-Tom
 */

import { transforms } from '../../components/transform';
import { mobTags, type MobTag } from '../../components/mobTag';
import { type Pos, type Pos2, type AiTimer, hDist, hasCliffAhead, hasBlockAhead } from './aiUtils';
import { getNearbyEntities } from '../entitySpatialIndex';

export function findSafeAngle(
  tf: Pos,
  preferred: number,
  ai?: AiTimer & { avoidSide: 'left' | 'right' | null; avoidTimer: number },
): number {
  if (!hasCliffAhead(tf, preferred) && !hasBlockAhead(tf, preferred)) {
    if (ai) ai.avoidTimer = 0;
    return preferred;
  }

  // Side memory: continue same direction for 1.5s
  if (ai && ai.avoidSide && ai.avoidTimer > 0) {
    const sign = ai.avoidSide === 'left' ? 1 : -1;
    for (let i = 1; i <= 4; i++) {
      const a = preferred + (sign * (i * Math.PI)) / 4;
      if (!hasCliffAhead(tf, a) && !hasBlockAhead(tf, a)) return a;
    }
  }

  // Try both sides, pick whichever works first and remember
  for (let i = 1; i <= 4; i++) {
    const a1 = preferred + (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a1) && !hasBlockAhead(tf, a1)) {
      if (ai) {
        ai.avoidSide = 'left';
        ai.avoidTimer = 1.5;
      }
      return a1;
    }
    const a2 = preferred - (i * Math.PI) / 4;
    if (!hasCliffAhead(tf, a2) && !hasBlockAhead(tf, a2)) {
      if (ai) {
        ai.avoidSide = 'right';
        ai.avoidTimer = 1.5;
      }
      return a2;
    }
  }
  return preferred + Math.PI;
}

export function biasToAlly(angle: number, entity: number, mob: MobTag): number {
  let closest = Infinity,
    allyAng = angle;
  const tf = transforms.get(entity);
  if (!tf) return angle;
  const nearby = getNearbyEntities(tf.x, tf.z, 20);
  for (const o of nearby) {
    if (o === entity) continue;
    const om = mobTags.get(o);
    if (!om || om.mobType !== mob.mobType) continue;
    const ot = transforms.get(o);
    if (!ot) continue;
    const d = hDist(tf, ot);
    if (d < closest && d > 1) {
      closest = d;
      allyAng = Math.atan2(ot.z - tf.z, ot.x - tf.x);
    }
  }
  return closest < 20 ? angle * 0.5 + allyAng * 0.5 : angle;
}

export function steerToward(
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  target: Pos2,
  speed: number,
  ai?: AiTimer,
): void {
  const dx = target.x - tf.x,
    dz = target.z - tf.z;
  const d = Math.sqrt(dx * dx + dz * dz);
  if (d < 0.001) return;
  let angle = Math.atan2(dz, dx);
  angle = findSafeAngle(tf, angle);
  vel.dx = Math.cos(angle) * speed;
  vel.dz = Math.sin(angle) * speed;
  const ry = Math.atan2(-vel.dx, -vel.dz);
  if (ai) {
    ai.targetRy = ry;
  } else {
    tf.ry = ry;
  }
}

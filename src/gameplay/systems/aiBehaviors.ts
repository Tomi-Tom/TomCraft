/**
 * @file aiBehaviors.ts
 * @description Basic mob behaviors (idle, wander, hop, teleport) and re-export hub for behavior modules
 * @author Tomi-Tom
 */

import type { MobTag } from '../components/mobTag';
import { isSolid, isFluid } from '../../world/block/blockRegistry';
import { type Pos, type AiTimer, enterIdle, getBlock } from './behaviors/aiUtils';
import { findSafeAngle, biasToAlly } from './behaviors/aiPathfinding';

// ── Re-exports from behavior modules ──────────────────────────────
export { setAiChunkManager, hDist, enterIdle } from './behaviors/aiUtils';
export type { Pos, Pos2, AiTimer } from './behaviors/aiUtils';
export { findSafeAngle, biasToAlly, steerToward } from './behaviors/aiPathfinding';
export { doChase, doAttack, doFlee, doDefend, alertPack } from './behaviors/aiCombat';
export { doSleep, doEat, doHunt, doSymbiosis } from './behaviors/aiEcosystem';
export {
  doCurious,
  doSocialize,
  doReturnHome,
  doGuardTerritory,
  doPerch,
} from './behaviors/aiSocial';

// ── Basic movement behaviors (kept here) ──────────────────────────

export function doIdle(ai: AiTimer, vel: { dx: number; dz: number }, mob: MobTag): void {
  vel.dx = 0;
  vel.dz = 0;
  if (ai.timer <= 0) {
    ai.state = 'wander';
    ai.target = Math.random() * Math.PI * 2;
    ai.timer = (2 + Math.random() * 4) * (mob.personality === 'lazy' ? 2.0 : 1.0);
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
}

export function doWander(
  ai: AiTimer & { avoidSide: 'left' | 'right' | null; avoidTimer: number },
  tf: Pos & { ry: number },
  vel: { dx: number; dz: number },
  mob: MobTag,
  entity: number,
  dt: number,
): void {
  ai.wanderChangeTimer -= dt;
  if (ai.avoidTimer > 0) ai.avoidTimer -= dt;
  if (ai.wanderChangeTimer <= 0) {
    ai.target += (Math.random() - 0.5) * Math.PI * 0.8;
    ai.wanderChangeTimer = 1.5 + Math.random() * 3;
  }
  let angle = ai.target;
  if (mob.personality === 'social') angle = biasToAlly(angle, entity, mob);
  angle = findSafeAngle(tf, angle, ai);
  ai.target = angle;
  const sm = mob.personality === 'lazy' ? 0.3 : 1.0;
  vel.dx = Math.cos(angle) * mob.moveSpeed * 0.45 * sm;
  vel.dz = Math.sin(angle) * mob.moveSpeed * 0.45 * sm;
  ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
  if (ai.timer <= 0) enterIdle(ai);
}

export function doHop(
  ai: AiTimer,
  _tf: Pos & { ry: number },
  vel: { dx: number; dy: number; dz: number },
  mob: MobTag,
): void {
  if (ai.timer <= 0) {
    vel.dy = 5;
    const angle = ai.target;
    vel.dx = Math.sin(angle) * mob.moveSpeed * 0.5;
    vel.dz = Math.cos(angle) * mob.moveSpeed * 0.5;
    ai.targetRy = Math.atan2(-vel.dx, -vel.dz);
    ai.timer = 1 + Math.random();
    if (Math.random() < 0.3) ai.target = Math.random() * Math.PI * 2;
  }
}

export function doTeleport(ai: AiTimer, tf: Pos & { ry: number }): void {
  if (ai.timer <= 0) {
    const angle = Math.random() * Math.PI * 2;
    const dist = 8 + Math.random() * 8;
    const nx = tf.x + Math.cos(angle) * dist;
    const nz = tf.z + Math.sin(angle) * dist;
    const bx = Math.floor(nx),
      by = Math.floor(tf.y),
      bz = Math.floor(nz);
    const blockAtFeet = getBlock(bx, by, bz);
    const blockAtHead = getBlock(bx, by + 1, bz);
    const blockBelow = getBlock(bx, by - 1, bz);
    if (
      !isSolid(blockAtFeet) &&
      !isSolid(blockAtHead) &&
      !isFluid(blockAtFeet) &&
      isSolid(blockBelow)
    ) {
      tf.x = nx;
      tf.z = nz;
    }
    ai.state = 'wander';
    ai.timer = 3 + Math.random() * 2;
  }
}
